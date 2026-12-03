import { CANVAS_SIZE } from '@handwriting/core';

/**
 * Size of a layer's pixel buffer and how many of its pixels one document unit
 * covers. Layers are square and show the whole canvas.
 */
export type LayerView = {
	/** Width and height of the pixel buffer in device pixels. */
	readonly size: number;
	readonly pixelsPerUnit: number;
};

/**
 * The buffer gets one pixel per device pixel, so strokes stay sharp on high
 * density screens. `cssSize` is the layer's displayed side length in CSS pixels.
 */
export function layerView(
	cssSize: number,
	devicePixelRatio: number,
): LayerView {
	const ratio = devicePixelRatio > 0 ? devicePixelRatio : 1;
	const size = Math.max(1, Math.round(cssSize * ratio));
	return { size, pixelsPerUnit: size / CANVAS_SIZE };
}
