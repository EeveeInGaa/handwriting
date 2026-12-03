import type { EditorStore, PenController } from '@handwriting/core';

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
	readonly pen: PenController;
	/** Called after a clear that removed something, so the UI can offer to undo it. */
	readonly onCleared?: () => void;
};

/**
 * While a stroke is being drawn, every action does nothing. The stroke is not
 * in the document yet, so undoing would remove the stroke before it instead,
 * and one gesture must stay one history entry.
 */
export function createEditorActions(
	options: EditorActionsOptions,
): EditorActions {
	const { store, pen, onCleared } = options;
	const drawing = (): boolean => pen.getLive() !== undefined;

	return {
		undo: () => !drawing() && store.undo(),
		redo: () => !drawing() && store.redo(),
		clear() {
			if (drawing() || !store.clear()) return false;
			onCleared?.();
			return true;
		},
	};
}
