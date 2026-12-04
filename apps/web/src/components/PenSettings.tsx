import { PenLine } from 'lucide-react';
import { useId, useState, useSyncExternalStore } from 'react';
import type { Palette, WidthPreset } from '../pen-presets';
import {
	OPACITY_PRESETS,
	penColorToken,
	SMOOTHING_PRESET_IDS,
	SMOOTHING_PRESETS,
	WIDTH_PRESETS,
} from '../pen-presets';
import { showsPenOnlySwitch } from '../preferences';
import type { PreferencesStore } from '../preferences-store';
import { strings } from '../strings';
import { PresetGroup } from './PresetGroup';
import { ToolButton } from './ToolButton';
import { toolPanelClass } from './tool-panel';

type PenSettingsProps = {
	readonly preferences: PreferencesStore;
	readonly palette: Palette;
};

/** Dot sizes that show the width presets in relation to each other. */
const WIDTH_DOTS: Record<WidthPreset, string> = {
	2: 'size-1',
	4: 'size-1.5',
	8: 'size-2.5',
	14: 'size-4',
	24: 'size-6',
};

/**
 * The pen button and its settings panel. The panel is a native popover: it
 * opens above everything, and Escape or a tap outside closes it. Changes apply
 * to the next stroke.
 */
export function PenSettings({ preferences, palette }: PenSettingsProps) {
	const { tool, pen, penOnly, hand } = useSyncExternalStore(
		preferences.subscribe,
		preferences.getSnapshot,
	);
	const [open, setOpen] = useState(false);
	const panelId = useId();
	const hintId = useId();

	return (
		<>
			<ToolButton
				label={strings.toolNames.pen}
				icon={PenLine}
				shortcut={strings.toolKeys.pen}
				active={tool === 'pen'}
				panelId={panelId}
				panelOpen={open}
				onSelect={() => preferences.setTool('pen')}
				badge={
					<span
						aria-hidden="true"
						className="absolute right-1.5 bottom-1.5 size-2.5 rounded-full ring-2 ring-paper"
						style={{ backgroundColor: pen.color, opacity: pen.opacity }}
					/>
				}
			/>

			<div
				id={panelId}
				popover="auto"
				role="dialog"
				aria-label={strings.penSettings}
				onToggle={(event) => setOpen(event.newState === 'open')}
				className={toolPanelClass(hand)}
			>
				<div className="flex flex-col gap-4">
					<PresetGroup
						legend={strings.color}
						name="pen-color"
						columns={4}
						value={pen.color}
						onChange={(color) => preferences.setPen({ color })}
						options={palette.map(({ id, color }) => ({
							value: color,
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
						legend={strings.width}
						name="pen-width"
						value={pen.width}
						onChange={(width) => preferences.setPen({ width })}
						options={WIDTH_PRESETS.map((width) => ({
							value: width,
							label: strings.widthNames[width],
							preview: (
								<span className={`${WIDTH_DOTS[width]} rounded-full bg-ink`} />
							),
						}))}
					/>
					<PresetGroup
						legend={strings.opacity}
						name="pen-opacity"
						value={pen.opacity}
						onChange={(opacity) => preferences.setPen({ opacity })}
						options={OPACITY_PRESETS.map((opacity) => ({
							value: opacity,
							label: strings.opacityName(opacity),
							preview: (
								<span
									className="size-6 rounded-full ring-1 ring-edge"
									style={{ backgroundColor: pen.color, opacity }}
								/>
							),
						}))}
					/>
					<PresetGroup
						legend={strings.smoothing}
						name="pen-smoothing"
						columns={2}
						value={pen.smoothing}
						onChange={(smoothing) => preferences.setPen({ smoothing })}
						options={SMOOTHING_PRESET_IDS.map((id) => ({
							value: SMOOTHING_PRESETS[id],
							label: strings.smoothingNames[id],
						}))}
					/>
					<PresetGroup
						legend={strings.writingHand}
						name="writing-hand"
						columns={2}
						value={hand}
						onChange={(next) => preferences.setHand(next)}
						options={(['left', 'right'] as const).map((value) => ({
							value,
							label: strings.handNames[value],
						}))}
					/>
					{showsPenOnlySwitch(penOnly) && (
						<div>
							<label className="flex cursor-pointer items-center justify-between gap-3 font-semibold text-sm">
								{strings.penOnly}
								<input
									type="checkbox"
									role="switch"
									checked={penOnly === 'on'}
									aria-checked={penOnly === 'on'}
									onChange={(event) =>
										preferences.setPenOnly(event.target.checked ? 'on' : 'off')
									}
									aria-describedby={hintId}
									className="size-5 shrink-0 cursor-pointer accent-ink"
								/>
							</label>
							<p id={hintId} className="mt-1 text-ink/70 text-xs">
								{strings.penOnlyHint}
							</p>
						</div>
					)}
				</div>
			</div>
		</>
	);
}
