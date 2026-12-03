import { describe, expect, it } from 'vitest';
import { STYLE, stroke } from './fixtures';
import type { InkSample, Stroke } from './model';
import { getStrokeBounds } from './stroke-bounds';

function strokeThrough(points: [number, number][], width: number): Stroke {
	const samples: InkSample[] = points.map(([x, y], i) => ({
		x,
		y,
		time: i,
		pressure: 0.5,
	}));
	return {
		type: 'stroke',
		id: 'a',
		samples,
		style: { ...STYLE, width },
	};
}

describe('getStrokeBounds', () => {
	it('wraps the samples and adds half the stroke width on every side', () => {
		const wide = strokeThrough(
			[
				[100, 200],
				[300, 150],
			],
			10,
		);

		expect(getStrokeBounds(wide)).toEqual({
			minX: 95,
			minY: 145,
			maxX: 305,
			maxY: 205,
		});
	});

	it('covers a curve that bulges past its samples', () => {
		const arc: Stroke = {
			...strokeThrough(
				[
					[400, 500],
					[480, 420],
					[520, 420],
					[600, 500],
				],
				4,
			),
			style: { ...STYLE, width: 4, smoothing: 0 },
		};

		expect(getStrokeBounds(arc)?.minY).toBeLessThan(420 - 2);
	});

	it('gives a single sample the size of its cap', () => {
		expect(getStrokeBounds(strokeThrough([[50, 60]], 8))).toEqual({
			minX: 46,
			minY: 56,
			maxX: 54,
			maxY: 64,
		});
	});

	it('returns the same object on the second call', () => {
		const first = stroke('a', 4);

		expect(getStrokeBounds(first)).toBe(getStrokeBounds(first));
	});

	it('computes fresh bounds for a changed stroke and leaves the old one alone', () => {
		const original = strokeThrough([[10, 10]], 4);
		const moved: Stroke = {
			...original,
			samples: [{ x: 500, y: 600, time: 0, pressure: 0.5 }],
		};

		const before = getStrokeBounds(original);
		const after = getStrokeBounds(moved);

		expect(after).toEqual({ minX: 498, minY: 598, maxX: 502, maxY: 602 });
		expect(getStrokeBounds(original)).toBe(before);
		expect(before).toEqual({ minX: 8, minY: 8, maxX: 12, maxY: 12 });
	});

	it('has no bounds for a stroke without samples', () => {
		expect(getStrokeBounds({ ...stroke('a'), samples: [] })).toBeUndefined();
	});
});
