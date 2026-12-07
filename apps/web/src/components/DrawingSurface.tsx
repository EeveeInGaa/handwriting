import type {
	Bounds,
	EditorStore,
	EraserController,
	FrameLayout,
	InkDocument,
	PenController,
	Point,
	SelectionController,
	SelectionHandle,
	Stroke,
	ViewStore,
} from '@handwriting/core';
import {
	CANVAS_SIZE,
	handleAt,
	lineEndAt,
	selectionBounds,
	selectionFrame,
	straightLineOf,
} from '@handwriting/core';
import { useEffect, useRef } from 'react';
import type { LayerView } from '../canvas/layer-view';
import { layerView } from '../canvas/layer-view';
import type { SelectionOverlay } from '../canvas/live-layer';
import { createLiveLayer } from '../canvas/live-layer';
import type { PaperStyle } from '../canvas/paper';
import type { ScratchLayer } from '../canvas/static-layer';
import {
	appendedStrokes,
	drawStaticLayer,
	drawStrokes,
} from '../canvas/static-layer';
import { hoverTip } from '../hover-tip';
import type { FingerTapDetector } from '../input/finger-taps';
import { eraserTool, penTool, selectionTool } from '../input/ink-tools';
import type { PointerHover } from '../input/pointer-adapter';
import { attachPointerAdapter } from '../input/pointer-adapter';
import type { PaperPalette } from '../paper-presets';
import { paperColor } from '../paper-presets';
import type { PerfMeter } from '../perf-meter';
import type { PreferencesStore } from '../preferences-store';
import { paperScreen, rotateSide } from '../selection-bar';
import {
	FRAME_GAP_POINTS,
	frameLayout,
	HANDLE_HIT_POINTS,
	HANDLE_RADIUS_POINTS,
	SNAP_MARK_POINTS,
} from '../selection-presets';
import { strings } from '../strings';

