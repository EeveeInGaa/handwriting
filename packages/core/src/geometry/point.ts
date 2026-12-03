import type { Point } from './types';

export function lerp(a: number, b: number, t: number): number {
	return a + (b - a) * t;
}

export function distance(a: Point, b: Point): number {
	return Math.hypot(b.x - a.x, b.y - a.y);
}

/** The point at position `t` on the way from `a` to `b`: `a` at 0, `b` at 1. */
export function pointBetween(a: Point, b: Point, t: number): Point {
	return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) };
}

/** Total length of the polyline through the points. */
export function pathLength(points: readonly Point[]): number {
	let length = 0;
	for (let i = 1; i < points.length; i++) {
		const from = points[i - 1];
		const to = points[i];
		if (from !== undefined && to !== undefined) length += distance(from, to);
	}
	return length;
}
