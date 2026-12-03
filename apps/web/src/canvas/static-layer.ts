import type { InkDocument } from '@handwriting/core';
import { getCenterline } from '@handwriting/core';
import type { Context2D } from './context';
import type { LayerView } from './layer-view';
import { drawPolyline } from './polyline';

export type StaticLayerColors = {
	readonly paper: string;
};

/**
 * Draws the paper and every committed stroke. Called only when the document or
 * the view changes, never per pointer event. Opacity is applied per stroke:
 * one stroke is one path, so its overlapping segments do not darken. The layer
 * covers exactly the canvas, so ink beyond the edge is cut off by the layer.
 */
export function drawStaticLayer(
	context: Context2D,
	view: LayerView,
	document: InkDocument,
	colors: StaticLayerColors,
): void {
	context.setTransform(1, 0, 0, 1, 0, 0);
	context.globalAlpha = 1;
	context.fillStyle = colors.paper;
	context.fillRect(0, 0, view.size, view.size);

	const scale = view.pixelsPerUnit;
	context.setTransform(scale, 0, 0, scale, 0, 0);
	for (const element of document.elements) {
		context.globalAlpha = element.style.opacity;
		drawPolyline(
			context,
			getCenterline(element),
			element.style.width,
			element.style.color,
		);
	}
	context.globalAlpha = 1;
}
