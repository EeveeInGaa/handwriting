import { interpolateSample } from './geometry/clip';
import { distance, pathLength } from './geometry/point';
import { simplifiedIndices } from './geometry/simplify';
import type { Point } from './geometry/types';
import { LIMITS } from './limits';
import type { InkSample, Stroke, StrokeStyle } from './model';
import { splitLongRun, startAtZero } from './sample-runs';

/**
 * How far a baked point may be dropped from the visible line, in document
 * units. The centerline of a stroke has about one point per unit; most of them
 * lie on a nearly straight run and add nothing to the shape. Without dropping
 * them, a fragment holds several times the samples of its stroke, and cutting
 * it again bakes all of them again.
 */
const BAKE_TOLERANCE = 0.05;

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
 * fragment keeps the shape it had; points within `BAKE_TOLERANCE` of the line
 * through their neighbours are left out. Cutting a fragment again keeps its
 * sample count about the same, because its own samples lie on its centerline. Time, pressure and angles are not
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
	const kept = simplifiedIndices(piece.points, BAKE_TOLERANCE);
	const samples: InkSample[] = [];
	let along = piece.from;
	let previous: Point | undefined;
	let next = 0;
	piece.points.forEach((point, index) => {
		if (previous !== undefined) along += distance(previous, point);
		previous = point;
		// The path share is measured on every point, so dropped points still count.
		if (kept[next] !== index) return;
		next++;
		const share =
			centerlineLength > 0 ? Math.min(1, along / centerlineLength) : 0;
		samples.push({ ...sampleAt(share * total), x: point.x, y: point.y });
	});
	return splitLongRun(startAtZero(samples), LIMITS.maxSamplesPerElement).map(
		startAtZero,
	);
}
