import type { EditorStore, SelectionController } from '@handwriting/core';
import type { RefObject } from 'react';
import { useRef, useSyncExternalStore } from 'react';
import type { EditorActions } from '../editor-actions';
import type { Palette } from '../pen-presets';
import type { Tool } from '../preferences';
import type { PreferencesStore } from '../preferences-store';
import { strings } from '../strings';
import { openAfterPress } from '../tool-panel-state';
import { DockedPanel } from './DockedPanel';
import { EraserButton, EraserOptions } from './EraserSettings';
import { PenButton, PenOptions } from './PenSettings';
import { SelectionButton, SelectionOptions } from './SelectionSettings';

type ToolsProps = {
	readonly preferences: PreferencesStore;
	readonly palette: Palette;
	readonly store: EditorStore;
	readonly selection: SelectionController;
	readonly actions: EditorActions;
	/** Whether the platform uses ⌘ for shortcuts. */
	readonly apple: boolean;
	/** Id of the panel all tools share; the action bar of a selection points at it too. */
	readonly panelId: string;
	/** Whether the tool panel is open. One flag: the panel follows the active tool. */
	readonly panelOpen: boolean;
	readonly onPanelOpenChange: (open: boolean) => void;
};

/**
 * The tools, stacked beside the canvas on the side of the free hand, and their
 * options: one capsule with the buttons in one column and, while the panel is
 * open, the options of the active tool in a second column towards the paper.
 * Pressing an inactive tool picks it, so an open panel follows it; pressing the
 * active tool shows or hides the panel.
 */
export function Tools({
	preferences,
	palette,
	store,
	selection,
	actions,
	apple,
	panelId,
	panelOpen,
	onPanelOpenChange,
}: ToolsProps) {
	const { tool, hand } = useSyncExternalStore(
		preferences.subscribe,
		preferences.getSnapshot,
	);
	const buttons = {
		pen: useRef<HTMLButtonElement>(null),
		eraser: useRef<HTMLButtonElement>(null),
		select: useRef<HTMLButtonElement>(null),
	} as const satisfies Record<Tool, RefObject<HTMLButtonElement | null>>;

	function buttonProps(target: Tool) {
		const active = tool === target;
		return {
			preferences,
			panelId,
			panelOpen: active && panelOpen,
			buttonRef: buttons[target],
			onPress: () => {
				if (!active) preferences.setTool(target);
				onPanelOpenChange(openAfterPress(panelOpen, active));
			},
		};
	}

	return (
		<div
			className={`absolute top-1/2 z-10 flex -translate-y-1/2 items-center rounded-3xl bg-paper shadow-sm ring-1 ring-edge ${hand === 'left' ? 'right-2 flex-row-reverse' : 'left-2'}`}
		>
			<fieldset aria-label={strings.tools} className="flex flex-col gap-1 p-1">
				<PenButton {...buttonProps('pen')} />
				<EraserButton {...buttonProps('eraser')} />
				<SelectionButton {...buttonProps('select')} />
			</fieldset>
			{panelOpen && (
				<DockedPanel
					id={panelId}
					label={strings.toolOptions[tool]}
					hand={hand}
					onClose={() => {
						buttons[tool].current?.focus();
						onPanelOpenChange(false);
					}}
				>
					{tool === 'pen' && (
						<PenOptions preferences={preferences} palette={palette} />
					)}
					{tool === 'eraser' && <EraserOptions preferences={preferences} />}
					{tool === 'select' && (
						<SelectionOptions
							preferences={preferences}
							palette={palette}
							store={store}
							selection={selection}
							actions={actions}
							apple={apple}
						/>
					)}
				</DockedPanel>
			)}
		</div>
	);
}
