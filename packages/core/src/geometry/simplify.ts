import type { Point } from './types';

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
			: Math.max(
					0,
					Math.min(
						1,
						((point.x - start.x) * dx + (point.y - start.y) * dy) /
							lengthSquared,
					),
				);
	const x = start.x + t * dx - point.x;
	const y = start.y + t * dy - point.y;
	return x * x + y * y;
}

/**
 * Indices of the points that keep a polyline within `tolerance` of its shape
 * (Ramer–Douglas–Peucker): a point is dropped when it lies that close to the
 * segment between the points kept around it. The first and last point are
 * always kept, so the ends stay exact. Runs with an explicit stack, so a long
 * line cannot overflow the call stack.
 */
export function simplifiedIndices(
	points: readonly Point[],
	tolerance: number,
): number[] {
	const last = points.length - 1;
	if (last < 1) return points.length === 1 ? [0] : [];
	const keep = new Uint8Array(points.length);
	keep[0] = 1;
	keep[last] = 1;
	const toleranceSquared = tolerance * tolerance;
	const stack: number[] = [0, last];
	while (stack.length > 0) {
		const end = stack.pop() ?? 0;
		const start = stack.pop() ?? 0;
		const from = points[start];
		const to = points[end];
		if (from === undefined || to === undefined) continue;
		let farthest = -1;
		let farthestSquared = toleranceSquared;
		for (let i = start + 1; i < end; i++) {
			const point = points[i];
			if (point === undefined) continue;
			const squared = distanceToSegmentSquared(point, from, to);
			if (squared > farthestSquared) {
				farthest = i;
				farthestSquared = squared;
			}
		}
		if (farthest < 0) continue;
		keep[farthest] = 1;
		stack.push(start, farthest, farthest, end);
	}
	const indices: number[] = [];
	keep.forEach((kept, index) => {
		if (kept === 1) indices.push(index);
	});
	return indices;
}
