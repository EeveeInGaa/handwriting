import type { Bounds, InkDocument, Stroke } from '@handwriting/core';
import { getCenterline, getStrokeBounds } from '@handwriting/core';
import type { Context2D } from './context';
import type { LayerView } from './layer-view';
import { drawPolyline } from './polyline';

export type StaticLayerColors = {
	readonly paper: string;
};

/**
 * A second buffer of the same size as the static layer. A translucent stroke
 * is drawn there first, opaque, and then blended onto the layer in one step.
 */
export type ScratchLayer = {
	readonly context: Context2D;
	/** The buffer behind `context`, for `drawImage`. */
	readonly image: CanvasImageSource;
};

type PixelRect = {
	readonly x: number;
	readonly y: number;
	readonly width: number;
	readonly height: number;
};

/** The buffer pixels a stroke can touch, with one pixel to spare for anti-aliasing. */
function pixelRect(
	bounds: Bounds | undefined,
	view: LayerView,
): PixelRect | undefined {
	if (bounds === undefined) return undefined;
	const scale = view.pixelsPerUnit;
	const x = Math.max(0, Math.floor(bounds.minX * scale) - 1);
	const y = Math.max(0, Math.floor(bounds.minY * scale) - 1);
	const right = Math.min(view.size, Math.ceil(bounds.maxX * scale) + 1);
	const bottom = Math.min(view.size, Math.ceil(bounds.maxY * scale) + 1);
	if (right <= x || bottom <= y) return undefined;
	return { x, y, width: right - x, height: bottom - y };
}

function drawStroke(context: Context2D, stroke: Stroke): void {
	drawPolyline(
		context,
		getCenterline(stroke),
		stroke.style.width,
		stroke.style.color,
	);
}

/**
 * Draws a translucent stroke opaque on the scratch layer, then copies its
 * pixels onto the layer with the stroke's opacity. Some browsers (Safari on
 * iPad) stroke a long path in several pieces whose ends overlap, which shows
 * as darker dots when the path itself is drawn with an alpha. Drawn opaque,
 * the overlaps are invisible, and the alpha applies once to the finished image.
 */
function drawTranslucentStroke(
	context: Context2D,
	scratch: ScratchLayer,
	view: LayerView,
	stroke: Stroke,
): void {
	const rect = pixelRect(getStrokeBounds(stroke), view);
	if (rect === undefined) return;
	const scale = view.pixelsPerUnit;
	const { x, y, width, height } = rect;

	const buffer = scratch.context;
	buffer.setTransform(1, 0, 0, 1, 0, 0);
	buffer.clearRect(x, y, width, height);
	buffer.setTransform(scale, 0, 0, scale, 0, 0);
	buffer.globalAlpha = 1;
	drawStroke(buffer, stroke);

	context.setTransform(1, 0, 0, 1, 0, 0);
	context.globalAlpha = stroke.style.opacity;
	context.drawImage(scratch.image, x, y, width, height, x, y, width, height);
	context.globalAlpha = 1;
	context.setTransform(scale, 0, 0, scale, 0, 0);
}

/**
 * Draws strokes in their order, each at its opacity, in document units. The
 * static layer draws the document with it; the live layer draws a selection
 * that is being moved.
 */
export function drawStrokes(
	context: Context2D,
	scratch: ScratchLayer,
	view: LayerView,
	strokes: readonly Stroke[],
): void {
	const scale = view.pixelsPerUnit;
	context.setTransform(scale, 0, 0, scale, 0, 0);
	for (const stroke of strokes) {
		if (stroke.style.opacity < 1) {
			drawTranslucentStroke(context, scratch, view, stroke);
		} else {
			drawStroke(context, stroke);
		}
	}
}

/**
 * Draws the paper and every committed stroke. Called only when the document or
 * the view changes, never per pointer event. Opacity applies to a whole stroke
 * at once, so its overlapping segments do not darken. The layer covers exactly
 * the canvas, so ink beyond the edge is cut off by the layer.
 */
export function drawStaticLayer(
	context: Context2D,
	scratch: ScratchLayer,
	view: LayerView,
	document: InkDocument,
	colors: StaticLayerColors,
): void {
	context.setTransform(1, 0, 0, 1, 0, 0);
	context.globalAlpha = 1;
	context.fillStyle = colors.paper;
	context.fillRect(0, 0, view.size, view.size);
	drawStrokes(context, scratch, view, document.elements);
}
