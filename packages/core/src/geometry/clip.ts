import type { InkSample } from '../model';
import type { Bounds, Point } from './types';

export type ClippedSegment = {
	/** First visible point. Equals the segment start when that is inside. */
	readonly start: Point;
	/** Last visible point. Equals the segment end when that is inside. */
	readonly end: Point;
	/** Position of `start` along the segment: 0 at the segment start, 1 at its end. */
	readonly startT: number;
	/** Position of `end` along the segment. Never smaller than `startT`. */
	readonly endT: number;
};

/** Where one axis lets the segment through, as positions along the segment. */
type AxisSpan = {
	readonly enter: number;
	readonly exit: number;
	/** Edge coordinate the segment crosses when it enters, if it enters at all. */
	readonly enterEdge: number | undefined;
	readonly exitEdge: number | undefined;
};

function clipAxis(
	origin: number,
	delta: number,
	min: number,
	max: number,
): AxisSpan | undefined {
	if (delta === 0) {
		return origin >= min && origin <= max
			? { enter: 0, exit: 1, enterEdge: undefined, exitEdge: undefined }
			: undefined;
	}

	const atMin = (min - origin) / delta;
	const atMax = (max - origin) / delta;
	const movesUp = delta > 0;
	const reachesInside = movesUp ? atMin : atMax;
	const leavesInside = movesUp ? atMax : atMin;

	const enter = Math.max(0, reachesInside);
	const exit = Math.min(1, leavesInside);
	if (enter > exit) return undefined;
	return {
		enter,
		exit,
		enterEdge: reachesInside > 0 ? (movesUp ? min : max) : undefined,
		exitEdge: leavesInside < 1 ? (movesUp ? max : min) : undefined,
	};
}

function clamp(value: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, value));
}

/**
 * Clips a segment to the bounds (Liang-Barsky). The visible part starts and ends
 * exactly on the edge it crosses, even when fast input skipped the edge by many
 * units. Edges count as inside, so a segment along an edge is kept whole.
 * Returns `undefined` when nothing of the segment is visible or an input is not finite.
 */
export function clipSegment(
	start: Point,
	end: Point,
	bounds: Bounds,
): ClippedSegment | undefined {
	if (
		!Number.isFinite(start.x) ||
		!Number.isFinite(start.y) ||
		!Number.isFinite(end.x) ||
		!Number.isFinite(end.y)
	) {
		return undefined;
	}

	const dx = end.x - start.x;
	const dy = end.y - start.y;
	const spanX = clipAxis(start.x, dx, bounds.minX, bounds.maxX);
	const spanY = clipAxis(start.y, dy, bounds.minY, bounds.maxY);
	if (spanX === undefined || spanY === undefined) return undefined;

	const startT = Math.max(spanX.enter, spanY.enter);
	const endT = Math.min(spanX.exit, spanY.exit);
	if (startT > endT) return undefined;

	// Interpolation can miss the edge by a rounding error. Landing the point on
	// the edge it crossed keeps clipped ink flush with the canvas.
	const pointAt = (
		t: number,
		edgeX: number | undefined,
		edgeY: number | undefined,
	): Point => {
		if (t === 0) return start;
		if (t === 1) return end;
		return {
			x: clamp(edgeX ?? start.x + dx * t, bounds.minX, bounds.maxX),
			y: clamp(edgeY ?? start.y + dy * t, bounds.minY, bounds.maxY),
		};
	};
	return {
		start: pointAt(
			startT,
			spanX.enter === startT ? spanX.enterEdge : undefined,
			spanY.enter === startT ? spanY.enterEdge : undefined,
		),
		end: pointAt(
			endT,
			spanX.exit === endT ? spanX.exitEdge : undefined,
			spanY.exit === endT ? spanY.exitEdge : undefined,
		),
		startT,
		endT,
	};
}

function lerp(a: number, b: number, t: number): number {
	return a + (b - a) * t;
}

/** Interpolates an optional value. When only one sample has it, that value is kept. */
function lerpOptional(
	a: number | undefined,
	b: number | undefined,
	t: number,
): number | undefined {
	if (a === undefined) return b;
	if (b === undefined) return a;
	return lerp(a, b, t);
}

/**
 * The sample at position `t` between two samples. Position, time, pressure,
 * tilt and altitude are interpolated linearly. The azimuth wraps around at
 * 2π, so a linear blend between 350° and 10° would swing through 180°; it
 * takes the value of the nearer sample instead.
 */
export function interpolateSample(
	start: InkSample,
	end: InkSample,
	t: number,
): InkSample {
	const result: { -readonly [K in keyof InkSample]: InkSample[K] } = {
		x: lerp(start.x, end.x, t),
		y: lerp(start.y, end.y, t),
		time: lerp(start.time, end.time, t),
		pressure: lerp(start.pressure, end.pressure, t),
	};

	const tiltX = lerpOptional(start.tiltX, end.tiltX, t);
	const tiltY = lerpOptional(start.tiltY, end.tiltY, t);
	const altitude = lerpOptional(start.altitude, end.altitude, t);
	const azimuth =
		t < 0.5 ? (start.azimuth ?? end.azimuth) : (end.azimuth ?? start.azimuth);
	if (tiltX !== undefined) result.tiltX = tiltX;
	if (tiltY !== undefined) result.tiltY = tiltY;
	if (azimuth !== undefined) result.azimuth = azimuth;
	if (altitude !== undefined) result.altitude = altitude;
	return result;
}

/** Samples that are not cut are returned as they are, so identity is kept. */
function sampleAt(
	start: InkSample,
	end: InkSample,
	t: number,
	point: Point,
): InkSample {
	if (t === 0) return start;
	if (t === 1) return end;
	return { ...interpolateSample(start, end, t), x: point.x, y: point.y };
}

/**
 * Cuts a sequence of samples to the bounds and returns the parts that remain
 * inside as runs. A stroke that leaves and comes back yields several runs; one
 * that never touches the bounds yields none.
 *
 * Every run starts and ends exactly on the edge where the stroke crossed it.
 * Samples inside keep their original objects. Times keep the original time axis:
 * a run that starts mid-stroke does not start at zero, so whoever turns a run
 * into a stroke has to rebase its times.
 */
export function clipSamples(
	samples: readonly InkSample[],
	bounds: Bounds,
): InkSample[][] {
	const [first] = samples;
	if (first === undefined) return [];
	if (samples.length === 1) {
		return clipSegment(first, first, bounds) === undefined ? [] : [[first]];
	}

	const runs: InkSample[][] = [];
	let run: InkSample[] | undefined;
	for (let i = 1; i < samples.length; i++) {
		const from = samples[i - 1];
		const to = samples[i];
		if (from === undefined || to === undefined) continue;

		const clipped = clipSegment(from, to, bounds);
		if (clipped === undefined) {
			run = undefined;
			continue;
		}

		// An open run ends at `from`, which is inside, so the segment starts at
		// t = 0. Any other start means the stroke came in from outside.
		if (run === undefined || clipped.startT > 0) {
			run = [sampleAt(from, to, clipped.startT, clipped.start)];
			runs.push(run);
		}
		// A segment that only touches the bounds in one point adds nothing new.
		if (clipped.endT > clipped.startT) {
			run.push(sampleAt(from, to, clipped.endT, clipped.end));
		}
		if (clipped.endT < 1) run = undefined;
	}
	return runs;
}
