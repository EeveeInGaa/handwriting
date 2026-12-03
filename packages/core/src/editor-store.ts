import type { Command } from './commands';
import { applyCommand, clearCommand, isEmptyCommand } from './commands';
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
import type { InkDocument } from './model';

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
	/** Starts collecting the commands of one gesture. Cancels a gesture that is still active. */
	beginGesture(): void;
	/** Applies a command right away, as part of the active gesture. Ignored without one. */
	preview(command: Command): boolean;
	/** Turns everything the gesture applied into one history entry. */
	commitGesture(): boolean;
	/** Restores the document exactly as it was when the gesture began. */
	cancelGesture(): boolean;
};

type Gesture = {
	readonly start: InkDocument;
	readonly commands: Command[];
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
			gesture = { start: document, commands: [] };
			publish();
		},

		preview(command) {
			if (gesture === undefined || isEmptyCommand(command)) return false;
			gesture.commands.push(command);
			document = touched(applyCommand(document, command));
			publish();
			return true;
		},

		commitGesture() {
			if (gesture === undefined) return false;
			const { commands } = gesture;
			gesture = undefined;
			// The document already shows the gesture; only the history entry is missing.
			if (commands.length > 0) {
				history = recordEntry(history, [...commands], limit);
			}
			publish();
			return commands.length > 0;
		},

		cancelGesture() {
			const cancelled = dropGesture();
			publish();
			return cancelled;
		},
	};
}
