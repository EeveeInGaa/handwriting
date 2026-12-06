import type { Command, ElementsCommand } from './commands';
import {
	applyCommand,
	clearCommand,
	diffCommand,
	isEmptyCommand,
} from './commands';
import { createDocument } from './create';
import type { Clock } from './environment';
import type { History } from './history';
import {
	applyEntry,
	EMPTY_HISTORY,
	HISTORY_LIMIT,
	recordEntry,
	revertEntry,
	takeRedo,
	takeUndo,
} from './history';
import type { InkDocument, Paper } from './model';

/**
 * Everything the UI reads from the editor. A snapshot never changes; every
 * change produces a new one, and `getSnapshot` returns the same object until then.
 */
export type EditorSnapshot = {
	readonly document: InkDocument;
	readonly canUndo: boolean;
	readonly canRedo: boolean;
	/** True between `beginGesture` and its commit or cancel. Autosave waits for it to end. */
	readonly gestureActive: boolean;
};

export type EditorStoreOptions = {
	readonly clock: Clock;
	/** Document to start with. A new empty document when omitted. */
	readonly document?: InkDocument;
	/** Maximum number of undo steps, at least 1. */
	readonly historyLimit?: number;
};

/**
 * External store for `useSyncExternalStore`: `subscribe` and `getSnapshot` are
 * plain functions without `this`, so they can be passed around directly.
 *
 * Every method that changes the document returns whether it did. Starting a new
 * edit, undo, redo or clear while a gesture is active cancels the gesture first.
 */
export type EditorStore = {
	getSnapshot(): EditorSnapshot;
	/** Calls the listener after every change. Returns a function that unsubscribes. */
	subscribe(listener: () => void): () => void;
	/** Applies a command as one history entry. An empty command is ignored. */
	execute(command: Command): boolean;
	undo(): boolean;
	redo(): boolean;
	/** Removes every element as one undoable entry. Does nothing on an empty document. */
	clear(): boolean;
	/**
	 * Gives the page another paper. The paper is a setting over the page, not
	 * an edit of it: it leaves no history entry, and undo and redo keep it.
	 * Does nothing when the page already has it.
	 */
	setPaper(paper: Paper): boolean;
	/** Starts a gesture. Cancels a gesture that is still active. */
	beginGesture(): void;
	/**
	 * Applies a command right away, as part of the active gesture. Ignored
	 * without one. Gestures change elements only, so their net change is an
	 * element command.
	 */
	preview(command: ElementsCommand): boolean;
	/**
	 * Turns the result of the gesture into one history entry: one command from
	 * the document at its start to the document now. Intermediate states, such
	 * as fragments that were cut again later in the gesture, are not kept.
	 */
	commitGesture(): boolean;
	/** Restores the document exactly as it was when the gesture began. */
	cancelGesture(): boolean;
};

type Gesture = {
	readonly start: InkDocument;
};

export function createEditorStore(options: EditorStoreOptions): EditorStore {
	const { clock } = options;
	const limit = options.historyLimit ?? HISTORY_LIMIT;

	let document = options.document ?? createDocument(clock);
	let history: History = EMPTY_HISTORY;
	let gesture: Gesture | undefined;
	let snapshot = buildSnapshot();
	const listeners = new Set<() => void>();

	function buildSnapshot(): EditorSnapshot {
		return {
			document,
			canUndo: history.past.length > 0,
			canRedo: history.future.length > 0,
			gestureActive: gesture !== undefined,
		};
	}

	/** A clock that runs backwards must not produce an edit before the document existed. */
	function touched(next: InkDocument): InkDocument {
		return { ...next, updatedAt: Math.max(next.createdAt, clock.now()) };
	}

	/**
	 * Publishes a new snapshot when anything visible changed. Each public method
	 * calls it once at the end, so listeners never see intermediate states.
	 */
	function publish(): void {
		const next = buildSnapshot();
		if (
			next.document === snapshot.document &&
			next.canUndo === snapshot.canUndo &&
			next.canRedo === snapshot.canRedo &&
			next.gestureActive === snapshot.gestureActive
		) {
			return;
		}
		snapshot = next;
		// A copy, so listeners may subscribe or unsubscribe while being notified.
		for (const listener of [...listeners]) listener();
	}

	function dropGesture(): boolean {
		if (gesture === undefined) return false;
		document = gesture.start;
		gesture = undefined;
		return true;
	}

	function executeCommand(command: Command): boolean {
		if (isEmptyCommand(command)) return false;
		document = touched(applyCommand(document, command));
		history = recordEntry(history, [command], limit);
		return true;
	}

	return {
		getSnapshot: () => snapshot,

		subscribe(listener) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},

		execute(command) {
			dropGesture();
			const changed = executeCommand(command);
			publish();
			return changed;
		},

		clear() {
			dropGesture();
			const changed = executeCommand(clearCommand(document));
			publish();
			return changed;
		},

		setPaper(paper) {
			dropGesture();
			const changed =
				paper.pattern !== document.paper.pattern ||
				paper.color !== document.paper.color;
			if (changed) document = touched({ ...document, paper });
			publish();
			return changed;
		},

		undo() {
			dropGesture();
			const step = takeUndo(history);
			if (step !== undefined) {
				document = touched(revertEntry(document, step.entry));
				history = step.history;
			}
			publish();
			return step !== undefined;
		},

		redo() {
			dropGesture();
			const step = takeRedo(history);
			if (step !== undefined) {
				document = touched(applyEntry(document, step.entry));
				history = step.history;
			}
			publish();
			return step !== undefined;
		},

		beginGesture() {
			dropGesture();
			gesture = { start: document };
			publish();
		},

		preview(command) {
			if (gesture === undefined || isEmptyCommand(command)) return false;
			document = touched(applyCommand(document, command));
			publish();
			return true;
		},

		commitGesture() {
			if (gesture === undefined) return false;
			const change = diffCommand(gesture.start, document);
			gesture = undefined;
			// The document already shows the gesture; only the history entry is missing.
			const changed = !isEmptyCommand(change);
			if (changed) history = recordEntry(history, [change], limit);
			publish();
			return changed;
		},

		cancelGesture() {
			const cancelled = dropGesture();
			publish();
			return cancelled;
		},
	};
}
