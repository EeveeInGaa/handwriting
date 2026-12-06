import type { StrokeStyle, Timers } from '@handwriting/core';
import type { EraserPreferences } from './eraser-presets';
import type { Hand, PenOnlyMode, Preferences, Tool } from './preferences';
import type { SelectionPreferences } from './selection-presets';

/**
 * The current tool preferences as an external store for `useSyncExternalStore`.
 * The pen panel reads and changes them; the pointer adapter reads the pen style
 * only when a stroke begins, so drawing never goes through React.
 */
export type PreferencesStore = {
	getSnapshot(): Preferences;
	subscribe(listener: () => void): () => void;
	/** Changes the style of the next stroke. The stroke in progress keeps its style. */
	setPen(change: Partial<StrokeStyle>): void;
	/** Changes the eraser for the next gesture. */
	setEraser(change: Partial<EraserPreferences>): void;
	/** Changes how the next selection gesture selects. */
	setSelection(change: Partial<SelectionPreferences>): void;
	/** Switches the tool for the next gesture. A gesture in progress keeps its tool. */
	setTool(tool: Tool): void;
	setPenOnly(mode: PenOnlyMode): void;
	setHand(hand: Hand): void;
	setSingleKeys(on: boolean): void;
	/** Called after a pen stroke: the first one turns `auto` pen-only into `on`. */
	recordPenStroke(): void;
};

export type PreferencesStoreOptions = {
	readonly initial: Preferences;
	/** Writes the preferences to storage. */
	readonly save: (preferences: Preferences) => void;
	/** Whether a stroke is in progress. Nothing is saved while it is. */
	readonly busy: () => boolean;
	readonly timers: Timers;
	/** How long to wait before trying again while a stroke is in progress, in milliseconds. */
	readonly retryDelay?: number;
};

export const SAVE_RETRY_DELAY = 250;

/**
 * Every change is saved right away, unless a stroke is in progress: then saving
 * waits until the stroke has ended, so storage never runs during a gesture.
 * Changes made while waiting are saved together, as the latest state.
 */
export function createPreferencesStore(
	options: PreferencesStoreOptions,
): PreferencesStore {
	const { save, busy, timers } = options;
	const retryDelay = options.retryDelay ?? SAVE_RETRY_DELAY;
	const listeners = new Set<() => void>();
	let snapshot = options.initial;
	let pending: number | undefined;

	function flush(): void {
		pending = undefined;
		if (busy()) {
			pending = timers.setTimeout(flush, retryDelay);
			return;
		}
		save(snapshot);
	}

	function update(next: Preferences): void {
		snapshot = next;
		for (const listener of [...listeners]) listener();
		if (pending === undefined) flush();
	}

	return {
		getSnapshot: () => snapshot,

		subscribe(listener) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},

		setPen(change) {
			const pen = { ...snapshot.pen, ...change };
			const current = snapshot.pen;
			if (
				pen.color === current.color &&
				pen.width === current.width &&
				pen.opacity === current.opacity &&
				pen.smoothing === current.smoothing
			) {
				return;
			}
			update({ ...snapshot, pen });
		},

		setEraser(change) {
			const eraser = { ...snapshot.eraser, ...change };
			if (
				eraser.mode === snapshot.eraser.mode &&
				eraser.size === snapshot.eraser.size
			) {
				return;
			}
			update({ ...snapshot, eraser });
		},

		setSelection(change) {
			const selection = { ...snapshot.selection, ...change };
			if (selection.shape === snapshot.selection.shape) return;
			update({ ...snapshot, selection });
		},

		setTool(tool) {
			if (tool !== snapshot.tool) update({ ...snapshot, tool });
		},

		setPenOnly(mode) {
			if (mode !== snapshot.penOnly) update({ ...snapshot, penOnly: mode });
		},

		setHand(hand) {
			if (hand !== snapshot.hand) update({ ...snapshot, hand });
		},

		setSingleKeys(on) {
			if (on !== snapshot.singleKeys) update({ ...snapshot, singleKeys: on });
		},

		recordPenStroke() {
			if (snapshot.penOnly === 'auto') update({ ...snapshot, penOnly: 'on' });
		},
	};
}
