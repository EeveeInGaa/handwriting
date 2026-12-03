import { CANVAS_BOUNDS } from '../geometry/bounds';
import { distance, pathLength, pointBetween } from '../geometry/point';
import type { Point } from '../geometry/types';
import type { SmoothingParameters } from './smoothing';
import { smoothingParameters } from './smoothing';

/** Input closer than this to the previous input carries no direction and is skipped. */
const MIN_STEP = 0.01;

/**
 * Upper bound for points that may still move. Scribbling in place adds points
 * without adding much length, so the settle distance alone would not bound the
 * work per frame.
 */
const MAX_OPEN_POINTS = 32;

/** Length of the pieces a curve between two input points is cut into. */
const CURVE_STEP = 1;
/** Upper bound for the pieces of one curve section, so a long jump stays cheap. */
const MAX_CURVE_STEPS = 64;

/** State of the filter. It is small and flat, so a copy can run ahead for one frame. */
type FilterState = {
	/**
	 * The last three input points. The curve into `p2` needs the point after it
	 * to know its direction, so it waits for the next input.
	 */
	p0: Point | undefined;
	p1: Point | undefined;
	p2: Point | undefined;
	/** Last point handed to resampling. */
	lastDense: Point | undefined;
	lastResampled: Point | undefined;
	/** Path length since the last resampled point. */
	sinceResample: number;
	/** Latest filtered position. */
	current: Point | undefined;
};

function follow(
	state: FilterState,
	parameters: SmoothingParameters,
	target: Point,
): Point {
	const { current } = state;
	// Interpolating with 1 can be off by a rounding error; off must stay exact.
	const next =
		current === undefined || parameters.follow === 1
			? target
			: pointBetween(current, target, parameters.follow);
	state.current = next;
	return next;
}

/**
 * Resamples the dense line at a fixed path distance and runs the follow filter,
 * appending the filtered points to `out`. A fixed distance makes the result
 * independent of how densely the device reports.
 */
function resample(
	state: FilterState,
	parameters: SmoothingParameters,
	point: Point,
	out: Point[],
): void {
	const previous = state.lastDense;
	state.lastDense = point;
	if (previous === undefined || parameters.spacing === 0) {
		state.lastResampled = point;
		state.sinceResample = 0;
		out.push(follow(state, parameters, point));
		return;
	}

	let cursor = previous;
	let remaining = distance(cursor, point);
	while (state.sinceResample + remaining >= parameters.spacing) {
		const resampled = pointBetween(
			cursor,
			point,
			(parameters.spacing - state.sinceResample) / remaining,
		);
		state.lastResampled = resampled;
		state.sinceResample = 0;
		out.push(follow(state, parameters, resampled));
		cursor = resampled;
		remaining = distance(cursor, point);
	}
	state.sinceResample += remaining;
}

/** The point opposite `point` across `center`: a stand-in for a missing neighbour at an end. */
function mirror(point: Point, center: Point): Point {
	return { x: 2 * center.x - point.x, y: 2 * center.y - point.y };
}

/**
 * A point on the centripetal Catmull-Rom curve from `p1` to `p2`, at `u` from 0
 * to 1 (Barry and Goldman's form). The knots grow with the square root of the
 * distances, which keeps the curve free of loops and cusps when short and long
 * sections follow each other.
 */
function curvePoint(
	p0: Point,
	p1: Point,
	p2: Point,
	p3: Point,
	u: number,
): Point {
	const t1 = Math.sqrt(distance(p0, p1));
	const t2 = t1 + Math.sqrt(distance(p1, p2));
	const t3 = t2 + Math.sqrt(distance(p2, p3));
	const t = t1 + (t2 - t1) * u;
	const a1 = pointBetween(p0, p1, t / t1);
	const a2 = pointBetween(p1, p2, (t - t1) / (t2 - t1));
	const a3 = pointBetween(p2, p3, (t - t2) / (t3 - t2));
	const b1 = pointBetween(a1, a2, t / t2);
	const b2 = pointBetween(a2, a3, (t - t1) / (t3 - t1));
	return pointBetween(b1, b2, (t - t1) / (t2 - t1));
}

