import type {
	EditorStore,
	EraserController,
	PenController,
} from '@handwriting/core';
import { useEffect, useRef } from 'react';
import type { LayerView } from '../canvas/layer-view';
import { layerView } from '../canvas/layer-view';
import { createLiveLayer } from '../canvas/live-layer';
import type { ScratchLayer, StaticLayerColors } from '../canvas/static-layer';
import { drawStaticLayer } from '../canvas/static-layer';
import { hoverTip } from '../hover-tip';
import type { FingerTapDetector } from '../input/finger-taps';
import { eraserTool, penTool } from '../input/ink-tools';
import type { PointerHover } from '../input/pointer-adapter';
import { attachPointerAdapter } from '../input/pointer-adapter';
import type { PreferencesStore } from '../preferences-store';
import { strings } from '../strings';

type DrawingSurfaceProps = {
	readonly store: EditorStore;
	readonly pen: PenController;
	readonly eraser: EraserController;
	/** Counts the fingers down, so a finger that starts a tap does not ink. */
	readonly taps: FingerTapDetector;
	/** Active tool, pen style, eraser settings and pen-only mode for new gestures. */
	readonly preferences: PreferencesStore;
};

function readToken(name: string): string {
	return getComputedStyle(document.documentElement)
		.getPropertyValue(name)
		.trim();
}

function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
	const context = canvas.getContext('2d');
	if (context === null) throw new Error('Canvas 2D is not available.');
	return context;
}

type SurfaceElements = {
	readonly surface: HTMLDivElement;
	readonly staticCanvas: HTMLCanvasElement;
	readonly live: HTMLDivElement;
	readonly inkCanvas: HTMLCanvasElement;
	readonly tailCanvas: HTMLCanvasElement;
};

/**
 * Connects the canvases to the store and the pen. Everything here runs outside
 * React rendering: pointer events, frames and store changes draw directly, so
 * drawing never re-renders a component. Returns a function that disconnects.
 */
