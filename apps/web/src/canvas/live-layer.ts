import type {
	Bounds,
	HexColor,
	LiveEraser,
	LiveStroke,
	Point,
	Stroke,
} from '@handwriting/core';
import type { Context2D } from './context';
import type { LayerView } from './layer-view';
import { drawInDocumentUnits } from './layer-view';
import { drawPolyline } from './polyline';
import type { ScratchLayer } from './static-layer';
import { drawStrokes } from './static-layer';

/**
 * What a hovering pen or mouse shows under it: the spot the next gesture
 * starts at, in document units.
 */
export type HoverTip = {
	readonly center: Point;
	/** Radius of the thin outline that marks the spot. */
	readonly outline: number;
	/** The ink a pen would put down here. Missing for the eraser. */
	readonly ink?: {
		readonly radius: number;
		readonly color: HexColor;
		readonly opacity: number;
	};
};

/** A dashed outline that shows what a selection gesture covers or what is selected. */
export type SelectionOverlay =
	/** A lasso in progress, drawn closed back to its start. */
	| { readonly kind: 'path'; readonly points: readonly Point[] }
	/** A rectangle in progress, or the frame around the selection. */
	| {
			readonly kind: 'box';
			readonly bounds: Bounds;
			/** The handles of the frame, while the selection can be rotated and scaled. */
			readonly handles?: FrameHandles;
	  }
	/** The ends of a single selected straight line, as handles without a frame. */
	| {
			readonly kind: 'ends';
			readonly points: readonly Point[];
			/** Radius of each handle, in document units. */
			readonly radius: number;
	  };

/** Round handles on the frame, and a stem from the frame to the rotation handle. */
export type FrameHandles = {
	readonly points: readonly Point[];
	readonly stem: readonly [Point, Point];
	/** Radius of each handle, in document units. */
	readonly radius: number;
};

/**
 * Draws the stroke in progress on two stacked layers. The ink layer keeps the
 * frozen points and only ever adds the ones it has not drawn yet; the tail
 * layer is cleared and redrawn each frame. The cost of a frame therefore stays
 * the same however long the stroke gets.
 *
 * Both layers draw at full opacity. The host applies the stroke opacity to the
 * element that holds them, so frozen part and tail blend as one path.
 */
export type LiveLayer = {
	/** Draws the current state; `undefined` clears both layers. */
	draw(live: LiveStroke | undefined): void;
	/**
	 * Draws the outline of the eraser in use on the tail layer, after `draw`.
	 * `undefined` leaves the layers alone; the next `draw` clears the outline.
	 */
	drawEraser(live: LiveEraser | undefined, color: string): void;
	/**
	 * Draws the tip of a hovering pen or mouse on the tail layer, after `draw`.
	 * `undefined` leaves the layers alone; the next `draw` clears the tip.
	 */
	drawHover(tip: HoverTip | undefined, outlineColor: string): void;
	/**
	 * Draws strokes that are about to be moved on the ink layer, where they
	 * are. The host draws them once when a move starts and then shifts the
	 * layers with a CSS transform, so a frame of the move redraws nothing. It
	 * keeps them off the static layer meanwhile, so they do not show twice.
	 * The next `draw` clears them.
	 */
	drawMoving(strokes: readonly Stroke[], scratch: ScratchLayer): void;
	/**
	 * Draws a selection outline on the tail layer, after `draw`, and its
	 * handles filled with `handleFill`. `undefined` leaves the layers alone;
	 * the next `draw` clears the outline.
	 */
	drawSelection(
		overlay: SelectionOverlay | undefined,
		color: string,
		handleFill?: string,
	): void;
	/**
	 * Marks where the end of a straight line snapped to with a ring of
	 * `radius` on the tail layer, after `draw`. `undefined` leaves the layers
	 * alone; the next `draw` clears the ring.
	 */
	drawSnap(point: Point | undefined, radius: number, color: string): void;
	/** Applies a new buffer size. The next `draw` repaints the whole stroke. */
	setView(view: LayerView): void;
};

/**
 * Width of the eraser and hover outlines, and of the selection frame, in
 * document units at zoom 1: a thin line. Divided by the zoom, so it looks the
 * same at every zoom.
 */
const OUTLINE_WIDTH = 1;
/** Dashes of a selection outline in document units at zoom 1, so it reads as a frame, not as ink. */
const SELECTION_DASH = [6, 4];

