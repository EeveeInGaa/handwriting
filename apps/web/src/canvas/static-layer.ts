import type { Bounds, InkDocument, Stroke } from '@handwriting/core';
import { getCenterline, getStrokeBounds } from '@handwriting/core';
import type { Context2D } from './context';
import type { LayerView } from './layer-view';
import { drawInDocumentUnits, layerBounds } from './layer-view';
import type { PaperStyle } from './paper';
import { drawPaper } from './paper';
import { drawPolyline } from './polyline';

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
	const { origin } = view;
	const x = Math.max(0, Math.floor((bounds.minX - origin.x) * scale) - 1);
	const y = Math.max(0, Math.floor((bounds.minY - origin.y) * scale) - 1);
	const right = Math.min(
		view.size,
		Math.ceil((bounds.maxX - origin.x) * scale) + 1,
	);
	const bottom = Math.min(
		view.size,
		Math.ceil((bounds.maxY - origin.y) * scale) + 1,
	);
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
	const { x, y, width, height } = rect;

	const buffer = scratch.context;
	buffer.setTransform(1, 0, 0, 1, 0, 0);
	buffer.clearRect(x, y, width, height);
	drawInDocumentUnits(buffer, view);
	buffer.globalAlpha = 1;
	drawStroke(buffer, stroke);

	context.setTransform(1, 0, 0, 1, 0, 0);
	context.globalAlpha = stroke.style.opacity;
	context.drawImage(scratch.image, x, y, width, height, x, y, width, height);
	context.globalAlpha = 1;
	drawInDocumentUnits(context, view);
}

function overlaps(a: Bounds, b: Bounds): boolean {
	return (
		a.minX <= b.maxX && b.minX <= a.maxX && a.minY <= b.maxY && b.minY <= a.maxY
	);
}

/**
 * Draws strokes in their order, each at its opacity, in document units. The
 * static layer draws the document with it; the live layer draws a selection
 * that is being moved. Strokes the view does not show are skipped, so a
 * zoomed-in view draws only the ink it shows.
 */
export function drawStrokes(
	context: Context2D,
	scratch: ScratchLayer,
	view: LayerView,
	strokes: readonly Stroke[],
): void {
	drawInDocumentUnits(context, view);
	const visible = layerBounds(view);
	for (const stroke of strokes) {
		const bounds = getStrokeBounds(stroke);
		if (bounds === undefined || !overlaps(bounds, visible)) continue;
		if (stroke.style.opacity < 1) {
			drawTranslucentStroke(context, scratch, view, stroke);
		} else {
			drawStroke(context, stroke);
		}
	}
}

/**
 * The strokes `after` has on top of `before`, when that is all that changed on
 * the page: a layer showing `before` then only needs those drawn over it,
 * however many strokes lie under them. `undefined` for any other change.
 */
export function appendedStrokes(
	before: InkDocument,
	after: InkDocument,
): readonly Stroke[] | undefined {
	if (
		after.paper !== before.paper ||
		after.elements.length <= before.elements.length ||
		!before.elements.every((element, i) => after.elements[i] === element)
	) {
		return undefined;
	}
	return after.elements.slice(before.elements.length);
}

/**
 * Draws the paper with its pattern and every committed stroke. Called only
 * when the document or the view changes, never per pointer event. Opacity
 * applies to a whole stroke at once, so its overlapping segments do not
 * darken. The layer covers exactly the canvas, so ink beyond the edge is cut
 * off by the layer.
 */
export function drawStaticLayer(
	context: Context2D,
	scratch: ScratchLayer,
	view: LayerView,
	document: InkDocument,
	paper: PaperStyle,
): void {
	drawPaper(context, view, paper);
	drawStrokes(context, scratch, view, document.elements);
}
