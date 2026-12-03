import { describe, expect, it } from 'vitest';
import { CANVAS_SIZE } from '../model';
import {
	boundsContainPoint,
	boundsFromPoints,
	CANVAS_BOUNDS,
	expandBounds,
	intersectBounds,
	unionBounds,
} from './bounds';
import type { Bounds } from './types';

const SQUARE: Bounds = { minX: 10, minY: 20, maxX: 30, maxY: 40 };

describe('CANVAS_BOUNDS', () => {
	it('covers the whole canvas from the origin', () => {
		expect(CANVAS_BOUNDS).toEqual({
			minX: 0,
			minY: 0,
			maxX: CANVAS_SIZE,
			maxY: CANVAS_SIZE,
		});
	});
});

describe('boundsFromPoints', () => {
	it('wraps the points tightly, whatever their order', () => {
		const bounds = boundsFromPoints([
			{ x: 5, y: -2 },
			{ x: -3, y: 8 },
			{ x: 1, y: 1 },
		]);

		expect(bounds).toEqual({ minX: -3, minY: -2, maxX: 5, maxY: 8 });
	});

	it('gives a single point bounds of zero size', () => {
		expect(boundsFromPoints([{ x: 7, y: 9 }])).toEqual({
			minX: 7,
			minY: 9,
			maxX: 7,
			maxY: 9,
		});
	});

	it('has no bounds for no points', () => {
		expect(boundsFromPoints([])).toBeUndefined();
	});
});

describe('expandBounds', () => {
	it('grows every side by the amount', () => {
		expect(expandBounds(SQUARE, 2)).toEqual({
			minX: 8,
			minY: 18,
			maxX: 32,
			maxY: 42,
		});
	});
});

describe('unionBounds', () => {
	it('covers both bounds', () => {
		const other: Bounds = { minX: 25, minY: -5, maxX: 50, maxY: 10 };

		expect(unionBounds(SQUARE, other)).toEqual({
			minX: 10,
			minY: -5,
			maxX: 50,
			maxY: 40,
		});
	});
});

describe('intersectBounds', () => {
	it('returns the overlap of overlapping bounds', () => {
		const other: Bounds = { minX: 20, minY: 30, maxX: 60, maxY: 60 };

		expect(intersectBounds(SQUARE, other)).toEqual({
			minX: 20,
			minY: 30,
			maxX: 30,
			maxY: 40,
		});
	});

	it('returns the inner bounds when one contains the other', () => {
		const inner: Bounds = { minX: 12, minY: 22, maxX: 14, maxY: 24 };

		expect(intersectBounds(SQUARE, inner)).toEqual(inner);
	});

	it('treats bounds that share only an edge as touching', () => {
		const neighbour: Bounds = { minX: 30, minY: 20, maxX: 50, maxY: 40 };

		expect(intersectBounds(SQUARE, neighbour)).toEqual({
			minX: 30,
			minY: 20,
			maxX: 30,
			maxY: 40,
		});
	});

	it('treats bounds that share only a corner as touching in one point', () => {
		const diagonal: Bounds = { minX: 30, minY: 40, maxX: 50, maxY: 60 };

		expect(intersectBounds(SQUARE, diagonal)).toEqual({
			minX: 30,
			minY: 40,
			maxX: 30,
			maxY: 40,
		});
	});

	it('returns nothing for separate bounds', () => {
		const apart: Bounds = { minX: 31, minY: 0, maxX: 50, maxY: 100 };

		expect(intersectBounds(SQUARE, apart)).toBeUndefined();
	});
});

describe('boundsContainPoint', () => {
	it('includes inner points and every edge and corner', () => {
		expect(boundsContainPoint(SQUARE, { x: 20, y: 30 })).toBe(true);
		expect(boundsContainPoint(SQUARE, { x: 10, y: 30 })).toBe(true);
		expect(boundsContainPoint(SQUARE, { x: 30, y: 30 })).toBe(true);
		expect(boundsContainPoint(SQUARE, { x: 10, y: 20 })).toBe(true);
		expect(boundsContainPoint(SQUARE, { x: 30, y: 40 })).toBe(true);
	});

	it('excludes points just outside', () => {
		expect(boundsContainPoint(SQUARE, { x: 9.999, y: 30 })).toBe(false);
		expect(boundsContainPoint(SQUARE, { x: 20, y: 40.001 })).toBe(false);
	});
});
