import type {
	EditorStore,
	EraserController,
	PenController,
	SelectionController,
	ViewStore,
} from '@handwriting/core';
import {
	useCallback,
	useEffect,
	useId,
	useRef,
	useState,
	useSyncExternalStore,
} from 'react';
import type { Announcer } from './announcer';
import type { ClearedHint } from './cleared-hint';
import { CanvasActions } from './components/CanvasActions';
import { CanvasDescription } from './components/CanvasDescription';
import { DrawingSurface } from './components/DrawingSurface';
import { InfoButton } from './components/InfoButton';
import { InfoPanel } from './components/InfoPanel';
import { LiveRegion } from './components/LiveRegion';
import { PageFullNotice } from './components/PageFullNotice';
import { SelectionBar } from './components/SelectionBar';
import { ShortcutsPanel } from './components/ShortcutsPanel';
import { Tools } from './components/Tools';
import type { DocumentSize } from './document-size';
import type { EditorActions } from './editor-actions';
import type { FingerTapDetector } from './input/finger-taps';
import { attachFingerTaps } from './input/finger-taps';
import { attachShortcuts } from './input/shortcuts';
import type { PageFullNotice as PageFullNoticeStore } from './page-full-notice';
import type { PaperPalette } from './paper-presets';
import type { Palette } from './pen-presets';
import type { PerfMeter } from './perf-meter';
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
	/** Shows that pasting or duplicating did not fit on the page. */
	readonly pageFull: PageFullNoticeStore;
	/** Turns changes of the page into the text of the live region. */
	readonly announcer: Announcer;
	/** Two-finger taps anywhere undo, three-finger taps redo. */
	readonly taps: FingerTapDetector;
	readonly preferences: PreferencesStore;
	readonly palette: Palette;
	readonly paperPalette: PaperPalette;
	/** What the info panel measures. Both measure only while the panel is open. */
	readonly meter: PerfMeter;
	readonly documentSize: DocumentSize;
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
	pageFull,
	announcer,
	taps,
	preferences,
	palette,
	paperPalette,
	meter,
	documentSize,
	apple,
}: AppProps) {
	const mainRef = useRef<HTMLElement>(null);
	const toolPanelId = useId();
	const infoPanelId = useId();
	const shortcutsPanelId = useId();
	const descriptionId = useId();
	// Closed at every start, and not saved: the panel is a view of the tools,
	// not a setting. One flag serves all tools: the panel follows the active one.
	const [toolPanelOpen, setToolPanelOpen] = useState(false);
	// Off at every start: nobody has to look at numbers to draw.
	const [infoOpen, setInfoOpen] = useState(false);
	const toggleInfo = useCallback(() => setInfoOpen((open) => !open), []);
	// Measuring starts and stops with the panel, so a closed panel costs nothing.
	useEffect(() => {
		meter.setEnabled(infoOpen);
		documentSize.setEnabled(infoOpen);
	}, [meter, documentSize, infoOpen]);
	const hand = useSyncExternalStore(
		preferences.subscribe,
		() => preferences.getSnapshot().hand,
	);
	useEffect(
		() =>
			attachShortcuts(
				window,
				(action) => {
					if (action === 'info') {
						toggleInfo();
						return;
					}
					if (action === 'shortcuts') {
						document.getElementById(shortcutsPanelId)?.togglePopover();
						return;
					}
					if (action === 'pen' || action === 'eraser' || action === 'select') {
						// The options change under the focus: it stays in the panel.
						const panel = document.getElementById(toolPanelId);
						const inside = panel?.contains(document.activeElement) === true;
						preferences.setTool(action);
						if (inside) panel?.focus();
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
				() => preferences.getSnapshot().singleKeys,
			),
		[
			actions,
			viewActions,
			preferences,
			toggleInfo,
			apple,
			shortcutsPanelId,
			toolPanelId,
		],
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
			{/* The toolbar grows towards the paper when its panel opens, so it sticks to the outer edge. */}
			<div className="relative w-16 shrink-0">
				<Tools
					preferences={preferences}
					palette={palette}
					store={store}
					selection={selection}
					actions={actions}
					apple={apple}
					panelId={toolPanelId}
					panelOpen={toolPanelOpen}
					onPanelOpenChange={setToolPanelOpen}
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
						meter={meter}
						descriptionId={descriptionId}
					/>
					<CanvasDescription
						id={descriptionId}
						announcer={announcer}
						preferences={preferences}
					/>
					<SelectionBar
						store={store}
						selection={selection}
						view={view}
						preferences={preferences}
						actions={actions}
						palette={palette}
						panelId={toolPanelId}
						panelOpen={toolPanelOpen}
						onPanelOpenChange={setToolPanelOpen}
					/>
					{infoOpen && (
						<InfoPanel
							id={infoPanelId}
							store={store}
							meter={meter}
							size={documentSize}
							hand={hand}
						/>
					)}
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
			<PageFullNotice notice={pageFull} hand={hand} />
			<LiveRegion announcer={announcer} />
			<ShortcutsPanel
				preferences={preferences}
				apple={apple}
				hand={hand}
				panelId={shortcutsPanelId}
			/>
			<InfoButton
				open={infoOpen}
				onToggle={toggleInfo}
				panelId={infoPanelId}
				hand={hand}
			/>
		</main>
	);
}
