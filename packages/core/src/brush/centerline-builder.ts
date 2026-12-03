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

/** State of the resampling filter. It is small, so a prediction can run on a copy. */
type FilterState = {
	lastInput: Point | undefined;
	lastResampled: Point | undefined;
	/** Path length of the input since the last resampled point. */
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
 * Feeds one input point through cleaning, resampling and the follow filter, and
 * appends the filtered points it produces to `out`. Resampling at a fixed path
 * distance makes the result independent of how densely the device reports.
 */
function feed(
	state: FilterState,
	parameters: SmoothingParameters,
	point: Point,
	out: Point[],
): void {
	if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
	const input: Point = { x: point.x, y: point.y };
	const previous = state.lastInput;
	if (previous !== undefined && distance(previous, input) < MIN_STEP) return;
	state.lastInput = input;

	if (previous === undefined || parameters.spacing === 0) {
		state.lastResampled = input;
		state.sinceResample = 0;
		out.push(follow(state, parameters, input));
		return;
	}

	let cursor = previous;
	let remaining = distance(cursor, input);
	while (state.sinceResample + remaining >= parameters.spacing) {
		const resampled = pointBetween(
			cursor,
			input,
			(parameters.spacing - state.sinceResample) / remaining,
		);
		state.lastResampled = resampled;
		state.sinceResample = 0;
		out.push(follow(state, parameters, resampled));
		cursor = resampled;
		remaining = distance(cursor, input);
	}
	state.sinceResample += remaining;
}

function clamp(value: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, value));
}

/**
 * Builds the smoothed centerline of one stroke while it is drawn.
 *
 * The follow filter only looks back, so a filtered point never changes once it
 * exists. Only the end of the line moves: it is bent back onto the last input
 * point over the settle distance. Points further back than that are frozen and
 * never touched again. Each frame therefore costs the same, however long the
 * stroke already is.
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
		lastInput: undefined,
		lastResampled: undefined,
		sinceResample: 0,
		current: undefined,
	};
	const frozen: Point[] = [];
	const open: Point[] = [];

	// Bounds of every filtered point. The end correction stays inside them, so
	// the line never leaves the area the input covered.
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
		if (state.lastInput === undefined) return [];
		let probe = state;
		const points = [...open];
		if (predicted.length > 0) {
			probe = { ...state };
			for (const point of predicted) feed(probe, parameters, point, points);
		}
		const end = probe.lastInput;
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
