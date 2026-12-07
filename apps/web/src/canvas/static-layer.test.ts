import type { InkDocument, InkSample, Stroke } from '@handwriting/core';
import { describe, expect, it } from 'vitest';
import type { RecordingContext } from './fake-context';
import { createRecordingContext } from './fake-context';
import type { PaperStyle } from './paper';
import type { ScratchLayer } from './static-layer';
import { appendedStrokes, drawStaticLayer } from './static-layer';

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
	return {
		version: 1,
		createdAt: 0,
		updatedAt: 0,
		paper: { pattern: 'blank' },
		elements,
	};
}

/** A scratch layer whose image prints as `scratch` in recorded calls. */
function scratchLayer(): ScratchLayer & { readonly context: RecordingContext } {
	return {
		context: createRecordingContext(),
		image: { toString: () => 'scratch' } as unknown as CanvasImageSource,
	};
}

/** Records the alpha each stroke and image copy was drawn with. */
function recordAlphas(context: RecordingContext): string[] {
	const alphas: string[] = [];
	const stroke = context.stroke;
	const drawImage = context.drawImage;
	context.stroke = () => {
		alphas.push(`stroke@${context.globalAlpha}`);
		stroke();
	};
	context.drawImage = ((...args: unknown[]) => {
		alphas.push(`image@${context.globalAlpha}`);
		(drawImage as (...rest: unknown[]) => void)(...args);
	}) as RecordingContext['drawImage'];
	return alphas;
}

const PAPER: PaperStyle = {
	pattern: 'blank',
	color: '#fafafa',
	patternColor: '#00000020',
	lineWidth: 1,
};

describe('drawStaticLayer', () => {
	const view = {
		size: 512,
		pixelsPerUnit: 0.5,
		origin: { x: 0, y: 0 },
		zoom: 1,
	};

	it('fills the whole buffer with the paper color', () => {
		const context = createRecordingContext();

		drawStaticLayer(context, scratchLayer(), view, documentWith(), PAPER);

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
			scratchLayer(),
			view,
			documentWith(
				stroke('a', [
					{ x: 10, y: 10 },
					{ x: 30, y: 10 },
				]),
			),
			PAPER,
		);

		expect(context.calls).toContain('moveTo(10,10)');
		expect(context.calls).toContain('lineTo(30,10)');
		expect(context.calls).toContain('stroke()');
		expect(context.strokeStyle).toBe('#223344');
		expect(context.lineWidth).toBe(6);
	});

	it('draws opaque strokes directly, without the scratch layer', () => {
		const context = createRecordingContext();
		const scratch = scratchLayer();
		const alphas = recordAlphas(context);

		drawStaticLayer(
			context,
			scratch,
			view,
			documentWith(
				stroke('a', [
					{ x: 0, y: 0 },
					{ x: 5, y: 5 },
				]),
			),
			PAPER,
		);

		expect(alphas).toEqual(['stroke@1']);
		expect(scratch.context.calls).toEqual([]);
	});

	it('draws a translucent stroke opaque on the scratch layer and blends it in once', () => {
		const context = createRecordingContext();
		const scratch = scratchLayer();
		const alphas = recordAlphas(context);
		const scratchAlphas = recordAlphas(scratch.context);

		drawStaticLayer(
			context,
			scratch,
			view,
			documentWith(
				stroke(
					'a',
					[
						{ x: 100, y: 40 },
						{ x: 200, y: 40 },
					],
					0.4,
				),
			),
			PAPER,
		);

		// Bounds 97..203 × 37..43 units, at half scale 48.5..101.5 × 18.5..21.5
		// pixels, widened to whole pixels plus one for anti-aliasing.
		expect(scratch.context.calls).toContain('clearRect(47,17,56,6)');
		expect(scratchAlphas).toEqual(['stroke@1']);
		expect(alphas).toEqual(['image@0.4']);
		expect(context.calls).toContain('drawImage(scratch,47,17,56,6,47,17,56,6)');
		expect(context.globalAlpha).toBe(1);
		expect(context.calls.at(-1)).toBe('setTransform(0.5,0,0,0.5,0,0)');
	});

	it('skips a translucent stroke that covers no pixels', () => {
		const context = createRecordingContext();
		const scratch = scratchLayer();

		drawStaticLayer(
			context,
			scratch,
			view,
			documentWith(stroke('a', [], 0.5)),
			PAPER,
		);

		expect(scratch.context.calls).toEqual([]);
		expect(context.calls.some((call) => call.startsWith('drawImage'))).toBe(
			false,
		);
	});

	it('draws a stroke of one sample as a dot', () => {
		const context = createRecordingContext();

		drawStaticLayer(
			context,
			scratchLayer(),
			view,
			documentWith(stroke('a', [{ x: 8, y: 9 }])),
			PAPER,
		);

		expect(context.calls).toContain(`arc(8,9,3,0,${2 * Math.PI})`);
		expect(context.calls).toContain('fill()');
	});

	describe('zoomed in', () => {
		// 128 × 128 units from (100, 0), four pixels per unit.
		const zoomed = {
			size: 512,
			pixelsPerUnit: 4,
			origin: { x: 100, y: 0 },
			zoom: 8,
		};

		it('draws in document units shifted by the origin of the view', () => {
			const context = createRecordingContext();

			drawStaticLayer(context, scratchLayer(), zoomed, documentWith(), PAPER);

			expect(context.calls.at(-1)).toBe('setTransform(4,0,0,4,-400,0)');
		});

		it('skips strokes the view does not show', () => {
			const context = createRecordingContext();

			drawStaticLayer(
				context,
				scratchLayer(),
				zoomed,
				documentWith(
					stroke('outside', [
						{ x: 500, y: 10 },
						{ x: 600, y: 10 },
					]),
					stroke('inside', [
						{ x: 110, y: 10 },
						{ x: 120, y: 10 },
					]),
				),
				PAPER,
			);

			expect(context.calls).toContain('moveTo(110,10)');
			expect(context.calls).not.toContain('moveTo(500,10)');
		});

		it('blends a translucent stroke at its place in the view', () => {
			const context = createRecordingContext();

			drawStaticLayer(
				context,
				scratchLayer(),
				zoomed,
				documentWith(
					stroke(
						'a',
						[
							{ x: 110, y: 10 },
							{ x: 120, y: 10 },
						],
						0.5,
					),
				),
				PAPER,
			);

			// Bounds 107..123 × 7..13 units, 7..23 × 7..13 from the origin, at four pixels per unit.
			expect(context.calls).toContain(
				'drawImage(scratch,27,27,66,26,27,27,66,26)',
			);
		});
	});
});

describe('appendedStrokes', () => {
	const first = stroke('a', [{ x: 1, y: 1 }]);
	const second = stroke('b', [{ x: 2, y: 2 }]);
	const page = documentWith(first);

	it('names the strokes that were added on top', () => {
		const after = { ...page, elements: [first, second] };

		expect(appendedStrokes(page, after)).toEqual([second]);
	});

	it.each([
		['a stroke was added underneath', [second, first]],
		['a stroke was replaced', [stroke('a', [{ x: 9, y: 9 }]), second]],
		['a stroke was removed', []],
		['the elements stayed', [first]],
	])('gives up when %s', (_, elements) => {
		expect(appendedStrokes(page, { ...page, elements })).toBeUndefined();
	});

	it('gives up when the paper changed too', () => {
		const after: InkDocument = {
			...page,
			paper: { pattern: 'dots' },
			elements: [first, second],
		};

		expect(appendedStrokes(page, after)).toBeUndefined();
	});
});
