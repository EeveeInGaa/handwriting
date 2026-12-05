import { CANVAS_SIZE, PAPER_SPACING } from '@handwriting/core';
import { describe, expect, it } from 'vitest';
import { createRecordingContext } from './fake-context';
import type { PaperStyle } from './paper';
import { drawPaper } from './paper';

const view = { size: 2048, pixelsPerUnit: 2, origin: { x: 0, y: 0 }, zoom: 1 };
const innerLines = CANVAS_SIZE / PAPER_SPACING - 1;

function style(change: Partial<PaperStyle> = {}): PaperStyle {
	return {
		pattern: 'blank',
		color: '#fdfcf9',
		patternColor: '#1f1f2429',
		lineWidth: 2,
		...change,
	};
}

function count(calls: readonly string[], name: string): number {
	return calls.filter((call) => call.startsWith(`${name}(`)).length;
}

describe('drawPaper', () => {
	it('fills the whole buffer with the paper color and draws nothing else on blank paper', () => {
		const context = createRecordingContext();

		drawPaper(context, view, style());

		expect(context.calls).toEqual([
			'setTransform(1,0,0,1,0,0)',
			'fillRect(0,0,2048,2048)',
		]);
		expect(context.fillStyle).toBe('#fdfcf9');
	});

	it('rules one horizontal line per spacing, all in one stroke', () => {
		const context = createRecordingContext();

		drawPaper(context, view, style({ pattern: 'lines' }));

		expect(count(context.calls, 'moveTo')).toBe(innerLines);
		expect(count(context.calls, 'stroke')).toBe(1);
		expect(context.calls).toContain('moveTo(0,64)');
		expect(context.calls).toContain('lineTo(2048,64)');
		expect(context.strokeStyle).toBe('#1f1f2429');
		expect(context.lineWidth).toBe(2);
	});

	it('draws a square grid as horizontal and vertical lines in one stroke', () => {
		const context = createRecordingContext();

		drawPaper(context, view, style({ pattern: 'squares' }));

		expect(count(context.calls, 'moveTo')).toBe(2 * innerLines);
		expect(context.calls).toContain('moveTo(64,0)');
		expect(count(context.calls, 'stroke')).toBe(1);
	});

	it('puts a dot on every grid crossing, all in one fill', () => {
		const context = createRecordingContext();

		drawPaper(context, view, style({ pattern: 'dots' }));

		expect(count(context.calls, 'arc')).toBe(innerLines * innerLines);
		expect(count(context.calls, 'fill')).toBe(1);
		expect(context.calls).toContain('arc(64,64,2.5,0,6.283185307179586)');
	});

	it('centers lines of odd width on a pixel, so they stay sharp', () => {
		const context = createRecordingContext();

		drawPaper(context, view, style({ pattern: 'lines', lineWidth: 1 }));

		expect(context.calls).toContain('moveTo(0,64.5)');
	});

	it('rounds line positions to whole device pixels at any scale', () => {
		const context = createRecordingContext();

		drawPaper(
			context,
			{
				size: 1000,
				pixelsPerUnit: 1000 / CANVAS_SIZE,
				origin: { x: 0, y: 0 },
				zoom: 1,
			},
			style({ pattern: 'lines' }),
		);

		const ys = context.calls
			.filter((call) => call.startsWith('moveTo('))
			.map((call) => Number(call.slice('moveTo(0,'.length, -1)));
		expect(ys.every(Number.isInteger)).toBe(true);
	});

	it('zoomed in, draws only the lines the view shows, shifted by its origin', () => {
		const context = createRecordingContext();

		// 256 × 256 units from (100, 300), four pixels per unit.
		drawPaper(
			context,
			{ size: 1024, pixelsPerUnit: 4, origin: { x: 100, y: 300 }, zoom: 4 },
			style({ pattern: 'squares' }),
		);

		const moves = context.calls.filter((call) => call.startsWith('moveTo('));
		// Rows at 320 … 544 and columns at 128 … 352: eight of each.
		expect(moves).toHaveLength(16);
		expect(moves).toContain('moveTo(0,80)');
		expect(moves).toContain('moveTo(112,0)');
	});
});
