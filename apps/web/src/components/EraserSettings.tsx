import { Eraser } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import type { EraserSize } from '../eraser-presets';
import { ERASER_MODES, ERASER_SIZES } from '../eraser-presets';
import type { PreferencesStore } from '../preferences-store';
import { strings } from '../strings';
import { PanelSection } from './DockedPanel';
import { PresetGroup } from './PresetGroup';
import { ToolButton } from './ToolButton';
import type { ToolButtonsProps } from './tool-buttons';

/** Circles that show the size presets in relation to each other. */
const SIZE_RINGS: Record<EraserSize, string> = {
	8: 'size-1.5',
	16: 'size-2.5',
	32: 'size-4',
	64: 'size-6',
};

/** The eraser button. */
export function EraserButton({
	preferences,
	panelId,
	panelOpen,
	onPress,
	buttonRef,
}: ToolButtonsProps) {
	const tool = useSyncExternalStore(
		preferences.subscribe,
		() => preferences.getSnapshot().tool,
	);
	return (
		<ToolButton
			ref={buttonRef}
			label={strings.toolNames.eraser}
			icon={Eraser}
			shortcut={strings.toolKeys.eraser}
			active={tool === 'eraser'}
			panelId={panelId}
			panelOpen={panelOpen}
			onPress={onPress}
		/>
	);
}

/** The options of the eraser. Changes apply to the next gesture. */
export function EraserOptions({
	preferences,
}: {
	readonly preferences: PreferencesStore;
}) {
	const eraser = useSyncExternalStore(
		preferences.subscribe,
		() => preferences.getSnapshot().eraser,
	);

	return (
		<>
			<PanelSection>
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
			</PanelSection>
			<PanelSection>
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
			</PanelSection>
		</>
	);
}
