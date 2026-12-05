import type {
	EditorStore,
	HexColor,
	SelectionController,
	Shared,
} from '@handwriting/core';
import { selectionStyle } from '@handwriting/core';
import {
	CaretsToAxisDashedHorizontal,
	CaretsToAxisDashedVertical,
	ClipboardPaste,
	Copy,
	CopyPlus,
	Lasso,
	Scissors,
	SquareDashed,
} from 'lucide-react';
import { useState, useSyncExternalStore } from 'react';
import type { EditorActions } from '../editor-actions';
import { useEditorState } from '../hooks/use-editor-state';
import type { Palette, WidthPreset } from '../pen-presets';
import { OPACITY_PRESETS, penColorToken, WIDTH_PRESETS } from '../pen-presets';
import type { PreferencesStore } from '../preferences-store';
import type { SelectionPreferences } from '../selection-presets';
import { SELECTION_SHAPES } from '../selection-presets';
import { strings } from '../strings';
import { ActionButton } from './ActionButton';
import { PresetGroup } from './PresetGroup';
import { ToolButton } from './ToolButton';
import { toolPanelClass } from './tool-panel';

type SelectionSettingsProps = {
	readonly preferences: PreferencesStore;
	readonly palette: Palette;
	readonly store: EditorStore;
	readonly selection: SelectionController;
	readonly actions: EditorActions;
	/** Whether the platform uses ⌘ for shortcuts. */
	readonly apple: boolean;
	/** Id of the settings panel; the action bar at the selection opens it too. */
	readonly panelId: string;
};

/** The button shows the shape a drag selects with. */
const SHAPE_ICONS = {
	lasso: Lasso,
	rectangle: SquareDashed,
} as const satisfies Record<SelectionPreferences['shape'], unknown>;

/** Dot sizes that show the width presets in relation to each other. */
const WIDTH_DOTS: Record<WidthPreset, string> = {
	2: 'size-1',
	4: 'size-1.5',
	8: 'size-2.5',
	14: 'size-4',
	24: 'size-6',
};

const KEY_SHORTCUTS = {
	apple: {
		duplicate: 'Meta+D',
		copy: 'Meta+C',
		cut: 'Meta+X',
		paste: 'Meta+V',
	},
	other: {
		duplicate: 'Control+D',
		copy: 'Control+C',
		cut: 'Control+X',
		paste: 'Control+V',
	},
} as const;

/** The value a preset group checks, and its legend, for a shared or mixed property. */
function shared<T>(legend: string, value: Shared<T>) {
	return value === 'mixed'
		? { legend: strings.mixedLegend(legend), value: undefined }
		: { legend, value };
}

/**
 * The selection tool and its settings panel. The shape applies to the next
 * gesture. Below it, the panel edits the selection: duplicate, copy, cut,
 * paste and flip, and while strokes are selected their color, width and
 * opacity. A property the selected strokes do not share shows no choice.
 */
