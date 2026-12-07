import { CANVAS_SIZE } from '../model';
import type { Bounds, Point } from './types';

/** The whole canvas. Strokes are clipped to it. */
export const CANVAS_BOUNDS: Bounds = {
	minX: 0,
	minY: 0,
	maxX: CANVAS_SIZE,
	maxY: CANVAS_SIZE,
};

/** Smallest bounds around the points, or `undefined` when there are none. */
export function boundsFromPoints(points: readonly Point[]): Bounds | undefined {
	const [first, ...rest] = points;
	if (first === undefined) return undefined;

	let minX = first.x;
	let minY = first.y;
	let maxX = first.x;
	let maxY = first.y;
	for (const point of rest) {
		if (point.x < minX) minX = point.x;
		if (point.y < minY) minY = point.y;
		if (point.x > maxX) maxX = point.x;
		if (point.y > maxY) maxY = point.y;
	}
	return { minX, minY, maxX, maxY };
}

/** Grows the bounds by `amount` on every side. */
export function expandBounds(bounds: Bounds, amount: number): Bounds {
	return {
		minX: bounds.minX - amount,
		minY: bounds.minY - amount,
		maxX: bounds.maxX + amount,
		maxY: bounds.maxY + amount,
	};
}

export function unionBounds(a: Bounds, b: Bounds): Bounds {
	return {
		minX: Math.min(a.minX, b.minX),
		minY: Math.min(a.minY, b.minY),
		maxX: Math.max(a.maxX, b.maxX),
		maxY: Math.max(a.maxY, b.maxY),
	};
}

/**
 * The overlap of two bounds, or `undefined` when they do not touch. Bounds that
 * only share an edge or a corner overlap in a line or a point, not in nothing.
 */
export function intersectBounds(a: Bounds, b: Bounds): Bounds | undefined {
	const minX = Math.max(a.minX, b.minX);
	const minY = Math.max(a.minY, b.minY);
	const maxX = Math.min(a.maxX, b.maxX);
	const maxY = Math.min(a.maxY, b.maxY);
	if (minX > maxX || minY > maxY) return undefined;
	return { minX, minY, maxX, maxY };
}

export function boundsContainPoint(bounds: Bounds, point: Point): boolean {
	return (
		point.x >= bounds.minX &&
		point.x <= bounds.maxX &&
		point.y >= bounds.minY &&
		point.y <= bounds.maxY
	);
}

/** The nearest point on the canvas. */
export function clampToCanvas(point: Point): Point {
	return {
		x: Math.min(CANVAS_SIZE, Math.max(0, point.x)),
		y: Math.min(CANVAS_SIZE, Math.max(0, point.y)),
	};
}
