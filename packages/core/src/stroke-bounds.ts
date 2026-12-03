import { createDerivedCache } from './derived-cache';
import { boundsFromPoints, expandBounds } from './geometry/bounds';
import type { Bounds } from './geometry/types';
import type { Stroke } from './model';

/**
 * Bounds of the ink: every sample, grown by half the stroke width on each side
 * (the round cap of a monoline stroke). The measure is deliberately generous so
 * it works as a cheap first test for hit-testing, erasing and redraw regions.
 * `undefined` only for a stroke without samples, which validation rejects.
 */
export const getStrokeBounds: (stroke: Stroke) => Bounds | undefined =
	createDerivedCache((stroke) => {
		const sampleBounds = boundsFromPoints(stroke.samples);
		return sampleBounds && expandBounds(sampleBounds, stroke.style.width / 2);
	});
