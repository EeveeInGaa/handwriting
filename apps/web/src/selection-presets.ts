import type {
	FrameLayout,
	SelectionGestureSettings,
	SelectionShape,
} from '@handwriting/core';

/**
 * The values the selection panel offers. Their names for the UI are in
 * `strings.ts`, keyed by the same values.
 */
export const SELECTION_SHAPES = [
	'lasso',
	'rectangle',
] as const satisfies readonly SelectionShape[];

export type SelectionPreferences = {
	readonly shape: SelectionShape;
};

/** The lasso follows handwriting, which rarely fits a rectangle. */
export const DEFAULT_SELECTION: SelectionPreferences = { shape: 'lasso' };

/**
 * How far from the ink a tap still selects a stroke, in screen points: about
 * the size of a fingertip's uncertainty, and well within a pen's precision.
 */
export const HIT_RADIUS_POINTS = 8;

/** How far a contact must move before it drags instead of tapping, in screen points. */
export const DRAG_THRESHOLD_POINTS = 4;

/** Space between the selected ink and the frame around it, in screen points. */
export const FRAME_GAP_POINTS = 6;

/** Length of the stem that holds the rotation handle away from the frame, in screen points. */
export const ROTATE_STEM_POINTS = 28;

/** Radius of a drawn handle, in screen points. */
export const HANDLE_RADIUS_POINTS = 6;

/**
 * How far from a handle a contact still grabs it, in screen points: larger
 * than the drawn handle, so a fingertip finds it.
 */
export const HANDLE_HIT_POINTS = 16;

/**
 * How close an edge of a moving selection snaps to the grid, in screen
 * points; the same reach as the end of a straight line.
 */
export const SNAP_RADIUS_POINTS = 8;

/** Radius of the ring that marks where the end of a straight line snapped to, in screen points. */
export const SNAP_MARK_POINTS = 5;

/** Where the frame and its handles sit around the ink, in document units. */
export function frameLayout(
	unitsPerPixel: number,
	rotateSide: FrameLayout['rotateSide'],
): FrameLayout {
	return {
		gap: FRAME_GAP_POINTS * unitsPerPixel,
		stem: ROTATE_STEM_POINTS * unitsPerPixel,
		rotateSide,
	};
}

/** The settings of a selection gesture in document units, for the zoom of the gesture. */
export function selectionGesture(
	preferences: SelectionPreferences,
	unitsPerPixel: number,
	rotateSide: FrameLayout['rotateSide'],
): SelectionGestureSettings {
	return {
		shape: preferences.shape,
		hitRadius: HIT_RADIUS_POINTS * unitsPerPixel,
		dragThreshold: DRAG_THRESHOLD_POINTS * unitsPerPixel,
		frame: frameLayout(unitsPerPixel, rotateSide),
		handleRadius: HANDLE_HIT_POINTS * unitsPerPixel,
		snapRadius: SNAP_RADIUS_POINTS * unitsPerPixel,
	};
}
