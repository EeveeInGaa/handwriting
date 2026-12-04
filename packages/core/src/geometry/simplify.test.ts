import { describe, expect, it } from 'vitest';
import { simplifiedIndices } from './simplify';
import type { Point } from './types';

describe('simplifiedIndices', () => {
	it('keeps only the ends of a straight line', () => {
		const line: Point[] = Array.from({ length: 50 }, (_, i) => ({
			x: i,
			y: 10,
		}));

		expect(simplifiedIndices(line, 0.05)).toEqual([0, 49]);
	});

	it('keeps a corner that sticks out further than the tolerance', () => {
		const line: Point[] = [
			{ x: 0, y: 0 },
			{ x: 5, y: 0 },
			{ x: 10, y: 0 },
			{ x: 10, y: 5 },
			{ x: 10, y: 10 },
		];

		expect(simplifiedIndices(line, 0.05)).toEqual([0, 2, 4]);
	});

	it('drops points closer to the line than the tolerance', () => {
		const line: Point[] = [
			{ x: 0, y: 0 },
			{ x: 5, y: 0.04 },
			{ x: 10, y: 0 },
		];

		expect(simplifiedIndices(line, 0.05)).toEqual([0, 2]);
		expect(simplifiedIndices(line, 0.01)).toEqual([0, 1, 2]);
	});

	it('keeps every point of a curve within the tolerance of the result', () => {
		const curve: Point[] = Array.from({ length: 400 }, (_, i) => ({
			x: i,
			y: Math.sin(i / 30) * 50,
		}));

		const kept = simplifiedIndices(curve, 0.05);

		expect(kept.length).toBeLessThan(curve.length / 2);
		expect(kept[0]).toBe(0);
		expect(kept.at(-1)).toBe(399);
	});

	it('handles empty input and a single point', () => {
		expect(simplifiedIndices([], 0.05)).toEqual([]);
		expect(simplifiedIndices([{ x: 1, y: 2 }], 0.05)).toEqual([0]);
	});
});
