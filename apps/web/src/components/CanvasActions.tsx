import type {
	EditorStore,
	SelectionController,
	ViewStore,
} from '@handwriting/core';
import { isFit } from '@handwriting/core';
import { Delete, Redo2, Shrink, Trash2, Undo2 } from 'lucide-react';
import { useRef, useSyncExternalStore } from 'react';
import type { ClearedHint as ClearedHintStore } from '../cleared-hint';
import type { EditorActions } from '../editor-actions';
import { useEditorState } from '../hooks/use-editor-state';
import type { PaperPalette } from '../paper-presets';
import type { Hand } from '../preferences';
import { strings } from '../strings';
import type { ViewActions } from '../view-actions';
import { ActionButton } from './ActionButton';
import { ClearedHint } from './ClearedHint';
import { PaperSettings } from './PaperSettings';

type CanvasActionsProps = {
	readonly store: EditorStore;
	readonly selection: SelectionController;
	readonly actions: EditorActions;
	readonly view: ViewStore;
	readonly viewActions: ViewActions;
	readonly hint: ClearedHintStore;
	readonly paperPalette: PaperPalette;
	/** The writing hand: the hint appears on the side of the other hand. */
	readonly hand: Hand;
	/** Whether the platform uses ⌘ for shortcuts. */
	readonly apple: boolean;
};

const KEY_SHORTCUTS = {
	apple: { undo: 'Meta+Z', redo: 'Meta+Shift+Z', fit: 'Meta+0' },
	other: {
		undo: 'Control+Z',
		redo: 'Control+Shift+Z Control+Y',
		fit: 'Control+0',
	},
} as const;

/**
 * The paper of the page, fitting the page into view, undo, redo and clear,
 * stacked on the side opposite the tools. While strokes
 * are selected, a button to delete them joins them, and a status region
 * announces how many are selected.
 */
export function CanvasActions({
	store,
	selection,
	actions,
	view,
	viewActions,
	hint,
	paperPalette,
	hand,
	apple,
}: CanvasActionsProps) {
	// A boolean, so zooming and panning render only when fitting becomes possible.
	const fitted = useSyncExternalStore(view.subscribe, () =>
		isFit(view.getSnapshot()),
	);
	const canUndo = useEditorState(store, (state) => state.canUndo);
	const canRedo = useEditorState(store, (state) => state.canRedo);
	const empty = useEditorState(
		store,
		(state) => state.document.elements.length === 0,
	);
	const selected = useSyncExternalStore(
		selection.subscribe,
		() => selection.getSnapshot().ids.size,
	);
	const clearRef = useRef<HTMLButtonElement>(null);
	const platform = apple ? 'apple' : 'other';
	const labels = strings.shortcutLabels[platform];
	const keys = KEY_SHORTCUTS[platform];

	function undoClear(): void {
		actions.undo();
		// The hint and its button disappear; keep the focus near where it was.
		clearRef.current?.focus();
	}

	return (
		<fieldset
			aria-label={strings.canvasActions}
			className="flex flex-col gap-1 rounded-full bg-paper p-1 shadow-sm ring-1 ring-edge"
		>
			<PaperSettings
				store={store}
				actions={actions}
				palette={paperPalette}
				hand={hand}
			/>
			<ActionButton
				label={strings.fitPage}
				icon={Shrink}
				onPress={viewActions.fit}
				disabled={fitted}
				shortcutLabel={labels.fit}
				keyShortcuts={keys.fit}
			/>
			<ActionButton
				label={strings.undo}
				icon={Undo2}
				onPress={actions.undo}
				disabled={!canUndo}
				shortcutLabel={labels.undo}
				keyShortcuts={keys.undo}
			/>
			<ActionButton
				label={strings.redo}
				icon={Redo2}
				onPress={actions.redo}
				disabled={!canRedo}
				shortcutLabel={labels.redo}
				keyShortcuts={keys.redo}
			/>
			<ActionButton
				ref={clearRef}
				label={strings.clear}
				icon={Trash2}
				onPress={actions.clear}
				disabled={empty}
			/>
			{selected > 0 && (
				<ActionButton
					label={strings.deleteSelection}
					icon={Delete}
					onPress={actions.deleteSelection}
					shortcutLabel={strings.deleteKey}
					keyShortcuts="Delete Backspace"
				/>
			)}
			<div role="status" className="sr-only">
				{strings.selectedAnnouncement(selected)}
			</div>
			{/* Right after the clear button in the tab order, wherever it is shown. */}
			<ClearedHint hint={hint} hand={hand} onUndo={undoClear} />
		</fieldset>
	);
}