export function SelectionSettings({
	preferences,
	palette,
	store,
	selection,
	actions,
	apple,
	panelId,
}: SelectionSettingsProps) {
	const {
		tool,
		selection: prefs,
		hand,
	} = useSyncExternalStore(preferences.subscribe, preferences.getSnapshot);
	const { ids, canPaste } = useSyncExternalStore(
		selection.subscribe,
		selection.getSnapshot,
	);
	const document = useEditorState(store, (state) => state.document);
	const [open, setOpen] = useState(false);
	// Cheap: one pass over the selected strokes, only while the panel renders.
	const style = selectionStyle(document, ids);
	const platform = apple ? 'apple' : 'other';
	const labels = strings.shortcutLabels[platform];
	const keys = KEY_SHORTCUTS[platform];
	const none = ids.size === 0;

	function paste(): void {
		if (actions.paste()) preferences.setTool('select');
	}

	return (
		<>
			<ToolButton
				label={strings.toolNames.select}
				icon={SHAPE_ICONS[prefs.shape]}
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
				<div className="flex flex-col gap-4">
					<PresetGroup
						legend={strings.selectionShape}
						name="selection-shape"
						columns={2}
						value={prefs.shape}
						onChange={(shape) => preferences.setSelection({ shape })}
						options={SELECTION_SHAPES.map((shape) => ({
							value: shape,
							label: strings.selectionShapeNames[shape],
						}))}
					/>

					<fieldset>
						<legend className="mb-1.5 font-semibold text-sm">
							{strings.selectionActions}
						</legend>
						<div className="grid w-fit grid-cols-4 gap-1">
							<ActionButton
								label={strings.duplicate}
								icon={CopyPlus}
								onPress={actions.duplicate}
								disabled={none}
								shortcutLabel={labels.duplicate}
								keyShortcuts={keys.duplicate}
							/>
							<ActionButton
								label={strings.copy}
								icon={Copy}
								onPress={actions.copy}
								disabled={none}
								shortcutLabel={labels.copy}
								keyShortcuts={keys.copy}
							/>
							<ActionButton
								label={strings.cut}
								icon={Scissors}
								onPress={actions.cut}
								disabled={none}
								shortcutLabel={labels.cut}
								keyShortcuts={keys.cut}
							/>
							<ActionButton
								label={strings.paste}
								icon={ClipboardPaste}
								onPress={paste}
								disabled={!canPaste}
								shortcutLabel={labels.paste}
								keyShortcuts={keys.paste}
							/>
							<ActionButton
								label={strings.mirrorHorizontal}
								icon={CaretsToAxisDashedVertical}
								onPress={() => actions.mirror('horizontal')}
								disabled={none}
							/>
							<ActionButton
								label={strings.mirrorVertical}
								icon={CaretsToAxisDashedHorizontal}
								onPress={() => actions.mirror('vertical')}
								disabled={none}
							/>
						</div>
					</fieldset>

					{style !== undefined && (
						<SelectionStyleGroups
							palette={palette}
							actions={actions}
							color={style.color}
							width={style.width}
							opacity={style.opacity}
						/>
					)}
				</div>
			</div>
		</>
	);
}

type SelectionStyleGroupsProps = {
	readonly palette: Palette;
	readonly actions: EditorActions;
	readonly color: Shared<HexColor>;
	readonly width: Shared<number>;
	readonly opacity: Shared<number>;
};

/** Color, width and opacity of the selected strokes; smoothing stays as drawn. */
function SelectionStyleGroups({
	palette,
	actions,
	color,
	width,
	opacity,
}: SelectionStyleGroupsProps) {
	const colorGroup = shared(strings.color, color);
	const widthGroup = shared(strings.width, width);
	const opacityGroup = shared(strings.opacity, opacity);
	// Opacity previews show the shared color, or the ink color when it differs.
	const previewColor = color === 'mixed' ? 'var(--color-ink)' : color;

	return (
		<section
			aria-label={strings.selectionStyle}
			className="flex flex-col gap-4"
		>
			<PresetGroup
				legend={colorGroup.legend}
				name="selection-color"
				columns={4}
				value={colorGroup.value}
				onChange={(next) => actions.restyle({ color: next })}
				options={palette.map(({ id, color: value }) => ({
					value,
					label: strings.colorNames[id],
					preview: (
						<span
							className="size-6 rounded-full ring-1 ring-edge"
							style={{ backgroundColor: `var(${penColorToken(id)})` }}
						/>
					),
				}))}
			/>
			<PresetGroup
				legend={widthGroup.legend}
				name="selection-width"
				value={widthGroup.value}
				onChange={(next) => actions.restyle({ width: next })}
				options={WIDTH_PRESETS.map((value) => ({
					value,
					label: strings.widthNames[value],
					preview: (
						<span className={`${WIDTH_DOTS[value]} rounded-full bg-ink`} />
					),
				}))}
			/>
			<PresetGroup
				legend={opacityGroup.legend}
				name="selection-opacity"
				value={opacityGroup.value}
				onChange={(next) => actions.restyle({ opacity: next })}
				options={OPACITY_PRESETS.map((value) => ({
					value,
					label: strings.opacityName(value),
					preview: (
						<span
							className="size-6 rounded-full ring-1 ring-edge"
							style={{ backgroundColor: previewColor, opacity: value }}
						/>
					),
				}))}
			/>
		</section>
	);
}