function mountSurface(
	elements: SurfaceElements,
	store: EditorStore,
	pen: PenController,
	eraser: EraserController,
	taps: FingerTapDetector,
	preferences: PreferencesStore,
): () => void {
	const { surface, staticCanvas, live, inkCanvas, tailCanvas } = elements;
	const colors: StaticLayerColors = { paper: readToken('--color-paper') };
	const outlineColor = readToken('--color-ink');
	const tools = {
		pen: penTool(pen, () => preferences.getSnapshot().pen),
		eraser: eraserTool(eraser, () => preferences.getSnapshot().eraser),
	};
	const staticContext = context2d(staticCanvas);
	// Never shown: translucent strokes are drawn here before they are blended in.
	const scratchCanvas = surface.ownerDocument.createElement('canvas');
	const scratch: ScratchLayer = {
		context: context2d(scratchCanvas),
		image: scratchCanvas,
	};
	const liveLayer = createLiveLayer(
		context2d(inkCanvas),
		context2d(tailCanvas),
	);
	let view: LayerView = layerView(0, 1);
	let hover: PointerHover | undefined;
	let drawnDocument = store.getSnapshot().document;

	function drawStatic(): void {
		drawnDocument = store.getSnapshot().document;
		drawStaticLayer(staticContext, scratch, view, drawnDocument, colors);
	}

	/** The tip of a hovering pen or mouse, while no gesture is in progress. */
	function currentTip() {
		if (hover === undefined) return undefined;
		const { tool, pen: style, eraser: settings } = preferences.getSnapshot();
		return hoverTip(tool, style, settings, hover.point, hover.unitsPerPixel);
	}

	function drawLive(): void {
		const stroke = pen.getLive();
		const outline = tools.eraser.outline();
		const tip =
			stroke === undefined && outline === undefined ? currentTip() : undefined;
		if (stroke !== undefined) live.style.opacity = String(stroke.style.opacity);
		else if (outline !== undefined || tip !== undefined) {
			live.style.opacity = '1';
		}
		liveLayer.draw(stroke);
		liveLayer.drawEraser(outline, outlineColor);
		liveLayer.drawHover(tip, outlineColor);
	}

	let frame = 0;
	function scheduleFrame(): void {
		if (frame !== 0) return;
		frame = requestAnimationFrame(() => {
			frame = 0;
			// Erases along the points of this frame. A change to the document
			// redraws the static layer through the store subscription.
			tools.eraser.flush();
			drawLive();
		});
	}

	function resize(): void {
		view = layerView(
			surface.getBoundingClientRect().width,
			window.devicePixelRatio,
		);
		for (const canvas of [staticCanvas, scratchCanvas, inkCanvas, tailCanvas]) {
			canvas.width = view.size;
			canvas.height = view.size;
		}
		liveLayer.setView(view);
		drawStatic();
		drawLive();
	}

	// Moving the window to a screen with another pixel density changes the
	// ratio without changing the size, so the size observer would miss it.
	let ratioQuery: MediaQueryList | undefined;
	function watchPixelRatio(): void {
		ratioQuery?.removeEventListener('change', onRatioChange);
		ratioQuery = window.matchMedia(
			`(resolution: ${window.devicePixelRatio}dppx)`,
		);
		ratioQuery.addEventListener('change', onRatioChange);
	}
	function onRatioChange(): void {
		resize();
		watchPixelRatio();
	}

	// A commit redraws the static layer and clears the live layer in the same
	// task, so no frame shows the stroke twice or not at all.
	const unsubscribe = store.subscribe(() => {
		if (store.getSnapshot().document !== drawnDocument) drawStatic();
		drawLive();
	});
	// Picking another tool or setting while hovering (P, E) updates the tip.
	const unsubscribePreferences = preferences.subscribe(scheduleFrame);
	// The observer also reports the first size, which draws the first frame.
	const observer = new ResizeObserver(resize);
	observer.observe(surface);
	watchPixelRatio();
	const detach = attachPointerAdapter({
		element: surface,
		tool: () => tools[preferences.getSnapshot().tool],
		onChange: scheduleFrame,
		taps,
		penOnly: () => preferences.getSnapshot().penOnly === 'on',
		onPenStroke: preferences.recordPenStroke,
		// The contact that dismisses an open panel (light dismiss) must not draw.
		blocked: () =>
			surface.ownerDocument.querySelector(':popover-open') !== null,
		onHover: (next) => {
			if (next === undefined && hover === undefined) return;
			hover = next;
			scheduleFrame();
		},
	});

	return () => {
		detach();
		pen.cancel();
		eraser.cancel();
		unsubscribe();
		unsubscribePreferences();
		observer.disconnect();
		ratioQuery?.removeEventListener('change', onRatioChange);
		cancelAnimationFrame(frame);
	};
}

/**
 * The square sheet of paper that can be drawn on. Three stacked canvases: the
 * static layer (paper and committed strokes) and the two canvases of the live
 * layer. The system cursor is hidden over it: the live layer draws the tip of
 * the active tool in its place.
 */
export function DrawingSurface({
	store,
	pen,
	eraser,
	taps,
	preferences,
}: DrawingSurfaceProps) {
	const surfaceRef = useRef<HTMLDivElement>(null);
	const staticRef = useRef<HTMLCanvasElement>(null);
	const liveRef = useRef<HTMLDivElement>(null);
	const inkRef = useRef<HTMLCanvasElement>(null);
	const tailRef = useRef<HTMLCanvasElement>(null);

	useEffect(() => {
		const surface = surfaceRef.current;
		const staticCanvas = staticRef.current;
		const live = liveRef.current;
		const inkCanvas = inkRef.current;
		const tailCanvas = tailRef.current;
		if (!surface || !staticCanvas || !live || !inkCanvas || !tailCanvas) {
			return;
		}
		return mountSurface(
			{ surface, staticCanvas, live, inkCanvas, tailCanvas },
			store,
			pen,
			eraser,
			taps,
			preferences,
		);
	}, [store, pen, eraser, taps, preferences]);

	return (
		<div
			ref={surfaceRef}
			role="img"
			aria-label={strings.canvasLabel}
			className="canvas-square ink-surface relative cursor-none bg-paper shadow-md ring-1 ring-edge"
		>
			<canvas
				ref={staticRef}
				className="pointer-events-none absolute inset-0 size-full"
			/>
			<div ref={liveRef} className="pointer-events-none absolute inset-0">
				<canvas ref={inkRef} className="absolute inset-0 size-full" />
				<canvas ref={tailRef} className="absolute inset-0 size-full" />
			</div>
		</div>
	);
}
