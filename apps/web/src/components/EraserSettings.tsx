import { Eraser } from 'lucide-react';
import { useId, useState, useSyncExternalStore } from 'react';
import type { EraserSize } from '../eraser-presets';
import { ERASER_MODES, ERASER_SIZES } from '../eraser-presets';
import type { PreferencesStore } from '../preferences-store';
import { strings } from '../strings';
import { PresetGroup } from './PresetGroup';
import { ToolButton } from './ToolButton';
import { toolPanelClass } from './tool-panel';

type EraserSettingsProps = {
	readonly preferences: PreferencesStore;
};

/** Circles that show the size presets in relation to each other. */
const SIZE_RINGS: Record<EraserSize, string> = {
	8: 'size-1.5',
	16: 'size-2.5',
	32: 'size-4',
	64: 'size-6',
};

/** The eraser button and its settings panel. Changes apply to the next gesture. */
export function EraserSettings({ preferences }: EraserSettingsProps) {
	const { tool, eraser, hand } = useSyncExternalStore(
		preferences.subscribe,
		preferences.getSnapshot,
	);
	const [open, setOpen] = useState(false);
	const panelId = useId();

	return (
		<>
			<ToolButton
				label={strings.toolNames.eraser}
				icon={Eraser}
				shortcut={strings.toolKeys.eraser}
				active={tool === 'eraser'}
				panelId={panelId}
				panelOpen={open}
				onSelect={() => preferences.setTool('eraser')}
			/>

			<div
				id={panelId}
				popover="auto"
				role="dialog"
				aria-label={strings.eraserSettings}
				onToggle={(event) => setOpen(event.newState === 'open')}
				className={toolPanelClass(hand)}
			>
				<div className="flex flex-col gap-4">
					<PresetGroup
						legend={strings.eraserMode}
						name="eraser-mode"
						columns={2}
						value={eraser.mode}
						onChange={(mode) => preferences.setEraser({ mode })}
						options={ERASER_MODES.map((mode) => ({
							value: mode,
							label: strings.eraserModeNames[mode],
						}))}
					/>
					<PresetGroup
						legend={strings.eraserSize}
						name="eraser-size"
						value={eraser.size}
						onChange={(size) => preferences.setEraser({ size })}
						options={ERASER_SIZES.map((size) => ({
							value: size,
							label: strings.eraserSizeNames[size],
							preview: (
								<span
									className={`${SIZE_RINGS[size]} rounded-full ring-1 ring-ink`}
								/>
							),
						}))}
					/>
				</div>
			</div>
		</>
	);
}
