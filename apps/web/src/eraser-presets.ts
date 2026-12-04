import type { EraserMode } from '@handwriting/core';

/**
 * The values the eraser panel offers. Their names for the UI are in
 * `strings.ts`, keyed by the same values.
 */

export const ERASER_MODES = [
	'whole',
	'partial',
] as const satisfies readonly EraserMode[];

/**
 * Diameters of the eraser in screen points. They are converted to document
 * units with the current zoom when a gesture begins, so an eraser feels the
 * same size at every zoom level.
 */
export const ERASER_SIZES = [8, 16, 32, 64] as const;
export type EraserSize = (typeof ERASER_SIZES)[number];

export type EraserPreferences = {
	readonly mode: EraserMode;
	readonly size: EraserSize;
};

/** Whole-line erasing is the platform default and the more forgiving one for quick corrections. */
export const DEFAULT_ERASER: EraserPreferences = { mode: 'whole', size: 16 };

/** Radius in document units for a diameter in screen points. */
export function eraserRadius(size: EraserSize, unitsPerPixel: number): number {
	return (size / 2) * unitsPerPixel;
}
