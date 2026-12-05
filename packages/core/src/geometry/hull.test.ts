import { describe, expect, it } from 'vitest';
import { convexHull } from './hull';

describe('convex hull', () => {
	it('keeps the corners of a square and drops the points inside and on its edges', () => {
		const hull = convexHull([
			{ x: 0, y: 0 },
			{ x: 5, y: 0 },
			{ x: 10, y: 0 },
			{ x: 10, y: 10 },
			{ x: 5, y: 5 },
			{ x: 0, y: 10 },
		]);
		expect(hull).toHaveLength(4);
		expect(hull).toEqual(
			expect.arrayContaining([
				{ x: 0, y: 0 },
				{ x: 10, y: 0 },
				{ x: 10, y: 10 },
				{ x: 0, y: 10 },
			]),
		);
	});

	it('returns fewer than three distinct points as they are', () => {
		expect(convexHull([])).toEqual([]);
		expect(
			convexHull([
				{ x: 1, y: 1 },
				{ x: 1, y: 1 },
			]),
		).toEqual([{ x: 1, y: 1 }]);
	});

	it('reduces points on one line to its two ends', () => {
		const hull = convexHull([
			{ x: 0, y: 0 },
			{ x: 1, y: 1 },
			{ x: 2, y: 2 },
		]);
		expect(hull).toEqual([
			{ x: 0, y: 0 },
			{ x: 2, y: 2 },
		]);
	});
});
