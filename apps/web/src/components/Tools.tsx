import type { EditorStore, SelectionController } from '@handwriting/core';
import type { EditorActions } from '../editor-actions';
import type { Palette } from '../pen-presets';
import type { PreferencesStore } from '../preferences-store';
import { strings } from '../strings';
import { EraserSettings } from './EraserSettings';
import { PenSettings } from './PenSettings';
import { SelectionSettings } from './SelectionSettings';

type ToolsProps = {
	readonly preferences: PreferencesStore;
	readonly palette: Palette;
	readonly store: EditorStore;
	readonly selection: SelectionController;
	readonly actions: EditorActions;
	/** Whether the platform uses ⌘ for shortcuts. */
	readonly apple: boolean;
	/** Id of the selection settings panel, which the action bar opens too. */
	readonly selectionPanelId: string;
};

/** The tools, stacked beside the canvas on the side of the free hand. */
export function Tools({
	preferences,
	palette,
	store,
	selection,
	actions,
	apple,
	selectionPanelId,
}: ToolsProps) {
	return (
		<fieldset
			aria-label={strings.tools}
			className="flex flex-col gap-1 rounded-full bg-paper p-1 shadow-sm ring-1 ring-edge"
		>
			<PenSettings preferences={preferences} palette={palette} />
			<EraserSettings preferences={preferences} />
			<SelectionSettings
				preferences={preferences}
				palette={palette}
				store={store}
				selection={selection}
				actions={actions}
				apple={apple}
				panelId={selectionPanelId}
			/>
		</fieldset>
	);
}
