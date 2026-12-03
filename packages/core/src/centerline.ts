import { createCenterlineBuilder } from './brush/centerline-builder';
import { createDerivedCache } from './derived-cache';
import type { Point } from './geometry/types';
import type { Stroke } from './model';

/**
 * The smoothed centerline of a stroke as a polyline in document units. It is
 * the one geometry for rendering, hit-testing and erasing, so what is drawn is
 * exactly what can be selected and erased. It starts and ends on the first and
 * last sample and stays inside the canvas; between samples it may bulge past
 * them like any curve. A single sample gives a single point, which renders as a dot.
 */
export const getCenterline: (stroke: Stroke) => readonly Point[] =
	createDerivedCache((stroke) => {
		const builder = createCenterlineBuilder(stroke.style.smoothing);
		for (const sample of stroke.samples) builder.append(sample);
		return builder.points();
	});
