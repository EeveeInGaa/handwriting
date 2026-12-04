import type { Point, StrokeStyle } from '@handwriting/core';
import type { HoverTip } from './canvas/live-layer';
import type { EraserPreferences } from './eraser-presets';
import { eraserRadius } from './eraser-presets';
import type { Tool } from './preferences';

/** The outline around the pen tip stays at least this large, so a fine pen can still be found. */
const MIN_OUTLINE_PIXELS = 4;
/** Space between the pen tip and its outline, so the outline does not change the color the tip shows. */
const OUTLINE_GAP_PIXELS = 1.5;

/**
 * The hover tip of the active tool. The pen shows its color, opacity and
 * width; the eraser shows the outline it erases with. The selection tool has
 * no tip: it points at strokes, so it keeps the system cursor. Sizes in screen
 * points are converted with `unitsPerPixel`.
 */
export function hoverTip(
	tool: Tool,
	pen: StrokeStyle,
	eraser: EraserPreferences,
	center: Point,
	unitsPerPixel: number,
): HoverTip | undefined {
	if (tool === 'select') return undefined;
	if (tool === 'eraser') {
		return { center, outline: eraserRadius(eraser.size, unitsPerPixel) };
	}
	const radius = pen.width / 2;
	return {
		center,
		outline: Math.max(
			radius + OUTLINE_GAP_PIXELS * unitsPerPixel,
			MIN_OUTLINE_PIXELS * unitsPerPixel,
		),
		ink: { radius, color: pen.color, opacity: pen.opacity },
	};
}
