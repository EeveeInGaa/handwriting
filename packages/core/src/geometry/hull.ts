import type { Point } from './types';

function cross(o: Point, a: Point, b: Point): number {
	return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

/**
 * The convex hull of the points (Andrew's monotone chain), without collinear
 * points. A transform that keeps the hull inside a rectangle keeps every
 * point inside it, so the hull stands in for many points when that is tested
 * repeatedly. Fewer than three distinct points come back as they are.
 */
export function convexHull(points: readonly Point[]): Point[] {
	const sorted = [...points].sort((p, q) => p.x - q.x || p.y - q.y);
	const unique = sorted.filter(
		(point, i) =>
			i === 0 || point.x !== sorted[i - 1]?.x || point.y !== sorted[i - 1]?.y,
	);
	if (unique.length < 3) return unique;

	const half = (ordered: readonly Point[]): Point[] => {
		const chain: Point[] = [];
		for (const point of ordered) {
			while (chain.length >= 2) {
				const a = chain[chain.length - 2];
				const b = chain[chain.length - 1];
				if (a === undefined || b === undefined || cross(a, b, point) > 0) {
					break;
				}
				chain.pop();
			}
			chain.push(point);
		}
		// The last point starts the other half.
		chain.pop();
		return chain;
	};
	return [...half(unique), ...half([...unique].reverse())];
}
