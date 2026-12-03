import { describe, expect, it } from 'vitest';
import { getCenterline } from './centerline';
import { STYLE } from './fixtures';
import { boundsContainPoint } from './geometry/bounds';
import type { InkSample, Stroke } from './model';
import { getStrokeBounds } from './stroke-bounds';

function curvedStroke(smoothing: number): Stroke {
	const samples: InkSample[] = Array.from({ length: 80 }, (_, i) => ({
		x: 200 + i * 6,
		y: 300 + Math.sin(i * 0.15) * 50 + Math.sin(i * 2.1) * 2,
		time: i * 4,
		pressure: 0.5,
	}));
	return { type: 'stroke', id: 'a', samples, style: { ...STYLE, smoothing } };
}

describe('getCenterline', () => {
	it('returns the same object on the second call', () => {
		const stroke = curvedStroke(0.4);

		expect(getCenterline(stroke)).toBe(getCenterline(stroke));
	});

	it('passes through every sample when the stroke has smoothing off', () => {
		const stroke = curvedStroke(0);
		const line = getCenterline(stroke);

		for (const { x, y } of stroke.samples)
			expect(line).toContainEqual({ x, y });
	});

	it('smooths by the amount in the stroke style', () => {
		const off = getCenterline(curvedStroke(0));
		const strong = getCenterline(curvedStroke(1));

		expect(strong).not.toEqual(off);
		expect(strong[0]).toEqual(off[0]);
		expect(strong.at(-1)).toEqual(off.at(-1));
	});

	it('computes a fresh line for a changed stroke and leaves the old one alone', () => {
		const original = curvedStroke(0.4);
		const before = getCenterline(original);
		const restyled: Stroke = {
			...original,
			style: { ...original.style, smoothing: 0 },
		};

		expect(getCenterline(restyled)).not.toEqual(before);
		expect(getCenterline(original)).toBe(before);
	});

	it('stays inside the stroke bounds', () => {
		const stroke = curvedStroke(1);
		const bounds = getStrokeBounds(stroke);

		expect(bounds).toBeDefined();
		for (const point of getCenterline(stroke)) {
			expect(bounds && boundsContainPoint(bounds, point)).toBe(true);
		}
	});

	it('gives a dot for a stroke with a single sample', () => {
		const stroke: Stroke = {
			...curvedStroke(0.7),
			samples: [{ x: 12, y: 34, time: 0, pressure: 0.5 }],
		};

		expect(getCenterline(stroke)).toEqual([{ x: 12, y: 34 }]);
	});
});
