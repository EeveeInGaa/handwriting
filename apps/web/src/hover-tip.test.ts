import type { StrokeStyle } from '@handwriting/core';
import { describe, expect, it } from 'vitest';
import { hoverTip } from './hover-tip';

const pen: StrokeStyle = {
	color: '#d03119',
	width: 14,
	opacity: 0.5,
	smoothing: 0.2,
};
const eraser = { mode: 'whole', size: 32 } as const;
const center = { x: 100, y: 200 };

describe('hoverTip', () => {
	it('shows the pen tip in its color, opacity and width', () => {
		const tip = hoverTip('pen', pen, eraser, center, 2);

		expect(tip?.center).toEqual(center);
		expect(tip?.ink).toEqual({ radius: 7, color: '#d03119', opacity: 0.5 });
		// A small gap of 1.5 screen points keeps the outline off the ink.
		expect(tip?.outline).toBe(10);
	});

	it('keeps the outline of a fine pen large enough to find', () => {
		const tip = hoverTip('pen', { ...pen, width: 2 }, eraser, center, 1);

		expect(tip?.ink?.radius).toBe(1);
		expect(tip?.outline).toBe(4);
	});

	it('shows the eraser as the outline it erases with, at the current zoom', () => {
		const tip = hoverTip('eraser', pen, eraser, center, 0.5);

		expect(tip).toEqual({ center, outline: 8 });
	});

	it('shows no tip for the selection tool, which keeps the system cursor', () => {
		expect(hoverTip('select', pen, eraser, center, 1)).toBeUndefined();
	});
});
