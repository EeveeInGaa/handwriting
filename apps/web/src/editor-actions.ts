import type { EditorStore, SelectionController } from '@handwriting/core';

/**
 * The history, clear and selection actions behind every control that triggers
 * them: toolbar buttons, keyboard shortcuts, finger taps and the "Cleared"
 * hint. Each returns whether the document or the selection changed.
 */
export type EditorActions = {
	undo(): boolean;
	redo(): boolean;
	clear(): boolean;
	selectAll(): boolean;
	deselect(): boolean;
	deleteSelection(): boolean;
};

export type EditorActionsOptions = {
	readonly store: EditorStore;
	readonly selection: SelectionController;
	/** Whether a gesture (a stroke, an erasing movement or a selection gesture) is in progress. */
	readonly busy: () => boolean;
	/** Called after a clear that removed something, so the UI can offer to undo it. */
	readonly onCleared?: () => void;
};

/**
 * While a gesture is in progress, every action does nothing. A stroke is not
 * in the document yet, so undoing would remove the stroke before it instead;
 * an erasing movement would be cancelled; a selection that is being moved
 * would change under the pointer. One gesture must stay one history entry.
 */
export function createEditorActions(
	options: EditorActionsOptions,
): EditorActions {
	const { store, selection, busy, onCleared } = options;

	return {
		undo: () => !busy() && store.undo(),
		redo: () => !busy() && store.redo(),
		clear() {
			if (busy() || !store.clear()) return false;
			onCleared?.();
			return true;
		},
		selectAll: () => !busy() && selection.selectAll(),
		deselect: () => !busy() && selection.deselect(),
		deleteSelection: () => !busy() && selection.deleteSelected(),
	};
}