export function createLiveLayer(ink: Context2D, tail: Context2D): LiveLayer {
	let view: LayerView = {
		size: 1,
		pixelsPerUnit: 1,
		origin: { x: 0, y: 0 },
		zoom: 1,
	};
	let frozen: readonly Point[] | undefined;
	let drawnCount = 0;
	let tailDirty = false;
	/** Whether the ink layer shows strokes that are being moved. */
	let movingDrawn = false;

	function clear(context: Context2D): void {
		context.setTransform(1, 0, 0, 1, 0, 0);
		context.clearRect(0, 0, view.size, view.size);
		drawInDocumentUnits(context, view);
	}

	function outline(center: Point, radius: number, color: string): void {
		tail.beginPath();
		tail.arc(center.x, center.y, radius, 0, 2 * Math.PI);
		tail.lineWidth = OUTLINE_WIDTH / view.zoom;
		tail.strokeStyle = color;
		tail.stroke();
	}

	/**
	 * Solid stem and handles in the stroke style of the frame, so they read
	 * as something to grab, not as part of the frame.
	 */
	function drawHandles(
		points: readonly Point[],
		radius: number,
		fill: string,
	): void {
		for (const point of points) {
			tail.beginPath();
			tail.arc(point.x, point.y, radius, 0, 2 * Math.PI);
			tail.fillStyle = fill;
			tail.fill();
			tail.stroke();
		}
	}

	function drawStem([from, to]: readonly [Point, Point]): void {
		tail.beginPath();
		tail.moveTo(from.x, from.y);
		tail.lineTo(to.x, to.y);
		tail.stroke();
	}

	function reset(): void {
		clear(ink);
		clear(tail);
		frozen = undefined;
		drawnCount = 0;
		tailDirty = false;
		movingDrawn = false;
	}

	return {
		draw(live) {
			if (live === undefined) {
				if (frozen !== undefined || tailDirty || movingDrawn) reset();
				return;
			}
			if (movingDrawn) reset();
			if (live.frozen !== frozen) {
				clear(ink);
				frozen = live.frozen;
				drawnCount = 0;
			}
			const { width, color } = live.style;
			if (live.frozen.length > drawnCount) {
				// Start at the last point already drawn, so the new part joins it.
				const from = Math.max(0, drawnCount - 1);
				drawPolyline(ink, live.frozen.slice(from), width, color);
				drawnCount = live.frozen.length;
			}
			clear(tail);
			drawPolyline(tail, live.tail, width, color);
			tailDirty = true;
		},

		drawSnap(point, radius, color) {
			if (point === undefined) return;
			outline(point, radius, color);
			tailDirty = true;
		},

		drawEraser(live, color) {
			if (live === undefined) return;
			clear(tail);
			outline(live.center, live.radius, color);
			tailDirty = true;
		},

		drawHover(tip, outlineColor) {
			if (tip === undefined) return;
			clear(tail);
			const { center, ink } = tip;
			if (ink !== undefined) {
				// The host shows the layers at full opacity while hovering, so the
				// tip carries the pen opacity itself.
				tail.globalAlpha = ink.opacity;
				tail.beginPath();
				tail.arc(center.x, center.y, ink.radius, 0, 2 * Math.PI);
				tail.fillStyle = ink.color;
				tail.fill();
				tail.globalAlpha = 1;
			}
			outline(center, tip.outline, outlineColor);
			tailDirty = true;
		},

		drawMoving(strokes, scratch) {
			clear(ink);
			frozen = undefined;
			drawnCount = 0;
			drawStrokes(ink, scratch, view, strokes);
			movingDrawn = true;
		},

		drawSelection(overlay, color, handleFill) {
			if (overlay === undefined) return;
			clear(tail);
			tail.lineWidth = OUTLINE_WIDTH / view.zoom;
			tail.strokeStyle = color;
			if (overlay.kind === 'ends') {
				drawHandles(overlay.points, overlay.radius, handleFill ?? color);
				tailDirty = true;
				return;
			}
			tail.beginPath();
			if (overlay.kind === 'box') {
				const { minX, minY, maxX, maxY } = overlay.bounds;
				tail.moveTo(minX, minY);
				tail.lineTo(maxX, minY);
				tail.lineTo(maxX, maxY);
				tail.lineTo(minX, maxY);
				tail.lineTo(minX, minY);
			} else {
				const [first, ...rest] = overlay.points;
				if (first === undefined) return;
				tail.moveTo(first.x, first.y);
				for (const point of rest) tail.lineTo(point.x, point.y);
				tail.lineTo(first.x, first.y);
			}
			tail.lineWidth = OUTLINE_WIDTH / view.zoom;
			tail.lineCap = 'butt';
			tail.lineJoin = 'miter';
			tail.strokeStyle = color;
			tail.setLineDash(SELECTION_DASH.map((length) => length / view.zoom));
			tail.stroke();
			tail.setLineDash([]);
			if (overlay.kind === 'box' && overlay.handles !== undefined) {
				drawStem(overlay.handles.stem);
				drawHandles(
					overlay.handles.points,
					overlay.handles.radius,
					handleFill ?? color,
				);
			}
			tailDirty = true;
		},

		setView(next) {
			view = next;
			reset();
		},
	};
}
