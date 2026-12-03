import type { InkDocument, InkSample, Stroke } from '@handwriting/core';
import { describe, expect, it } from 'vitest';
import { createRecordingContext } from './fake-context';
import { drawStaticLayer } from './static-layer';

function stroke(
	id: string,
	samples: readonly Pick<InkSample, 'x' | 'y'>[],
	opacity = 1,
): Stroke {
	return {
		type: 'stroke',
		id,
		samples: samples.map((point, index) => ({
			...point,
			time: index * 10,
			pressure: 0.5,
		})),
		style: { color: '#223344', width: 6, opacity, smoothing: 0 },
	};
}

function documentWith(...elements: Stroke[]): InkDocument {
	return { version: 1, createdAt: 0, updatedAt: 0, elements };
}

describe('drawStaticLayer', () => {
	const view = { size: 512, pixelsPerUnit: 0.5 };

	it('fills the whole buffer with the paper color', () => {
		const context = createRecordingContext();

		drawStaticLayer(context, view, documentWith(), { paper: '#fafafa' });

		expect(context.calls).toEqual([
			'setTransform(1,0,0,1,0,0)',
			'fillRect(0,0,512,512)',
			'setTransform(0.5,0,0,0.5,0,0)',
		]);
		expect(context.fillStyle).toBe('#fafafa');
	});

	it('strokes every element along its centerline in document units', () => {
		const context = createRecordingContext();

		drawStaticLayer(
			context,
			view,
			documentWith(
				stroke('a', [
					{ x: 10, y: 10 },
					{ x: 30, y: 10 },
				]),
			),
			{ paper: '#fafafa' },
		);

		expect(context.calls).toContain('moveTo(10,10)');
		expect(context.calls).toContain('lineTo(30,10)');
		expect(context.calls).toContain('stroke()');
		expect(context.strokeStyle).toBe('#223344');
		expect(context.lineWidth).toBe(6);
	});

	it('applies the opacity of each stroke and resets it afterwards', () => {
		const context = createRecordingContext();
		const alphas: number[] = [];
		const record = context.stroke;
		context.stroke = () => {
			alphas.push(context.globalAlpha);
			record();
		};

		drawStaticLayer(
			context,
			view,
			documentWith(
				stroke(
					'a',
					[
						{ x: 0, y: 0 },
						{ x: 5, y: 5 },
					],
					0.4,
				),
				stroke('b', [
					{ x: 0, y: 0 },
					{ x: 5, y: 5 },
				]),
			),
			{ paper: '#fafafa' },
		);

		expect(alphas).toEqual([0.4, 1]);
		expect(context.globalAlpha).toBe(1);
	});

	it('draws a stroke of one sample as a dot', () => {
		const context = createRecordingContext();

		drawStaticLayer(
			context,
			view,
			documentWith(stroke('a', [{ x: 8, y: 9 }])),
			{
				paper: '#fafafa',
			},
		);

		expect(context.calls).toContain(`arc(8,9,3,0,${2 * Math.PI})`);
		expect(context.calls).toContain('fill()');
	});
});
