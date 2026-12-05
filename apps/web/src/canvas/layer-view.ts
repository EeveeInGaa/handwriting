import type { Bounds, CanvasView, Point } from '@handwriting/core';
import { CANVAS_SIZE, FIT_VIEW } from '@handwriting/core';
import type { Context2D } from './context';

/**
 * Size of a layer's pixel buffer and how the part of the canvas it shows maps
 * onto it. Layers are square and show what the view shows.
 */
export type LayerView = {
	/** Width and height of the pixel buffer in device pixels. */
	readonly size: number;
	/** Device pixels per document unit, at the zoom of the view. */
	readonly pixelsPerUnit: number;
	/** The document point at the top left corner of the buffer. */
	readonly origin: Point;
	/** The zoom of the view: 1 shows the whole canvas. */
	readonly zoom: number;
};

/**
 * The buffer gets one pixel per device pixel, so strokes stay sharp on high
 * density screens. `cssSize` is the layer's displayed side length in CSS pixels.
 */
export function layerView(
	cssSize: number,
	devicePixelRatio: number,
	view: CanvasView = FIT_VIEW,
): LayerView {
	const ratio = devicePixelRatio > 0 ? devicePixelRatio : 1;
	const size = Math.max(1, Math.round(cssSize * ratio));
	return {
		size,
		pixelsPerUnit: (size / CANVAS_SIZE) * view.zoom,
		origin: { x: view.x, y: view.y },
		zoom: view.zoom,
	};
}

/** Lets the context draw in document units, with the origin of the view in the top left corner. */
export function drawInDocumentUnits(context: Context2D, view: LayerView): void {
	const scale = view.pixelsPerUnit;
	context.setTransform(
		scale,
		0,
		0,
		scale,
		-view.origin.x * scale,
		-view.origin.y * scale,
	);
}

/** The part of the canvas the buffer shows, in document units. */
export function layerBounds(view: LayerView): Bounds {
	const side = view.size / view.pixelsPerUnit;
	return {
		minX: view.origin.x,
		minY: view.origin.y,
		maxX: view.origin.x + side,
		maxY: view.origin.y + side,
	};
}
