import { describe, expect, it } from 'vitest';
import { distance, lerp, pathLength, pointBetween } from './point';

describe('point helpers', () => {
	it('interpolates numbers and points', () => {
		expect(lerp(10, 20, 0.25)).toBe(12.5);
		expect(pointBetween({ x: 0, y: 10 }, { x: 8, y: 30 }, 0.5)).toEqual({
			x: 4,
			y: 20,
		});
	});

	it('measures straight distances', () => {
		expect(distance({ x: 1, y: 1 }, { x: 4, y: 5 })).toBe(5);
	});

	it('adds up the length of a polyline', () => {
		const points = [
			{ x: 0, y: 0 },
			{ x: 3, y: 4 },
			{ x: 3, y: 10 },
		];

		expect(pathLength(points)).toBe(11);
		expect(pathLength(points.slice(0, 1))).toBe(0);
		expect(pathLength([])).toBe(0);
	});
});
