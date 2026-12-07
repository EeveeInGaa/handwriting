import { boundsFromPoints } from './bounds';
import type { Bounds, Point } from './types';

/**
 * Whether a point lies inside a polygon, by the even-odd rule: a ray from the
 * point crosses the outline an odd number of times. The polygon is closed
 * implicitly from its last point back to its first. A lasso may cross itself;
 * the even-odd rule then treats an area that is looped twice as outside, as
 * drawing apps do. Fewer than three points enclose nothing.
 */
export function pointInPolygon(
	point: Point,
	polygon: readonly Point[],
): boolean {
	if (polygon.length < 3) return false;
	let inside = false;
	let previous = polygon[polygon.length - 1];
	for (const current of polygon) {
		if (previous === undefined) break;
		// Half-open test on y, so a vertex exactly at the ray's height counts once.
		if (current.y > point.y !== previous.y > point.y) {
			const crossing =
				current.x +
				((point.y - current.y) * (previous.x - current.x)) /
					(previous.y - current.y);
			if (point.x < crossing) inside = !inside;
		}
		previous = current;
	}
	return inside;
}

/** Twice the signed area of the triangle: its sign tells on which side of a→b the point c lies. */
function side(a: Point, b: Point, c: Point): number {
	return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function boxesOverlap(a: Point, b: Point, box: Bounds): boolean {
	return (
		Math.max(a.x, b.x) >= box.minX &&
		Math.min(a.x, b.x) <= box.maxX &&
		Math.max(a.y, b.y) >= box.minY &&
		Math.min(a.y, b.y) <= box.maxY
	);
}

/** Whether the segments a–b and c–d share a point. */
function segmentsMeet(a: Point, b: Point, c: Point, d: Point): boolean {
	const box = {
		minX: Math.min(c.x, d.x),
		minY: Math.min(c.y, d.y),
		maxX: Math.max(c.x, d.x),
		maxY: Math.max(c.y, d.y),
	};
	// Overlapping boxes also settle the case of two segments on one line.
	return (
		boxesOverlap(a, b, box) &&
		side(a, b, c) * side(a, b, d) <= 0 &&
		side(c, d, a) * side(c, d, b) <= 0
	);
}

/**
 * Whether the polyline touches the outline of the polygon, including the edge
 * that closes it. This finds a line that passes through the polygon without
 * having one of its points inside.
 */
export function lineMeetsOutline(
	line: readonly Point[],
	polygon: readonly Point[],
): boolean {
	const area = boundsFromPoints(polygon);
	if (area === undefined) return false;
	return line.some((end, index) => {
		const start = line[index - 1];
		if (start === undefined || !boxesOverlap(start, end, area)) return false;
		return polygon.some((corner, i) =>
			// `at(-1)` is the last corner, which the first edge starts from.
			segmentsMeet(start, end, polygon.at(i - 1) ?? corner, corner),
		);
	});
}
