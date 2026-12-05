import type { Bounds, CanvasView, FrameLayout, Point } from '@handwriting/core';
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

/**
 * How the paper shows the canvas: the document point in its top left corner,
 * document units per screen point at the zoom of the view, and its side
 * length in screen points.
 */
export type PaperScreen = {
	readonly origin: Point;
	readonly unitsPerPixel: number;
	readonly size: number;
};

/** How a paper of `width` screen points shows the canvas through `view`. */
export function paperScreen(width: number, view: CanvasView): PaperScreen {
	return {
		origin: { x: view.x, y: view.y },
		unitsPerPixel: width > 0 ? CANVAS_SIZE / (width * view.zoom) : 1,
		size: width,
	};
}

/** Room the rotation handle takes beyond the frame: its stem and the handle itself. */
const HANDLE_SPACE = ROTATE_STEM_POINTS + HANDLE_RADIUS_POINTS;

function clamp(value: number, min: number, max: number): number {
	return Math.max(min, Math.min(Math.max(min, max), value));
}

/** The frame in screen points from the top left corner of the paper, and the paper size. */
function frameOnPaper(bounds: Bounds, screen: PaperScreen) {
	const { origin, unitsPerPixel } = screen;
	return {
		paper: screen.size,
		left: (bounds.minX - origin.x) / unitsPerPixel - FRAME_GAP_POINTS,
		right: (bounds.maxX - origin.x) / unitsPerPixel + FRAME_GAP_POINTS,
		top: (bounds.minY - origin.y) / unitsPerPixel - FRAME_GAP_POINTS,
		bottom: (bounds.maxY - origin.y) / unitsPerPixel + FRAME_GAP_POINTS,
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
	screen: PaperScreen,
): FrameLayout['rotateSide'] {
	const { paper, top, bottom } = frameOnPaper(bounds, screen);
	if (paper - bottom >= HANDLE_SPACE) return 'bottom';
	return top >= HANDLE_SPACE ? 'top' : 'bottom';
}

/**
 * The bar prefers to sit above the frame, centered on it, and flips below
 * when there is no room above. On the edge that holds the rotation handle it
 * keeps clear of the handle. It always stays on the paper. Zoomed in so far
 * that the paper shows no part of the frame, there is no bar.
 */
export function barPlacement(
	bounds: Bounds,
	screen: PaperScreen,
	barWidth: number,
): BarPlacement | undefined {
	const {
		paper,
		left: frameLeft,
		right,
		top,
		bottom,
	} = frameOnPaper(bounds, screen);
	if (right < 0 || bottom < 0 || frameLeft > paper || top > paper) {
		return undefined;
	}
	const handle = rotateSide(bounds, screen);
	const center = (frameLeft + right) / 2;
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
