import type {
	EditorStore,
	InkDocument,
	SelectionController,
	Timers,
	ViewStore,
} from '@handwriting/core';
import type { PageFullNotice } from './page-full-notice';
import type { PreferencesStore } from './preferences-store';
import { strings } from './strings';

/** What a screen reader hears, and what the canvas description needs. */
export type Announcement = {
	/** The text of the live region; empty when there is nothing to say. */
	readonly message: string;
	/** Strokes on the committed page. It does not change during a gesture. */
	readonly strokes: number;
};

/** Why the document changes, when the change alone does not tell. */
export type Cause = 'undo' | 'redo' | 'clear';

/**
 * Turns changes of the page into short sentences for one live region. It
 * listens to the stores itself, so every way to make a change (pointer, keys,
 * buttons, finger taps) is announced the same way and nothing is announced
 * twice. A gesture is announced when it ends, never while it runs, because the
 * eraser changes the document with every frame.
 */
export type Announcer = {
	getSnapshot(): Announcement;
	subscribe(listener: () => void): () => void;
	/** Names the cause of the document change that `run` makes. */
	because<T>(cause: Cause, run: () => T): T;
};

export type AnnouncerOptions = {
	readonly store: EditorStore;
	readonly selection: SelectionController;
	readonly preferences: PreferencesStore;
	readonly view: ViewStore;
	readonly pageFull: PageFullNotice;
	readonly timers: Timers;
};

/** Messages that arrive together are read as one sentence list. */
export const ANNOUNCE_DELAY = 150;
/** A zoom by wheel or pinch sends many steps; only where it stops is read. */
export const ZOOM_DELAY = 500;
/** The text stays long enough to be read, then goes, so the same text can be read again. */
export const ANNOUNCE_HOLD = 5000;

function describeChange(
	before: InkDocument,
	after: InkDocument,
	cause: Cause | undefined,
	eraser: boolean,
): string {
	const total = after.elements.length;
	const delta = total - before.elements.length;
	const suffix = strings.strokesTotal(total);
	if (cause === 'clear') return strings.clearedAnnouncement;
	if (cause === 'undo') return `${strings.undone}, ${suffix}`;
	if (cause === 'redo') return `${strings.redone}, ${suffix}`;
	// The paper is a setting of the page; it leaves the strokes as they are.
	if (after.elements === before.elements) return strings.paperChanged;
	if (eraser) return `${strings.erased}, ${suffix}`;
	if (delta > 0) return `${strings.strokesAdded(delta)}, ${suffix}`;
	if (delta < 0) return `${strings.strokesRemoved(-delta)}, ${suffix}`;
	return strings.edited;
}

export function createAnnouncer(options: AnnouncerOptions): Announcer {
	const { store, selection, preferences, view, pageFull, timers } = options;
	const listeners = new Set<() => void>();
	let committed = store.getSnapshot().document;
	let snapshot: Announcement = {
		message: '',
		strokes: committed.elements.length,
	};
	let cause: Cause | undefined;
	let pending: string[] = [];
	let flushTimer: number | undefined;
	let holdTimer: number | undefined;
	let zoomTimer: number | undefined;
	let selected = selection.getSnapshot().ids.size;
	let { tool, singleKeys } = preferences.getSnapshot();
	let zoom = view.getSnapshot().zoom;

	function set(next: Announcement): void {
		if (
			next.message === snapshot.message &&
			next.strokes === snapshot.strokes
		) {
			return;
		}
		snapshot = next;
		for (const listener of [...listeners]) listener();
	}

	function flush(): void {
		flushTimer = undefined;
		// A deleted selection is gone anyway; the removal says more than "cleared".
		const said = pending.filter(
			(message) => message !== strings.selectionCleared || pending.length === 1,
		);
		pending = [];
		set({ ...snapshot, message: said.join('. ') });
		if (holdTimer !== undefined) timers.clearTimeout(holdTimer);
		holdTimer = timers.setTimeout(() => {
			holdTimer = undefined;
			set({ ...snapshot, message: '' });
		}, ANNOUNCE_HOLD);
	}

	function say(message: string): void {
		pending.push(message);
		if (flushTimer !== undefined) timers.clearTimeout(flushTimer);
		flushTimer = timers.setTimeout(flush, ANNOUNCE_DELAY);
	}

	// The announcer lives as long as the app, so it never unsubscribes.
	store.subscribe(() => {
		const state = store.getSnapshot();
		if (state.gestureActive || state.document === committed) return;
		const before = committed;
		committed = state.document;
		set({ ...snapshot, strokes: committed.elements.length });
		say(describeChange(before, committed, cause, tool === 'eraser'));
	});

	selection.subscribe(() => {
		const count = selection.getSnapshot().ids.size;
		if (count === selected) return;
		const was = selected;
		selected = count;
		if (count > 0) say(strings.selectedAnnouncement(count));
		else if (was > 0) say(strings.selectionCleared);
	});

	preferences.subscribe(() => {
		const next = preferences.getSnapshot();
		if (next.tool !== tool) {
			tool = next.tool;
			say(strings.toolSelected(strings.toolNames[tool]));
		}
		if (next.singleKeys !== singleKeys) {
			singleKeys = next.singleKeys;
			say(singleKeys ? strings.singleKeysOn : strings.singleKeysOff);
		}
	});

	pageFull.subscribe(() => {
		if (pageFull.getSnapshot()) say(strings.pageFull);
	});

	view.subscribe(() => {
		const next = view.getSnapshot().zoom;
		// Panning is not announced: it has no short, useful description.
		if (next === zoom) return;
		zoom = next;
		if (zoomTimer !== undefined) timers.clearTimeout(zoomTimer);
		zoomTimer = timers.setTimeout(() => {
			zoomTimer = undefined;
			say(strings.zoomAnnouncement(zoom));
		}, ZOOM_DELAY);
	});

	return {
		getSnapshot: () => snapshot,

		subscribe(listener) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},

		because(next, run) {
			cause = next;
			try {
				return run();
			} finally {
				cause = undefined;
			}
		},
	};
}
