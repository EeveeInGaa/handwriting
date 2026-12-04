import type {
	Bounds,
	EditorStore,
	EraserController,
	InkDocument,
	PenController,
	Point,
	SelectionController,
} from '@handwriting/core';
import { CANVAS_SIZE, selectionBounds } from '@handwriting/core';
import { useEffect, useRef } from 'react';
import type { LayerView } from '../canvas/layer-view';
import { layerView } from '../canvas/layer-view';
import type { SelectionOverlay } from '../canvas/live-layer';
import { createLiveLayer } from '../canvas/live-layer';
import type { ScratchLayer, StaticLayerColors } from '../canvas/static-layer';
import { drawStaticLayer } from '../canvas/static-layer';
import { hoverTip } from '../hover-tip';
import type { FingerTapDetector } from '../input/finger-taps';
import { eraserTool, penTool, selectionTool } from '../input/ink-tools';
import type { PointerHover } from '../input/pointer-adapter';
import { attachPointerAdapter } from '../input/pointer-adapter';
import type { PreferencesStore } from '../preferences-store';
import { strings } from '../strings';

type DrawingSurfaceProps = {
	readonly store: EditorStore;
	readonly pen: PenController;
	readonly eraser: EraserController;
	readonly selection: SelectionController;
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

/** Space between the selected ink and the frame around it, in screen points. */
const SELECTION_FRAME_GAP = 6;

function grow(bounds: Bounds, amount: number): Bounds {
	return {
		minX: bounds.minX - amount,
		minY: bounds.minY - amount,
		maxX: bounds.maxX + amount,
		maxY: bounds.maxY + amount,
	};
}

function boxBetween(from: Point, to: Point): Bounds {
	return {
		minX: Math.min(from.x, to.x),
		minY: Math.min(from.y, to.y),
		maxX: Math.max(from.x, to.x),
		maxY: Math.max(from.y, to.y),
	};
}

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
	selection: SelectionController,
	taps: FingerTapDetector,
	preferences: PreferencesStore,
): () => void {
	const { surface, staticCanvas, live, inkCanvas, tailCanvas } = elements;
	const colors: StaticLayerColors = { paper: readToken('--color-paper') };
	const outlineColor = readToken('--color-ink');
	const selectionColor = readToken('--color-selection');
	const tools = {
		pen: penTool(pen, () => preferences.getSnapshot().pen),
		eraser: eraserTool(eraser, () => preferences.getSnapshot().eraser),
		select: selectionTool(selection, () => preferences.getSnapshot().selection),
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
	/** Document units per CSS pixel, for sizes given in screen points. */
	let unitsPerPixel = 1;
	let pixelRatio = 1;
	/**
	 * Whether the live layer holds the selection for a move. It is drawn once
	 * when the move starts; every frame after that only shifts the layer.
	 */
	let moveDrawn = false;
	let hover: PointerHover | undefined;
	let drawnDocument = store.getSnapshot().document;
	/** Whether the static layer leaves out the selection, because it is being moved. */
	let drawnWithoutSelection = false;

	function moving(): boolean {
		return selection.getLive()?.kind === 'move';
	}

	/** While the selection moves, the live layer shows it, so the static layer leaves it out. */
	function staticDocument(document: InkDocument): InkDocument {
		if (!drawnWithoutSelection) return document;
		const { ids } = selection.getSnapshot();
		return {
			...document,
			elements: document.elements.filter((element) => !ids.has(element.id)),
		};
	}

	function drawStatic(): void {
		drawnDocument = store.getSnapshot().document;
		drawnWithoutSelection = moving();
		drawStaticLayer(
			staticContext,
			scratch,
			view,
			staticDocument(drawnDocument),
			colors,
		);
	}

	/**
	 * The dashed outline of a selection gesture, or the frame around the
	 * selection where it is. During a move, the layer that holds it is shifted.
	 */
	function selectionOverlay(): SelectionOverlay | undefined {
		if (preferences.getSnapshot().tool !== 'select') return undefined;
		const live = selection.getLive();
		if (live?.kind === 'lasso') return { kind: 'path', points: live.points };
		if (live?.kind === 'rectangle') {
			return { kind: 'box', bounds: boxBetween(live.from, live.to) };
		}
		const bounds = selectionBounds(
			store.getSnapshot().document,
			selection.getSnapshot().ids,
		);
		if (bounds === undefined) return undefined;
		return {
			kind: 'box',
			bounds: grow(bounds, SELECTION_FRAME_GAP * unitsPerPixel),
		};
	}

	/** The selection tool shows the system cursor; over the selection, one that says it can move. */
	function updateCursor(): void {
		let cursor = '';
		if (moving()) {
			cursor = 'move';
		} else if (preferences.getSnapshot().tool === 'select') {
			const bounds = selectionBounds(
				store.getSnapshot().document,
				selection.getSnapshot().ids,
			);
			const point = hover?.point;
			const over =
				bounds !== undefined &&
				point !== undefined &&
				point.x >= bounds.minX &&
				point.x <= bounds.maxX &&
				point.y >= bounds.minY &&
				point.y <= bounds.maxY;
			cursor = over ? 'move' : 'default';
		}
		surface.style.cursor = cursor;
	}

	/** The tip of a hovering pen or mouse, while no gesture is in progress. */
	function currentTip() {
		if (hover === undefined || selection.isActive()) return undefined;
		const { tool, pen: style, eraser: settings } = preferences.getSnapshot();
		return hoverTip(tool, style, settings, hover.point, hover.unitsPerPixel);
	}

	/**
	 * A frame of a move. The first one draws the selection and its frame on
	 * the live layer, where they are; every frame shifts the layer with a CSS
	 * transform, which the compositor applies without redrawing anything, so
	 * the cost of a frame does not grow with the selection. The shift is
	 * rounded to device pixels, so the ink stays sharp while it moves.
	 */
	function drawMove(offset: Point): void {
		if (!moveDrawn) {
			const { ids } = selection.getSnapshot();
			const strokes = store
				.getSnapshot()
				.document.elements.filter((element) => ids.has(element.id));
			live.style.opacity = '1';
			liveLayer.draw(undefined);
			liveLayer.drawMoving(strokes, scratch);
			liveLayer.drawSelection(selectionOverlay(), selectionColor);
			moveDrawn = true;
		}
		const toCss = (units: number) =>
			Math.round(units * view.pixelsPerUnit) / pixelRatio;
		live.style.transform = `translate(${toCss(offset.x)}px, ${toCss(offset.y)}px)`;
	}

	function drawLive(): void {
		const gesture = selection.getLive();
		if (gesture?.kind === 'move') {
			drawMove(gesture.offset);
			return;
		}
		if (moveDrawn) {
			moveDrawn = false;
			live.style.transform = '';
		}
		const stroke = pen.getLive();
		const outline = tools.eraser.outline();
		const tip =
			stroke === undefined && outline === undefined ? currentTip() : undefined;
		if (stroke !== undefined) live.style.opacity = String(stroke.style.opacity);
		else if (outline !== undefined || tip !== undefined) {
			live.style.opacity = '1';
		}
		const overlay = selectionOverlay();
		if (overlay !== undefined) live.style.opacity = '1';
		liveLayer.draw(stroke);
		liveLayer.drawEraser(outline, outlineColor);
		liveLayer.drawHover(tip, outlineColor);
		liveLayer.drawSelection(overlay, selectionColor);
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
		const width = surface.getBoundingClientRect().width;
		pixelRatio = window.devicePixelRatio;
		view = layerView(width, pixelRatio);
		unitsPerPixel = width > 0 ? CANVAS_SIZE / width : 1;
		// New buffers are empty; a move in progress draws its selection again.
		moveDrawn = false;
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
	// Picking another tool or setting while hovering (P, E, S) updates the tip.
	const unsubscribePreferences = preferences.subscribe(() => {
		updateCursor();
		scheduleFrame();
	});
	// A move that starts or ends swaps the selection between the static and the
	// live layer. Both are redrawn in the same task, so it never shows twice or
	// not at all. Every other change waits for the next frame.
	const unsubscribeSelection = selection.subscribe(() => {
		updateCursor();
		if (moving() !== drawnWithoutSelection) {
			drawStatic();
			drawLive();
		} else {
			scheduleFrame();
		}
	});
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
			updateCursor();
			scheduleFrame();
		},
	});

	return () => {
		detach();
		pen.cancel();
		eraser.cancel();
		selection.cancel();
		unsubscribe();
		unsubscribePreferences();
		unsubscribeSelection();
		observer.disconnect();
		ratioQuery?.removeEventListener('change', onRatioChange);
		cancelAnimationFrame(frame);
	};
}

/**
 * The square sheet of paper that can be drawn on. Three stacked canvases: the
 * static layer (paper and committed strokes) and the two canvases of the live
 * layer. The system cursor is hidden over it: the live layer draws the tip of
 * the active tool in its place. It clips its content, so the live layer,
 * shifted while a selection moves, never shows beyond the paper.
 */
export function DrawingSurface({
	store,
	pen,
	eraser,
	selection,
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
			selection,
			taps,
			preferences,
		);
	}, [store, pen, eraser, selection, taps, preferences]);

	return (
		<div
			ref={surfaceRef}
			role="img"
			aria-label={strings.canvasLabel}
			className="canvas-square ink-surface relative cursor-none overflow-hidden bg-paper shadow-md ring-1 ring-edge"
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