/**
 * Hands the curve from `p1` to `p2` to resampling, cut into short pieces. It
 * passes through both input points and ends exactly on `p2`. Between them a
 * curve may bulge slightly past its input points, as a round shape must; only
 * the canvas limits it, so a line along the edge never leaves the canvas.
 */
function feedCurve(
	state: FilterState,
	parameters: SmoothingParameters,
	[p0, p1, p2, p3]: readonly [Point, Point, Point, Point],
	out: Point[],
): void {
	const steps = Math.min(
		MAX_CURVE_STEPS,
		Math.max(1, Math.ceil(distance(p1, p2) / CURVE_STEP)),
	);
	for (let step = 1; step < steps; step++) {
		const point = curvePoint(p0, p1, p2, p3, step / steps);
		resample(
			state,
			parameters,
			{
				x: clamp(point.x, CANVAS_BOUNDS.minX, CANVAS_BOUNDS.maxX),
				y: clamp(point.y, CANVAS_BOUNDS.minY, CANVAS_BOUNDS.maxY),
			},
			out,
		);
	}
	resample(state, parameters, p2, out);
}

/**
 * Feeds one input point through cleaning, curve interpolation, resampling and
 * the follow filter, and appends the filtered points it produces to `out`.
 * The curve into the newest point is still unknown, so it is not fed yet:
 * `feedPending` adds it with an assumed direction.
 */
function feed(
	state: FilterState,
	parameters: SmoothingParameters,
	point: Point,
	out: Point[],
): void {
	if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
	const input: Point = { x: point.x, y: point.y };
	const { p0, p1, p2 } = state;
	if (p2 !== undefined && distance(p2, input) < MIN_STEP) return;

	if (p2 === undefined) {
		state.p2 = input;
		resample(state, parameters, input, out);
		return;
	}
	if (p1 !== undefined) {
		feedCurve(state, parameters, [p0 ?? mirror(p2, p1), p1, p2, input], out);
	}
	state.p0 = p1;
	state.p1 = p2;
	state.p2 = input;
}

/**
 * Feeds the curve into the newest input point, assuming the line goes on in a
 * straight direction. Used on a copy of the state: the real curve follows once
 * the next point is known.
 */
function feedPending(
	state: FilterState,
	parameters: SmoothingParameters,
	out: Point[],
): void {
	const { p0, p1, p2 } = state;
	if (p1 === undefined || p2 === undefined) return;
	feedCurve(
		state,
		parameters,
		[p0 ?? mirror(p2, p1), p1, p2, mirror(p1, p2)],
		out,
	);
}

function clamp(value: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, value));
}

/**
 * Builds the smoothed centerline of one stroke while it is drawn.
 *
 * Between two input points the line follows a curve through both, so sparse
 * input from fast movement shows no corners that were never drawn. The curve
 * into the newest point depends on the point after it; until that arrives,
 * the tail shows it with an assumed straight continuation.
 *
 * The follow filter only looks back, so a filtered point never changes once it
 * exists. Only the end of the line moves: the pending curve, and the bend back
 * onto the last input point over the settle distance. Points further back than
 * that are frozen and never touched again. Each frame therefore costs the same,
 * however long the stroke already is.
 */
export type CenterlineBuilder = {
	/**
	 * Points that will never change. The same array every time; it only grows,
	 * so a renderer can draw just the points added since its last frame.
	 */
	readonly frozen: readonly Point[];
	/** Adds a stored input point. */
	append(point: Point): void;
	/**
	 * The part of the line that may still change, starting with the last frozen
	 * point so it connects without a gap. `predicted` points extend it for this
	 * call only and never become part of the line.
	 */
	tail(predicted?: readonly Point[]): readonly Point[];
	/** The whole line: the frozen points followed by the tail. */
	points(): readonly Point[];
};

