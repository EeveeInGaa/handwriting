import { interpolateSample } from './geometry/clip';
import { distance, pathLength } from './geometry/point';
import type { Point } from './geometry/types';
import { LIMITS } from './limits';
import type { InkSample, Stroke, StrokeStyle } from './model';
import { splitLongRun, startAtZero } from './sample-runs';

/** A visible piece of a centerline after cutting. */
export type LinePiece = {
	readonly points: readonly Point[];
	/** Path distance of the first point from the start of the whole centerline. */
	readonly from: number;
};

/**
 * Style of a fragment. Its samples already are the smoothed line, so smoothing
 * them again would move the line; with smoothing off the centerline runs
 * through them.
 */
export function fragmentStyle(style: StrokeStyle): StrokeStyle {
	return style.smoothing === 0 ? style : { ...style, smoothing: 0 };
}

/**
 * Walks along the raw samples by path distance. Calls must ask for
 * distances that never decrease, so the whole walk is one pass.
 */
function sampleWalker(first: InkSample, samples: readonly InkSample[]) {
	let index = 0;
	let walked = 0;
	return (target: number): InkSample => {
		for (;;) {
			const from = samples[index] ?? first;
			const to = samples[index + 1];
			// One sample, or past the end: the last sample stands for the rest.
			if (to === undefined) return from;
			const length = distance(from, to);
			if (walked + length >= target) {
				return length === 0
					? from
					: interpolateSample(from, to, (target - walked) / length);
			}
			walked += length;
			index++;
		}
	};
}

/**
 * Turns a visible piece of a stroke's centerline into the samples of new
 * strokes ("baking"). The points of the piece become the positions, so the
 * fragment keeps exactly the shape it had. Time, pressure and angles are not
 * part of the line; they come from the raw sample at the same share of the
 * path length, so they keep their course along the stroke.
 *
 * A piece with more points than a stroke may hold is split into connected
 * parts. Every part starts at time zero.
 */
export function bakePiece(
	stroke: Stroke,
	centerlineLength: number,
	piece: LinePiece,
): (readonly InkSample[])[] {
	const [first] = stroke.samples;
	if (first === undefined) return [];
	const total = pathLength(stroke.samples);
	const sampleAt = sampleWalker(first, stroke.samples);
	const samples: InkSample[] = [];
	let along = piece.from;
	let previous: Point | undefined;
	for (const point of piece.points) {
		if (previous !== undefined) along += distance(previous, point);
		previous = point;
		const share =
			centerlineLength > 0 ? Math.min(1, along / centerlineLength) : 0;
		samples.push({ ...sampleAt(share * total), x: point.x, y: point.y });
	}
	return splitLongRun(startAtZero(samples), LIMITS.maxSamplesPerElement).map(
		startAtZero,
	);
}
