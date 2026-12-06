import type {
	EditorStore,
	SelectionController,
	ViewStore,
} from '@handwriting/core';
import { selectionBounds, selectionStyle } from '@handwriting/core';
import {
	CaretsToAxisDashedVertical,
	CopyPlus,
	Delete,
	Ellipsis,
} from 'lucide-react';
import type { MouseEvent, SyntheticEvent } from 'react';
import { useId, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import type { EditorActions } from '../editor-actions';
import { useEditorState } from '../hooks/use-editor-state';
import type { Palette } from '../pen-presets';
import { penColorToken } from '../pen-presets';
import type { PreferencesStore } from '../preferences-store';
import { barPlacement, paperScreen } from '../selection-bar';
import { strings } from '../strings';
import { ActionButton } from './ActionButton';
import { PresetGroup } from './PresetGroup';

type SelectionBarProps = {
	readonly store: EditorStore;
	readonly selection: SelectionController;
	/** The part of the canvas the paper shows; the bar follows the frame through it. */
	readonly view: ViewStore;
	readonly preferences: PreferencesStore;
	readonly actions: EditorActions;
	readonly palette: Palette;
	/** The selection settings panel, which "More" shows and hides. */
	readonly panelId: string;
	readonly panelOpen: boolean;
	readonly onPanelOpenChange: (open: boolean) => void;
};

/** Same look as `ActionButton`, for the buttons that open a popover or a panel. */
const POPOVER_BUTTON =
	'grid size-10 touch-manipulation place-items-center rounded-full text-ink outline-ink hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2';

/**
 * Pressing a button of the bar keeps the focus where it was, so the keyboard
 * shortcuts keep working on the page and no focus ring flashes on a tap.
 */
function keepFocus(event: SyntheticEvent): void {
	event.preventDefault();
}

/**
 * The most used selection actions at the frame: duplicate, delete, color,
 * flip, and "More" for the selection panel. It shows while strokes are
 * selected and no gesture runs, above the frame or, without room there,
 * below it, always on the paper. It follows the frame when the view zooms or
 * pans, and hides while the paper shows no part of it.
 *
 * It is a sibling of the drawing surface, not a child, so its pointer events
 * never reach the surface: a press on it starts no lasso, and fingers work on
 * it even when only the pen draws.
 */
export function SelectionBar({
	store,
	selection,
	view,
	preferences,
	actions,
	palette,
	panelId,
	panelOpen,
	onPanelOpenChange,
}: SelectionBarProps) {
	const tool = useSyncExternalStore(
		preferences.subscribe,
		() => preferences.getSnapshot().tool,
	);
	const ids = useSyncExternalStore(
		selection.subscribe,
		() => selection.getSnapshot().ids,
	);
	// A boolean, so a gesture re-renders the bar only when it starts and ends.
	const gesture = useSyncExternalStore(
		selection.subscribe,
		() => selection.getLive() !== undefined,
	);
	const document = useEditorState(store, (state) => state.document);
	const barRef = useRef<HTMLFieldSetElement>(null);
	const colorButtonRef = useRef<HTMLButtonElement>(null);
	const colorPanelId = useId();
	const bounds = selectionBounds(document, ids);
	const visible = tool === 'select' && bounds !== undefined && !gesture;

	// Measures the paper and the bar, so it runs before paint and again when the
	// paper resizes. It also runs when the bar shows again after a gesture: the
	// bounds of one stroke are a cached object, so they may not have changed.
	useLayoutEffect(() => {
		if (!visible) return;
		const bar = barRef.current;
		const paper = bar?.parentElement;
		if (bar == null || paper == null || bounds === undefined) return;
		function place(): void {
			if (bar == null || paper == null || bounds === undefined) return;
			const width = paper.getBoundingClientRect().width;
			if (width === 0) return;
			const placement = barPlacement(
				bounds,
				paperScreen(width, view.getSnapshot()),
				bar.offsetWidth,
			);
			// Hidden rather than unmounted: zooming and panning never render the
			// bar, so it shows again as soon as the view brings the frame back.
			bar.style.visibility = placement === undefined ? 'hidden' : '';
			if (placement === undefined) return;
			bar.style.left = `${placement.left}px`;
			bar.style.top = `${placement.top}px`;
		}
		place();
		const observer = new ResizeObserver(place);
		observer.observe(paper);
		// Zooming and panning move the bar without rendering it again.
		const unsubscribe = view.subscribe(place);
		return () => {
			observer.disconnect();
			unsubscribe();
		};
	}, [bounds, visible, view]);

	if (!visible) return null;
	const style = selectionStyle(document, ids);
	const color = style?.color === 'mixed' ? undefined : style?.color;

	/** Opens the color choice below the bar, or above it near the bottom of the window. */
	function placeColorPanel(event: SyntheticEvent<HTMLDivElement>): void {
		const panel = event.currentTarget;
		const button = colorButtonRef.current;
		if (button === null || !panel.matches(':popover-open')) return;
		const anchor = button.getBoundingClientRect();
		const below = anchor.bottom + 8;
		const fits = below + panel.offsetHeight <= window.innerHeight;
		panel.style.left = `${Math.max(8, anchor.left + anchor.width / 2 - panel.offsetWidth / 2)}px`;
		panel.style.top = `${fits ? below : anchor.top - 8 - panel.offsetHeight}px`;
	}

	/**
	 * Shows or hides the panel. The panel is far from the bar in the tab order,
	 * so a keypress also moves the focus into it; a click leaves the focus alone.
	 */
	function toggleMore(event: MouseEvent<HTMLButtonElement>): void {
		if (panelOpen) {
			onPanelOpenChange(false);
			return;
		}
		if (event.detail === 0) {
			flushSync(() => onPanelOpenChange(true));
			window.document.getElementById(panelId)?.focus();
			return;
		}
		onPanelOpenChange(true);
	}

	return (
		<fieldset
			ref={barRef}
			aria-label={strings.selectionBar}
			onMouseDown={keepFocus}
			className="absolute flex gap-1 rounded-full bg-paper p-1 shadow-md ring-1 ring-edge"
		>
			<ActionButton
				label={strings.duplicate}
				icon={CopyPlus}
				onPress={actions.duplicate}
			/>
			<ActionButton
				label={strings.deleteSelection}
				icon={Delete}
				onPress={actions.deleteSelection}
			/>
			<button
				ref={colorButtonRef}
				type="button"
				aria-label={strings.color}
				title={strings.color}
				popoverTarget={colorPanelId}
				className={POPOVER_BUTTON}
			>
				<span
					aria-hidden="true"
					className="size-5 rounded-full ring-1 ring-edge"
					style={{
						background:
							color ??
							'conic-gradient(var(--color-pen-red), var(--color-pen-yellow), var(--color-pen-green), var(--color-pen-blue), var(--color-pen-violet), var(--color-pen-red))',
					}}
				/>
			</button>
			<ActionButton
				label={strings.mirrorHorizontal}
				icon={CaretsToAxisDashedVertical}
				onPress={() => actions.mirror('horizontal')}
			/>
			<button
				type="button"
				aria-label={strings.moreSelectionActions}
				title={strings.moreSelectionActions}
				aria-expanded={panelOpen}
				aria-controls={panelOpen ? panelId : undefined}
				onClick={toggleMore}
				className={POPOVER_BUTTON}
			>
				<Ellipsis aria-hidden="true" size={20} strokeWidth={1.75} />
			</button>

			<div
				id={colorPanelId}
				popover="auto"
				role="dialog"
				aria-label={strings.color}
				onToggle={placeColorPanel}
				className="fixed inset-auto m-0 rounded-2xl bg-paper p-4 text-ink shadow-md ring-1 ring-edge"
			>
				<PresetGroup
					legend={
						style?.color === 'mixed'
							? strings.mixedLegend(strings.color)
							: strings.color
					}
					name="bar-color"
					columns={4}
					value={color}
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
			</div>
		</fieldset>
	);
}
