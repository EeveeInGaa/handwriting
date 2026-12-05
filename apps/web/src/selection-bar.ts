import type { Bounds, FrameLayout } from '@handwriting/core';
import { CANVAS_SIZE } from '@handwriting/core';
import {
	FRAME_GAP_POINTS,
	HANDLE_RADIUS_POINTS,
	ROTATE_STEM_POINTS,
} from './selection-presets';

/** Height of the action bar in screen points: a row of 40-point buttons in a 4-point padding. */
export const BAR_HEIGHT = 48;

/** Space between the frame and the action bar, in screen points; it clears the corner handles. */
export const BAR_GAP = 12;

/**
 * Where the action bar sits, in screen points from the top left corner of
 * the paper. `side` says where it found room: above the frame, below it, or
 * neither, in which case it lies over the top of the frame.
 */
export type BarPlacement = {
	readonly side: 'above' | 'below' | 'inside';
	readonly left: number;
	readonly top: number;
};

/** Room the rotation handle takes beyond the frame: its stem and the handle itself. */
const HANDLE_SPACE = ROTATE_STEM_POINTS + HANDLE_RADIUS_POINTS;

function clamp(value: number, min: number, max: number): number {
	return Math.max(min, Math.min(Math.max(min, max), value));
}

/** The frame in screen points, and the paper size. */
function frameOnPaper(bounds: Bounds, unitsPerPixel: number) {
	return {
		paper: CANVAS_SIZE / unitsPerPixel,
		top: bounds.minY / unitsPerPixel - FRAME_GAP_POINTS,
		bottom: bounds.maxY / unitsPerPixel + FRAME_GAP_POINTS,
	};
}

/**
 * The edge of the frame that holds the rotation handle: below the frame,
 * where it stays out of the way of the bar, unless there is no room for it
 * there. A handle squeezed onto the frame at the paper edge could not be
 * grabbed, because the area of the ink moves the selection.
 */
export function rotateSide(
	bounds: Bounds,
	unitsPerPixel: number,
): FrameLayout['rotateSide'] {
	const { paper, top, bottom } = frameOnPaper(bounds, unitsPerPixel);
	if (paper - bottom >= HANDLE_SPACE) return 'bottom';
	return top >= HANDLE_SPACE ? 'top' : 'bottom';
}

/**
 * The bar prefers to sit above the frame, centered on it, and flips below
 * when there is no room above. On the edge that holds the rotation handle it
 * keeps clear of the handle. It always stays on the paper.
 */
export function barPlacement(
	bounds: Bounds,
	unitsPerPixel: number,
	barWidth: number,
): BarPlacement {
	const { paper, top, bottom } = frameOnPaper(bounds, unitsPerPixel);
	const handle = rotateSide(bounds, unitsPerPixel);
	const center = (bounds.minX + bounds.maxX) / 2 / unitsPerPixel;
	const left = clamp(center - barWidth / 2, 0, paper - barWidth);
	const aboveTop =
		top - BAR_GAP - BAR_HEIGHT - (handle === 'top' ? HANDLE_SPACE : 0);
	if (aboveTop >= 0) return { side: 'above', left, top: aboveTop };
	const belowTop = bottom + BAR_GAP + (handle === 'bottom' ? HANDLE_SPACE : 0);
	if (belowTop + BAR_HEIGHT <= paper) {
		return { side: 'below', left, top: belowTop };
	}
	return {
		side: 'inside',
		left,
		top: clamp(top + BAR_GAP, 0, paper - BAR_HEIGHT),
	};
}
