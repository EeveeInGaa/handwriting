import { getCenterline } from './centerline';
import { createDerivedCache } from './derived-cache';
import { boundsFromPoints, expandBounds } from './geometry/bounds';
import type { Bounds } from './geometry/types';
import type { Stroke } from './model';

/**
 * Bounds of the ink: the centerline, grown by half the stroke width on each
 * side (the round cap of a monoline stroke). They come from the centerline, not
 * the samples, because a curve between two samples can bulge past both. A cheap
 * first test for hit-testing, erasing and redraw regions. `undefined` only for
 * a stroke without samples, which validation rejects.
 */
export const getStrokeBounds: (stroke: Stroke) => Bounds | undefined =
	createDerivedCache((stroke) => {
		const lineBounds = boundsFromPoints(getCenterline(stroke));
		return lineBounds && expandBounds(lineBounds, stroke.style.width / 2);
	});
