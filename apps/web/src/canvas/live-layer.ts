import type { LiveStroke, Point } from '@handwriting/core';
import type { Context2D } from './context';
import type { LayerView } from './layer-view';
import { drawPolyline } from './polyline';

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
	/** Applies a new buffer size. The next `draw` repaints the whole stroke. */
	setView(view: LayerView): void;
};

export function createLiveLayer(ink: Context2D, tail: Context2D): LiveLayer {
	let view: LayerView = { size: 1, pixelsPerUnit: 1 };
	let frozen: readonly Point[] | undefined;
	let drawnCount = 0;
	let tailDirty = false;

	function clear(context: Context2D): void {
		context.setTransform(1, 0, 0, 1, 0, 0);
		context.clearRect(0, 0, view.size, view.size);
		const scale = view.pixelsPerUnit;
		context.setTransform(scale, 0, 0, scale, 0, 0);
	}

	function reset(): void {
		clear(ink);
		clear(tail);
		frozen = undefined;
		drawnCount = 0;
		tailDirty = false;
	}

	return {
		draw(live) {
			if (live === undefined) {
				if (frozen !== undefined || tailDirty) reset();
				return;
			}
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

		setView(next) {
			view = next;
			reset();
		},
	};
}
