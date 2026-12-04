import type { Point } from './types';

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