export function createCenterlineBuilder(smoothing: number): CenterlineBuilder {
	const parameters = smoothingParameters(smoothing);
	const state: FilterState = {
		p0: undefined,
		p1: undefined,
		p2: undefined,
		lastDense: undefined,
		lastResampled: undefined,
		sinceResample: 0,
		current: undefined,
	};
	const frozen: Point[] = [];
	const open: Point[] = [];

	// Bounds of every filtered point. The end correction stays inside them, so
	// settling the end never pushes the line past where it already goes.
	let minX = Number.POSITIVE_INFINITY;
	let minY = Number.POSITIVE_INFINITY;
	let maxX = Number.NEGATIVE_INFINITY;
	let maxY = Number.NEGATIVE_INFINITY;

	function freezeSettled(): void {
		let openLength = pathLength(open);
		for (;;) {
			const [first, second] = open;
			if (first === undefined) return;
			if (
				open.length <= MAX_OPEN_POINTS &&
				openLength < parameters.settleDistance
			) {
				return;
			}
			if (second !== undefined) openLength -= distance(first, second);
			frozen.push(first);
			open.shift();
		}
	}

	function tail(predicted: readonly Point[] = []): readonly Point[] {
		// A prediction extends a line; it never starts one.
		if (state.p2 === undefined) return [];
		// The copy runs ahead for this call only: predictions and the curve into
		// the newest point change again with the next input.
		const probe = { ...state };
		const points = [...open];
		for (const point of predicted) feed(probe, parameters, point, points);
		feedPending(probe, parameters, points);
		const end = probe.p2;
		const lastFrozen = frozen.at(-1);
		const head = lastFrozen === undefined ? [] : [lastFrozen];
		if (end === undefined) return head;

		// Where the filter has not caught up with the input yet, preview where it is heading.
		if (
			probe.current !== undefined &&
			probe.lastResampled !== undefined &&
			distance(probe.lastResampled, end) >= MIN_STEP
		) {
			points.push(
				parameters.follow === 1
					? end
					: pointBetween(probe.current, end, parameters.follow),
			);
		}

		const last = points.at(-1);
		if (last === undefined) return head;
		const offsetX = end.x - last.x;
		const offsetY = end.y - last.y;
		if (offsetX !== 0 || offsetY !== 0) {
			let envelopeMinX = Math.min(minX, end.x);
			let envelopeMinY = Math.min(minY, end.y);
			let envelopeMaxX = Math.max(maxX, end.x);
			let envelopeMaxY = Math.max(maxY, end.y);
			for (const point of points.slice(open.length)) {
				envelopeMinX = Math.min(envelopeMinX, point.x);
				envelopeMinY = Math.min(envelopeMinY, point.y);
				envelopeMaxX = Math.max(envelopeMaxX, point.x);
				envelopeMaxY = Math.max(envelopeMaxY, point.y);
			}

			// The very first point is where the pen touched down; it never moves.
			const firstMovable = frozen.length === 0 ? 1 : 0;
			let travelled = 0;
			let later = last;
			for (let i = points.length - 1; i >= firstMovable; i--) {
				const point = points[i];
				if (point === undefined) break;
				travelled += distance(point, later);
				later = point;
				const reach =
					parameters.settleDistance > 0
						? Math.max(0, 1 - travelled / parameters.settleDistance)
						: 0;
				const weight = reach * reach;
				if (weight === 0) break;
				points[i] = {
					x: clamp(point.x + offsetX * weight, envelopeMinX, envelopeMaxX),
					y: clamp(point.y + offsetY * weight, envelopeMinY, envelopeMaxY),
				};
			}
		}
		// Ends exactly on the input, also where the weight above would round.
		points[points.length - 1] = end;
		return [...head, ...points];
	}

	return {
		frozen,

		append(point) {
			const before = open.length;
			feed(state, parameters, point, open);
			if (open.length === before) return;
			for (const added of open.slice(before)) {
				minX = Math.min(minX, added.x);
				minY = Math.min(minY, added.y);
				maxX = Math.max(maxX, added.x);
				maxY = Math.max(maxY, added.y);
			}
			freezeSettled();
		},

		tail,

		points() {
			const moving = tail();
			return [...frozen, ...moving.slice(frozen.length > 0 ? 1 : 0)];
		},
	};
}
