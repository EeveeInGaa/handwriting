import { describe, expect, it } from 'vitest';
import { pointInPolygon } from './polygon';

const SQUARE = [
	{ x: 0, y: 0 },
	{ x: 10, y: 0 },
	{ x: 10, y: 10 },
	{ x: 0, y: 10 },
];

describe('pointInPolygon', () => {
	it('finds points inside and outside a square', () => {
		expect(pointInPolygon({ x: 5, y: 5 }, SQUARE)).toBe(true);
		expect(pointInPolygon({ x: 15, y: 5 }, SQUARE)).toBe(false);
		expect(pointInPolygon({ x: 5, y: -1 }, SQUARE)).toBe(false);
	});

	it('closes the outline from the last point back to the first', () => {
		const open = [
			{ x: 0, y: 0 },
			{ x: 10, y: 0 },
			{ x: 10, y: 10 },
		];
		expect(pointInPolygon({ x: 8, y: 2 }, open)).toBe(true);
		expect(pointInPolygon({ x: 2, y: 8 }, open)).toBe(false);
	});

	it('counts a ray through a vertex once', () => {
		const diamond = [
			{ x: 5, y: 0 },
			{ x: 10, y: 5 },
			{ x: 5, y: 10 },
			{ x: 0, y: 5 },
		];
		expect(pointInPolygon({ x: 5, y: 5 }, diamond)).toBe(true);
		expect(pointInPolygon({ x: -1, y: 5 }, diamond)).toBe(false);
	});

	it('handles an outline that crosses itself', () => {
		// A bow tie: two triangles meeting in the middle, open at top and bottom.
		const eight = [
			{ x: 0, y: 0 },
			{ x: 10, y: 10 },
			{ x: 10, y: 0 },
			{ x: 0, y: 10 },
		];
		expect(pointInPolygon({ x: 8, y: 5 }, eight)).toBe(true);
		expect(pointInPolygon({ x: 5, y: 2 }, eight)).toBe(false);
	});

	it('encloses nothing with fewer than three points', () => {
		expect(pointInPolygon({ x: 0, y: 0 }, [])).toBe(false);
		expect(
			pointInPolygon({ x: 1, y: 0 }, [
				{ x: 0, y: 0 },
				{ x: 2, y: 0 },
			]),
		).toBe(false);
	});
});
