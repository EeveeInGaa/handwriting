import type {
	EditorStore,
	MirrorAxis,
	Paper,
	SelectionController,
	StyleChange,
} from '@handwriting/core';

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
	copy(): boolean;
	cut(): boolean;
	paste(): boolean;
	duplicate(): boolean;
	restyle(change: StyleChange): boolean;
	mirror(axis: MirrorAxis): boolean;
	/** Gives the page another paper, outside the undo steps. */
	setPaper(paper: Paper): boolean;
};

export type EditorActionsOptions = {
	readonly store: EditorStore;
	readonly selection: SelectionController;
	/** Whether a gesture (a stroke, an erasing movement or a selection gesture) is in progress. */
	readonly busy: () => boolean;
	/** Called after a clear that removed something, so the UI can offer to undo it. */
	readonly onCleared?: () => void;
	/** Names the cause of a change, so it can be announced as what it is. */
	readonly because?: <T>(cause: 'undo' | 'redo' | 'clear', run: () => T) => T;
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
	const because = options.because ?? ((_cause, run) => run());

	return {
		undo: () => !busy() && because('undo', () => store.undo()),
		redo: () => !busy() && because('redo', () => store.redo()),
		clear() {
			if (busy() || !because('clear', () => store.clear())) return false;
			onCleared?.();
			return true;
		},
		selectAll: () => !busy() && selection.selectAll(),
		deselect: () => !busy() && selection.deselect(),
		deleteSelection: () => !busy() && selection.deleteSelected(),
		copy: () => !busy() && selection.copy(),
		cut: () => !busy() && selection.cut(),
		paste: () => !busy() && selection.paste(),
		duplicate: () => !busy() && selection.duplicate(),
		restyle: (change) => !busy() && selection.restyle(change),
		mirror: (axis) => !busy() && selection.mirror(axis),
		setPaper: (paper) => !busy() && store.setPaper(paper),
	};
}
