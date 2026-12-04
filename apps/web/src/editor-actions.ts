import type { EditorStore } from '@handwriting/core';

/**
 * The history and clear actions behind every control that triggers them:
 * toolbar buttons, keyboard shortcuts, finger taps and the "Cleared" hint.
 * Each returns whether the document changed.
 */
export type EditorActions = {
	undo(): boolean;
	redo(): boolean;
	clear(): boolean;
};

export type EditorActionsOptions = {
	readonly store: EditorStore;
	/** Whether a gesture (a stroke or an erasing movement) is in progress. */
	readonly busy: () => boolean;
	/** Called after a clear that removed something, so the UI can offer to undo it. */
	readonly onCleared?: () => void;
};

/**
 * While a gesture is in progress, every action does nothing. A stroke is not
 * in the document yet, so undoing would remove the stroke before it instead;
 * an erasing movement would be cancelled. One gesture must stay one history entry.
 */
export function createEditorActions(
	options: EditorActionsOptions,
): EditorActions {
	const { store, busy, onCleared } = options;

	return {
		undo: () => !busy() && store.undo(),
		redo: () => !busy() && store.redo(),
		clear() {
			if (busy() || !store.clear()) return false;
			onCleared?.();
			return true;
		},
	};
}
