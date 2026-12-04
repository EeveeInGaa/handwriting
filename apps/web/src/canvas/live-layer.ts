import type { LiveEraser, LiveStroke, Point } from '@handwriting/core';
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
	/**
	 * Draws the outline of the eraser in use on the tail layer, after `draw`.
	 * `undefined` leaves the layers alone; the next `draw` clears the outline.
	 */
	drawEraser(live: LiveEraser | undefined, color: string): void;
	/** Applies a new buffer size. The next `draw` repaints the whole stroke. */
	setView(view: LayerView): void;
};

/** Width of the eraser outline in document units: a thin line at the default zoom. */
const OUTLINE_WIDTH = 1;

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

		drawEraser(live, color) {
			if (live === undefined) return;
			clear(tail);
			tail.beginPath();
			tail.arc(live.center.x, live.center.y, live.radius, 0, 2 * Math.PI);
			tail.lineWidth = OUTLINE_WIDTH;
			tail.strokeStyle = color;
			tail.stroke();
			tailDirty = true;
		},

		setView(next) {
			view = next;
			reset();
		},
	};
}
