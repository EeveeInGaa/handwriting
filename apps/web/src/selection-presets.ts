import type {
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

/** The settings of a selection gesture in document units, for the zoom of the gesture. */
export function selectionGesture(
	preferences: SelectionPreferences,
	unitsPerPixel: number,
): SelectionGestureSettings {
	return {
		shape: preferences.shape,
		hitRadius: HIT_RADIUS_POINTS * unitsPerPixel,
		dragThreshold: DRAG_THRESHOLD_POINTS * unitsPerPixel,
	};
}
