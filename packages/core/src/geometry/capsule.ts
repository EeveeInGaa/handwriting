import type { Bounds, Point } from './types';

/**
 * Every point within `radius` of the segment from `start` to `end`: the area a
 * round tip sweeps when it moves along the segment. Equal ends give a disc.
 */
export type Capsule = {
	readonly start: Point;
	readonly end: Point;
	readonly radius: number;
};

/** A range of positions along a segment: 0 at its start, 1 at its end. */
export type Span = {
	readonly from: number;
	readonly to: number;
};

export function capsuleBounds(capsule: Capsule): Bounds {
	const { start, end, radius } = capsule;
	return {
		minX: Math.min(start.x, end.x) - radius,
		minY: Math.min(start.y, end.y) - radius,
		maxX: Math.max(start.x, end.x) + radius,
		maxY: Math.max(start.y, end.y) + radius,
	};
}

/** Squared distance from a point to the closest point of a segment. */
function distanceToSegmentSquared(
	point: Point,
	start: Point,
	end: Point,
): number {
	const dx = end.x - start.x;
	const dy = end.y - start.y;
	const lengthSquared = dx * dx + dy * dy;
	const t =
		lengthSquared === 0
			? 0
			: Math.min(
					1,
					Math.max(
						0,
						((point.x - start.x) * dx + (point.y - start.y) * dy) /
							lengthSquared,
					),
				);
	const x = start.x + dx * t - point.x;
	const y = start.y + dy * t - point.y;
	return x * x + y * y;
}

/** Where the line `origin + t · delta` lies inside a disc. `delta` is not zero. */
function discSpan(
	origin: Point,
	delta: Point,
	center: Point,
	radius: number,
): Span | undefined {
	const fx = origin.x - center.x;
	const fy = origin.y - center.y;
	const a = delta.x * delta.x + delta.y * delta.y;
	const b = 2 * (fx * delta.x + fy * delta.y);
	const c = fx * fx + fy * fy - radius * radius;
	const discriminant = b * b - 4 * a * c;
	if (discriminant < 0) return undefined;
	const root = Math.sqrt(discriminant);
	return { from: (-b - root) / (2 * a), to: (-b + root) / (2 * a) };
}

/** Where `value + t · rate` stays between `min` and `max`. */
function slabSpan(
	value: number,
	rate: number,
	min: number,
	max: number,
): Span | undefined {
	if (rate === 0) {
		return value >= min && value <= max
			? { from: Number.NEGATIVE_INFINITY, to: Number.POSITIVE_INFINITY }
			: undefined;
	}
	const atMin = (min - value) / rate;
	const atMax = (max - value) / rate;
	return { from: Math.min(atMin, atMax), to: Math.max(atMin, atMax) };
}

/**
 * Where the line lies inside the rectangle between the two discs: along the
 * capsule axis between its ends, and across it within the radius.
 */
function bodySpan(
	origin: Point,
	delta: Point,
	capsule: Capsule,
): Span | undefined {
	const { start, end, radius } = capsule;
	const length = Math.hypot(end.x - start.x, end.y - start.y);
	if (length === 0) return undefined;
	const ux = (end.x - start.x) / length;
	const uy = (end.y - start.y) / length;
	const ox = origin.x - start.x;
	const oy = origin.y - start.y;

	const along = slabSpan(
		ox * ux + oy * uy,
		delta.x * ux + delta.y * uy,
		0,
		length,
	);
	const across = slabSpan(
		ox * -uy + oy * ux,
		delta.x * -uy + delta.y * ux,
		-radius,
		radius,
	);
	if (along === undefined || across === undefined) return undefined;
	const from = Math.max(along.from, across.from);
	const to = Math.min(along.to, across.to);
	return from <= to ? { from, to } : undefined;
}

/**
 * The part of the segment from `start` to `end` that lies inside the capsule,
 * or `undefined` when they do not meet. Touching counts as inside.
 *
 * A capsule is convex, so a segment enters it at most once and the inside
 * part is one span. The capsule is the union of its two end discs and the
 * rectangle between them; the span is the hull of the three exact spans.
 */
export function segmentInCapsule(
	start: Point,
	end: Point,
	capsule: Capsule,
): Span | undefined {
	const delta = { x: end.x - start.x, y: end.y - start.y };
	if (delta.x === 0 && delta.y === 0) {
		return distanceToSegmentSquared(start, capsule.start, capsule.end) <=
			capsule.radius * capsule.radius
			? { from: 0, to: 1 }
			: undefined;
	}

	let from = Number.POSITIVE_INFINITY;
	let to = Number.NEGATIVE_INFINITY;
	for (const span of [
		discSpan(start, delta, capsule.start, capsule.radius),
		discSpan(start, delta, capsule.end, capsule.radius),
		bodySpan(start, delta, capsule),
	]) {
		if (span === undefined) continue;
		from = Math.min(from, span.from);
		to = Math.max(to, span.to);
	}
	from = Math.max(0, from);
	to = Math.min(1, to);
	return from <= to ? { from, to } : undefined;
}

/**
 * The capsules a round tip sweeps along a path. A path of one point is a
 * single disc; an empty path sweeps nothing.
 */
export function capsulesAlong(
	path: readonly Point[],
	radius: number,
): Capsule[] {
	const [first] = path;
	if (first === undefined) return [];
	if (path.length === 1) return [{ start: first, end: first, radius }];
	const capsules: Capsule[] = [];
	for (let i = 1; i < path.length; i++) {
		const start = path[i - 1];
		const end = path[i];
		if (start !== undefined && end !== undefined) {
			capsules.push({ start, end, radius });
		}
	}
	return capsules;
}
