import type { PaperPattern } from '@handwriting/core';
import { CANVAS_SIZE, PAPER_SPACING } from '@handwriting/core';
import type { Context2D } from './context';
import type { LayerView } from './layer-view';

/** How the paper looks. Colors and sizes come from the app; the renderer knows none. */
export type PaperStyle = {
	readonly pattern: PaperPattern;
	readonly color: string;
	/** Color of lines, grid and dots; translucent, so it suits every paper color. */
	readonly patternColor: string;
	/** Width of a line in device pixels, a whole number so lines stay sharp. */
	readonly lineWidth: number;
};

/** Dots are sparser than lines, so they are drawn a little heavier to read as strongly. */
const DOT_RADIUS_PER_LINE_WIDTH = 1.25;

/**
 * Buffer positions of the inner lines along one axis that fall inside the
 * buffer, from the first line in from the canvas edge to the last one before
 * the opposite edge. `origin` is the document coordinate at the buffer's
 * start. Rounded to whole device pixels, so every line covers the same pixels
 * and none looks blurred or thicker.
 */
function linePositions(view: LayerView, origin: number): number[] {
	const scale = view.pixelsPerUnit;
	const end = Math.min(CANVAS_SIZE, origin + view.size / scale);
	const first = Math.max(1, Math.ceil(origin / PAPER_SPACING));
	const positions: number[] = [];
	for (
		let unit = first * PAPER_SPACING;
		unit < CANVAS_SIZE && unit <= end;
		unit += PAPER_SPACING
	) {
		positions.push(Math.round((unit - origin) * scale));
	}
	return positions;
}

/**
 * Draws the paper color and the part of its pattern the view shows over the
 * whole buffer, in device pixels. Each pattern is one path with one `stroke` or `fill`, so its cost
 * hardly depends on the number of lines or dots, and crossing grid lines do
 * not darken where they overlap. The static layer calls it on every redraw.
 */
export function drawPaper(
	context: Context2D,
	view: LayerView,
	style: PaperStyle,
): void {
	context.setTransform(1, 0, 0, 1, 0, 0);
	context.globalAlpha = 1;
	context.fillStyle = style.color;
	context.fillRect(0, 0, view.size, view.size);
	if (style.pattern === 'blank') return;

	const columns = linePositions(view, view.origin.x);
	const rows = linePositions(view, view.origin.y);
	const width = Math.max(1, Math.round(style.lineWidth));
	context.beginPath();
	if (style.pattern === 'dots') {
		const radius = width * DOT_RADIUS_PER_LINE_WIDTH;
		for (const y of rows) {
			for (const x of columns) {
				context.moveTo(x + radius, y);
				context.arc(x, y, radius, 0, 2 * Math.PI);
			}
		}
		context.fillStyle = style.patternColor;
		context.fill();
		return;
	}

	// A line of odd width sits on a pixel center, one of even width on a pixel edge.
	const offset = (width % 2) / 2;
	for (const row of rows) {
		context.moveTo(0, row + offset);
		context.lineTo(view.size, row + offset);
	}
	if (style.pattern === 'squares') {
		for (const column of columns) {
			context.moveTo(column + offset, 0);
			context.lineTo(column + offset, view.size);
		}
	}
	context.lineWidth = width;
	context.lineCap = 'butt';
	context.strokeStyle = style.patternColor;
	context.stroke();
}
