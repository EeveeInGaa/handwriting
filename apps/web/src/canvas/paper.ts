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
 * Buffer positions of the inner lines, from the first one in from the edge to
 * the last one before the opposite edge. Rounded to whole device pixels, so
 * every line covers the same pixels and none looks blurred or thicker.
 */
function linePositions(view: LayerView): number[] {
	const positions: number[] = [];
	for (let unit = PAPER_SPACING; unit < CANVAS_SIZE; unit += PAPER_SPACING) {
		positions.push(Math.round(unit * view.pixelsPerUnit));
	}
	return positions;
}

/**
 * Draws the paper color and its pattern over the whole buffer, in device
 * pixels. Each pattern is one path with one `stroke` or `fill`, so its cost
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

	const positions = linePositions(view);
	const width = Math.max(1, Math.round(style.lineWidth));
	context.beginPath();
	if (style.pattern === 'dots') {
		const radius = width * DOT_RADIUS_PER_LINE_WIDTH;
		for (const y of positions) {
			for (const x of positions) {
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
	for (const position of positions) {
		const at = position + offset;
		context.moveTo(0, at);
		context.lineTo(view.size, at);
		if (style.pattern === 'squares') {
			context.moveTo(at, 0);
			context.lineTo(at, view.size);
		}
	}
	context.lineWidth = width;
	context.lineCap = 'butt';
	context.strokeStyle = style.patternColor;
	context.stroke();
}
