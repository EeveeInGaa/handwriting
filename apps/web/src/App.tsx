import type {
	EditorStore,
	EraserController,
	PenController,
	SelectionController,
	ViewStore,
} from '@handwriting/core';
import { useEffect, useId, useRef, useSyncExternalStore } from 'react';
import type { ClearedHint } from './cleared-hint';
import { CanvasActions } from './components/CanvasActions';
import { DrawingSurface } from './components/DrawingSurface';
import { SelectionBar } from './components/SelectionBar';
import { Tools } from './components/Tools';
import type { EditorActions } from './editor-actions';
import type { FingerTapDetector } from './input/finger-taps';
import { attachFingerTaps } from './input/finger-taps';
import { attachShortcuts } from './input/shortcuts';
import type { PaperPalette } from './paper-presets';
import type { Palette } from './pen-presets';
import type { PreferencesStore } from './preferences-store';
import { strings } from './strings';
import type { ViewActions } from './view-actions';

type AppProps = {
	readonly store: EditorStore;
	readonly pen: PenController;
	readonly eraser: EraserController;
	readonly selection: SelectionController;
	readonly actions: EditorActions;
	/** The part of the canvas the paper shows. */
	readonly view: ViewStore;
	readonly viewActions: ViewActions;
	readonly hint: ClearedHint;
	/** Two-finger taps anywhere undo, three-finger taps redo. */
	readonly taps: FingerTapDetector;
	readonly preferences: PreferencesStore;
	readonly palette: Palette;
	readonly paperPalette: PaperPalette;
	/** Whether the platform uses ⌘ for shortcuts. */
	readonly apple: boolean;
};

/**
 * The app shell: one square sheet of paper, centered and scaled to fit the
 * window, between two side columns of equal width. The tools and their
 * settings sit on the side of the free hand, canvas actions on the other side. For a
 * left hand the row is mirrored with CSS only: moving an open panel in the DOM
 * would close it, and the focus order stays tools, paper, actions either way.
 */
export function App({
	store,
	pen,
	eraser,
	selection,
	actions,
	view,
	viewActions,
	hint,
	taps,
	preferences,
	palette,
	paperPalette,
	apple,
}: AppProps) {
	const mainRef = useRef<HTMLElement>(null);
	const selectionPanelId = useId();
	const hand = useSyncExternalStore(
		preferences.subscribe,
		() => preferences.getSnapshot().hand,
	);
	useEffect(
		() =>
			attachShortcuts(
				window,
				(action) => {
					if (action === 'pen' || action === 'eraser' || action === 'select') {
						preferences.setTool(action);
						return;
					}
					if (action === 'zoomIn' || action === 'zoomOut' || action === 'fit') {
						viewActions[action]();
						return;
					}
					// A selection belongs to the selection tool, so selecting
					// everything picks it. A selection only exists with that tool,
					// so when nothing changed, it is already active.
					// Pasted copies are selected, so pasting picks it too.
					if (action === 'selectAll' || action === 'paste') {
						if (actions[action]()) preferences.setTool('select');
						return;
					}
					actions[action]();
				},
				apple,
			),
		[actions, viewActions, preferences, apple],
	);
	useEffect(() => {
		const root = mainRef.current;
		if (root === null) return;
		return attachFingerTaps({
			root,
			target: window,
			taps,
			onTap: (tap) => actions[tap](),
		});
	}, [taps, actions]);

	return (
		// No browser zoom or scrolling anywhere: fingers tap to undo, even beside the paper.
		<main
			ref={mainRef}
			className={`flex h-dvh w-dvw touch-none bg-surface ${hand === 'left' ? 'flex-row-reverse' : ''}`}
		>
			<h1 className="sr-only">{strings.appName}</h1>
			<div className="grid w-16 shrink-0 place-items-center">
				<Tools
					preferences={preferences}
					palette={palette}
					store={store}
					selection={selection}
					actions={actions}
					apple={apple}
					selectionPanelId={selectionPanelId}
				/>
			</div>
			<div className="canvas-frame min-w-0 flex-1 py-4">
				{/* The bar lies over the paper but outside it, so its contacts never reach the surface. */}
				<div className="canvas-square relative">
					<DrawingSurface
						store={store}
						pen={pen}
						eraser={eraser}
						selection={selection}
						view={view}
						taps={taps}
						preferences={preferences}
						paperPalette={paperPalette}
					/>
					<SelectionBar
						store={store}
						selection={selection}
						view={view}
						preferences={preferences}
						actions={actions}
						palette={palette}
						panelId={selectionPanelId}
					/>
				</div>
			</div>
			<div className="grid w-16 shrink-0 place-items-center">
				<CanvasActions
					store={store}
					selection={selection}
					actions={actions}
					view={view}
					viewActions={viewActions}
					hint={hint}
					paperPalette={paperPalette}
					hand={hand}
					apple={apple}
				/>
			</div>
		</main>
	);
}