type DrawingSurfaceProps = {
	readonly store: EditorStore;
	readonly pen: PenController;
	readonly eraser: EraserController;
	readonly selection: SelectionController;
	/** The part of the canvas the paper shows. Fingers, the wheel and the keyboard change it. */
	readonly view: ViewStore;
	/** Counts the fingers down, so a finger that starts a tap does not ink. */
	readonly taps: FingerTapDetector;
	/** Active tool, pen style, eraser settings and pen-only mode for new gestures. */
	readonly preferences: PreferencesStore;
	/** The paper colors; the first one shows on a page without its own. */
	readonly paperPalette: PaperPalette;
	/** Measures input latency and frame rate for the info panel; costs nothing while off. */
	readonly meter: PerfMeter;
	/** Id of the text that describes the canvas for assistive technology. */
	readonly descriptionId: string;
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

/** The cursor over each handle: diagonal arrows on the corners, a hand on the rotation handle. */
const HANDLE_CURSORS: Record<SelectionHandle, string> = {
	nw: 'nwse-resize',
	se: 'nwse-resize',
	ne: 'nesw-resize',
	sw: 'nesw-resize',
	rotate: 'grab',
};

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
	viewStore: ViewStore,
	taps: FingerTapDetector,
	preferences: PreferencesStore,
	paperPalette: PaperPalette,
	meter: PerfMeter,
): () => void {
	const { surface, staticCanvas, live, inkCanvas, tailCanvas } = elements;
	const patternColor = readToken('--color-paper-pattern');
	const outlineColor = readToken('--color-ink');
	const selectionColor = readToken('--color-selection');
	const tools = {
		pen: penTool(pen, () => preferences.getSnapshot().pen),
		eraser: eraserTool(eraser, () => preferences.getSnapshot().eraser),
		select: selectionTool(
			selection,
			() => preferences.getSnapshot().selection,
			(scale) => layoutFor(scale).rotateSide,
		),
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
	/** Side length of the paper in CSS pixels. */
	let paperWidth = 0;
	/** Document units per CSS pixel at the zoom of the view, for sizes given in screen points. */
	let unitsPerPixel = 1;
	let pixelRatio = 1;
	/** Whether the view changed since the layers were last drawn for it. */
	let viewChanged = false;
	/**
	 * Whether the live layer holds the selection for a move. It is drawn once
	 * when the move starts; every frame after that only shifts the layer.
	 */
	let moveDrawn = false;
	let hover: PointerHover | undefined;
	let drawnDocument = store.getSnapshot().document;
	/** Whether the static layer leaves out the selection, because it is being moved. */
	let drawnWithoutSelection = false;

	/** Whether the selection is being moved, rotated or scaled, so the live layer shows it. */
	function moving(): boolean {
		const kind = selection.getLive()?.kind;
		return kind === 'move' || kind === 'transform' || kind === 'line-end';
	}

	/** The single selected straight line, whose ends replace the frame. */
	function currentLine() {
		return straightLineOf(
			store.getSnapshot().document,
			selection.getSnapshot().ids,
		);
	}

	function currentBounds(): Bounds | undefined {
		return selectionBounds(
			store.getSnapshot().document,
			selection.getSnapshot().ids,
		);
	}

	/**
	 * The frame layout at a zoom, with the rotation handle on the side the
	 * action bar leaves free. The view never changes during a gesture, so the
	 * current view belongs to the zoom of the gesture.
	 */
	function layoutFor(scale: number): FrameLayout {
		const bounds = currentBounds();
		return frameLayout(
			scale,
			bounds === undefined
				? 'bottom'
				: rotateSide(bounds, paperScreen(paperWidth, viewStore.getSnapshot())),
		);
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

	/** The paper of the page; its pattern lines are one CSS pixel wide. */
	function paperStyle(document: InkDocument): PaperStyle {
		return {
			pattern: document.paper.pattern,
			color: paperColor(document.paper, paperPalette),
			patternColor,
			lineWidth: Math.max(1, Math.round(pixelRatio)),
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
			paperStyle(drawnDocument),
		);
	}

	/**
	 * Brings the static layer up to date with a changed document. A new stroke
	 * on top, by far the most common change, is drawn over what is there.
	 */
	function updateStatic(): void {
		const next = store.getSnapshot().document;
		const added =
			drawnWithoutSelection || moving()
				? undefined
				: appendedStrokes(drawnDocument, next);
		if (added === undefined) {
			drawStatic();
			return;
		}
		drawnDocument = next;
		drawStrokes(staticContext, scratch, view, added);
	}

	/**
	 * The dashed outline of a selection gesture, or the frame around the
	 * selection where it is, with its handles while no gesture runs. While the
	 * selection moves, rotates or scales, the layer that holds the frame is
	 * transformed and the handles are left out.
	 */
	function selectionOverlay(): SelectionOverlay | undefined {
		if (preferences.getSnapshot().tool !== 'select') return undefined;
		const live = selection.getLive();
		if (live?.kind === 'lasso') return { kind: 'path', points: live.points };
		if (live?.kind === 'rectangle') {
			return { kind: 'box', bounds: boxBetween(live.from, live.to) };
		}
		const radius = HANDLE_RADIUS_POINTS * unitsPerPixel;
		if (live?.kind === 'line-end') {
			const [first, last] = live.stroke.samples;
			return first === undefined || last === undefined
				? undefined
				: { kind: 'ends', points: [first, last], radius };
		}
		// A straight line shows its ends; while it moves they move with the layer.
		const line = currentLine();
		if (line !== undefined) {
			return { kind: 'ends', points: [line.start, line.end], radius };
		}
		const bounds = currentBounds();
		if (bounds === undefined) return undefined;
		const frame = grow(bounds, FRAME_GAP_POINTS * unitsPerPixel);
		if (live !== undefined) return { kind: 'box', bounds: frame };
		const { handles, stemBase } = selectionFrame(
			bounds,
			layoutFor(unitsPerPixel),
		);
		return {
			kind: 'box',
			bounds: frame,
			handles: {
				points: Object.values(handles),
				stem: [stemBase, handles.rotate],
				radius,
			},
		};
	}

	/**
	 * The selection tool shows the system cursor: over a handle one that
	 * says how it transforms, over the selection one that says it can move.
	 */
	function updateCursor(): void {
		let cursor = '';
		const live = selection.getLive();
		if (live?.kind === 'move') {
			cursor = 'move';
		} else if (live?.kind === 'line-end') {
			cursor = 'grabbing';
		} else if (live?.kind === 'transform') {
			cursor =
				live.handle === 'rotate' ? 'grabbing' : HANDLE_CURSORS[live.handle];
		} else if (preferences.getSnapshot().tool === 'select') {
			const bounds = currentBounds();
			const point = hover?.point;
			cursor = 'default';
			const line = currentLine();
			const scale = hover?.unitsPerPixel ?? unitsPerPixel;
			if (
				line !== undefined &&
				point !== undefined &&
				lineEndAt(line, point, HANDLE_HIT_POINTS * scale) !== undefined
			) {
				cursor = 'grab';
			} else if (
				line === undefined &&
				bounds !== undefined &&
				point !== undefined
			) {
				const handle = handleAt(
					bounds,
					layoutFor(scale),
					point,
					HANDLE_HIT_POINTS * scale,
				);
				if (handle !== undefined) cursor = HANDLE_CURSORS[handle];
			}
			if (
				cursor === 'default' &&
				bounds !== undefined &&
				point !== undefined &&
				point.x >= bounds.minX &&
				point.x <= bounds.maxX &&
				point.y >= bounds.minY &&
				point.y <= bounds.maxY
			) {
				cursor = 'move';
			}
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
	 * A frame of a move, a rotation or a scaling. The first one draws the
	 * selection and its frame on the live layer, where they are; every frame
	 * transforms the layer with CSS, which the compositor applies without
	 * redrawing anything, so the cost of a frame does not grow with the
	 * selection. A shift is rounded to device pixels, so the ink stays sharp
	 * while it moves. A rotation or scaling uses the matrix the document gets
	 * on release. The live layer's corner shows the origin of the view, not
	 * the corner of the canvas, so the translation is corrected for it and
	 * converted from units to CSS pixels.
	 */
	function drawMove(transform: string): void {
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
		live.style.transform = transform;
	}

	function shift(offset: Point): string {
		const toCss = (units: number) =>
			Math.round(units * view.pixelsPerUnit) / pixelRatio;
		return `translate(${toCss(offset.x)}px, ${toCss(offset.y)}px)`;
	}

	/**
	 * A frame of dragging an end of a straight line: the line is redrawn where
	 * it will be committed, with its ends and the ring where the end snapped.
	 * One line is cheap to draw, so unlike a move it is drawn every frame.
	 */
	function drawLineEnd(stroke: Stroke, snap: Point | undefined): void {
		if (moveDrawn) {
			moveDrawn = false;
			live.style.transform = '';
		}
		live.style.opacity = '1';
		liveLayer.drawMoving([stroke], scratch);
		liveLayer.drawSelection(
			selectionOverlay(),
			selectionColor,
			paperColor(drawnDocument.paper, paperPalette),
		);
		liveLayer.drawSnap(snap, SNAP_MARK_POINTS * unitsPerPixel, selectionColor);
	}

	function drawLive(): void {
		const gesture = selection.getLive();
		if (gesture?.kind === 'line-end') {
			drawLineEnd(gesture.stroke, gesture.snap);
			return;
		}
		if (gesture?.kind === 'move') {
			drawMove(shift(gesture.offset));
			return;
		}
		if (gesture?.kind === 'transform') {
			const { a, b, c, d, e, f } = gesture.transform.matrix;
			const css = 1 / unitsPerPixel;
			// Where the matrix takes the origin, relative to the origin.
			const { x, y } = view.origin;
			const shiftX = a * x + c * y + e - x;
			const shiftY = b * x + d * y + f - y;
			drawMove(
				`matrix(${a}, ${b}, ${c}, ${d}, ${shiftX * css}, ${shiftY * css})`,
			);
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
		liveLayer.drawSnap(
			stroke?.snap,
			SNAP_MARK_POINTS * unitsPerPixel,
			selectionColor,
		);
		liveLayer.drawEraser(outline, outlineColor);
		liveLayer.drawHover(tip, outlineColor);
		liveLayer.drawSelection(
			overlay,
			selectionColor,
			paperColor(drawnDocument.paper, paperPalette),
		);
	}

	let frame = 0;
	function scheduleFrame(): void {
		if (frame !== 0) return;
		frame = requestAnimationFrame(() => {
			frame = 0;
			// Erases along the points of this frame. A change to the document
			// redraws the static layer through the store subscription.
			tools.eraser.flush();
			// Zooming and panning redraw at most once per frame, however many
			// wheel or touch events arrive.
			if (viewChanged) showView();
			else drawLive();
			meter.frame();
		});
	}

	/** Draws both layers for the current size and view. */
	function showView(): void {
		viewChanged = false;
		const current = viewStore.getSnapshot();
		view = layerView(paperWidth, pixelRatio, current);
		unitsPerPixel =
			paperWidth > 0 ? CANVAS_SIZE / (paperWidth * current.zoom) : 1;
		// The live layer starts over; a move in progress draws its selection again.
		moveDrawn = false;
		liveLayer.setView(view);
		drawStatic();
		drawLive();
	}

	function resize(): void {
		paperWidth = surface.getBoundingClientRect().width;
		pixelRatio = window.devicePixelRatio;
		const size = layerView(paperWidth, pixelRatio).size;
		for (const canvas of [staticCanvas, scratchCanvas, inkCanvas, tailCanvas]) {
			canvas.width = size;
			canvas.height = size;
		}
		showView();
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

	// A commit updates the static layer and clears the live layer in the same
	// task, so no frame shows the stroke twice or not at all.
	const unsubscribe = store.subscribe(() => {
		if (store.getSnapshot().document !== drawnDocument) updateStatic();
		drawLive();
	});
	// A browser may discard what a canvas holds, for example to free graphics
	// memory. Appending would never bring the older strokes back.
	staticCanvas.addEventListener('contextrestored', drawStatic);
	// A hold turns the stroke into a straight line without a pointer event.
	const unsubscribePen = pen.subscribe(scheduleFrame);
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
	const unsubscribeView = viewStore.subscribe(() => {
		viewChanged = true;
		updateCursor();
		scheduleFrame();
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
		view: viewStore,
		onPenStroke: preferences.recordPenStroke,
		onInput: meter.input,
		onInputEnd: meter.inputEnd,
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
		unsubscribePen();
		unsubscribePreferences();
		unsubscribeSelection();
		unsubscribeView();
		observer.disconnect();
		ratioQuery?.removeEventListener('change', onRatioChange);
		staticCanvas.removeEventListener('contextrestored', drawStatic);
		cancelAnimationFrame(frame);
	};
}

/**
 * The square sheet of paper that can be drawn on. Three stacked canvases: the
 * static layer (paper and committed strokes) and the two canvases of the live
 * layer. The system cursor is hidden over it: the live layer draws the tip of
 * the active tool in its place. It clips its content, so the live layer,
 * transformed while a selection moves, rotates or scales, never shows beyond
 * the paper. It fills its parent, which sizes it and can hold overlays that
 * must not receive its pointer events.
 */
export function DrawingSurface({
	store,
	pen,
	eraser,
	selection,
	view,
	taps,
	preferences,
	paperPalette,
	meter,
	descriptionId,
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
			view,
			taps,
			preferences,
			paperPalette,
			meter,
		);
	}, [
		store,
		pen,
		eraser,
		selection,
		view,
		taps,
		preferences,
		paperPalette,
		meter,
	]);

	return (
		<div
			ref={surfaceRef}
			role="img"
			aria-label={strings.canvasLabel}
			aria-describedby={descriptionId}
			className="ink-surface absolute inset-0 cursor-none overflow-hidden bg-paper shadow-md ring-1 ring-edge"
		>
			<canvas
				ref={staticRef}
				className="pointer-events-none absolute inset-0 size-full"
			/>
			<div
				ref={liveRef}
				className="pointer-events-none absolute inset-0 origin-top-left"
			>
				<canvas ref={inkRef} className="absolute inset-0 size-full" />
				<canvas ref={tailRef} className="absolute inset-0 size-full" />
			</div>
		</div>
	);
}
