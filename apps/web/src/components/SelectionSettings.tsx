import { Lasso, SquareDashed } from 'lucide-react';
import { useId, useState, useSyncExternalStore } from 'react';
import type { PreferencesStore } from '../preferences-store';
import type { SelectionPreferences } from '../selection-presets';
import { SELECTION_SHAPES } from '../selection-presets';
import { strings } from '../strings';
import { PresetGroup } from './PresetGroup';
import { ToolButton } from './ToolButton';
import { toolPanelClass } from './tool-panel';

type SelectionSettingsProps = {
	readonly preferences: PreferencesStore;
};

/** The button shows the shape a drag selects with. */
const SHAPE_ICONS = {
	lasso: Lasso,
	rectangle: SquareDashed,
} as const satisfies Record<SelectionPreferences['shape'], unknown>;

/** The selection tool and its settings panel. Changes apply to the next gesture. */
export function SelectionSettings({ preferences }: SelectionSettingsProps) {
	const { tool, selection, hand } = useSyncExternalStore(
		preferences.subscribe,
		preferences.getSnapshot,
	);
	const [open, setOpen] = useState(false);
	const panelId = useId();

	return (
		<>
			<ToolButton
				label={strings.toolNames.select}
				icon={SHAPE_ICONS[selection.shape]}
				shortcut={strings.toolKeys.select}
				active={tool === 'select'}
				panelId={panelId}
				panelOpen={open}
				onSelect={() => preferences.setTool('select')}
			/>

			<div
				id={panelId}
				popover="auto"
				role="dialog"
				aria-label={strings.selectionSettings}
				onToggle={(event) => setOpen(event.newState === 'open')}
				className={toolPanelClass(hand)}
			>
				<PresetGroup
					legend={strings.selectionShape}
					name="selection-shape"
					columns={2}
					value={selection.shape}
					onChange={(shape) => preferences.setSelection({ shape })}
					options={SELECTION_SHAPES.map((shape) => ({
						value: shape,
						label: strings.selectionShapeNames[shape],
					}))}
				/>
			</div>
		</>
	);
}
