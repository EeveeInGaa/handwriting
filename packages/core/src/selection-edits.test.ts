import { describe, expect, it } from 'vitest';
import { applyCommand } from './commands';
import { documentWith, STYLE, sequentialIds } from './fixtures';
import type { InkSample, Stroke, StrokeStyle } from './model';
import { CANVAS_SIZE } from './model';
import { selectionExtent } from './select';
import {
	COPY_OFFSET,
	copyOffset,
	copyStrokes,
	mirrorCommand,
	restyleCommand,
	selectionStyle,
} from './selection-edits';

/** A stroke from (x, y) to (x + 40, y + 20), with pen angles on every sample. */
function slanted(id: string, x: number, y: number, style = STYLE): Stroke {
	const samples: InkSample[] = [];
	for (let i = 0; i <= 4; i++) {
		samples.push({
			x: x + i * 10,
			y: y + i * 5,
			time: i * 8,
			pressure: 0.5,
			tiltX: 30,
			tiltY: -20,
			azimuth: Math.PI / 6,
		});
	}
	return { type: 'stroke', id, samples, style };
}

/** Fragments are stored with smoothing 0. */
const FRAGMENT: StrokeStyle = { ...STYLE, smoothing: 0 };

describe('copying', () => {
	it('places copies down and to the right, under new ids, in the same order', () => {
		const copies = copyStrokes(
			[slanted('a', 100, 100), slanted('b', 300, 100)],
			sequentialIds('new'),
		);
		expect(copies.map((copy) => copy.id)).toEqual(['new-1', 'new-2']);
		expect(copies[0]?.samples[0]).toMatchObject({ x: 116, y: 116 });
		expect(copies[1]?.style).toEqual(STYLE);
	});

	it('goes the other way on an axis where the copy would leave the canvas', () => {
		const nearRight = {
			minX: CANVAS_SIZE - 20,
			minY: 100,
			maxX: CANVAS_SIZE - 2,
			maxY: 120,
		};
		expect(copyOffset(nearRight)).toEqual({ x: -COPY_OFFSET, y: COPY_OFFSET });
	});

	it('stays as close as it can when the strokes fill the canvas', () => {
		const full = { minX: 0, minY: 0, maxX: CANVAS_SIZE, maxY: CANVAS_SIZE };
		expect(copyOffset(full)).toEqual({ x: 0, y: 0 });
		expect(copyOffset(undefined)).toEqual({ x: 0, y: 0 });
	});
});

describe('restyling', () => {
	const document = documentWith(
		slanted('a', 100, 100),
		slanted('b', 300, 100, FRAGMENT),
	);
	const both = new Set(['a', 'b']);

	it('changes only the given properties and never the smoothing', () => {
		const after = applyCommand(
			document,
			restyleCommand(document, both, { color: '#ff0000', opacity: 0.5 }),
		);
		expect(after.elements.map((each) => each.style)).toEqual([
			{ ...STYLE, color: '#ff0000', opacity: 0.5 },
			{ ...FRAGMENT, color: '#ff0000', opacity: 0.5 },
		]);
		expect(after.elements[0]?.samples).toBe(document.elements[0]?.samples);
	});

	it('skips strokes that already have the style', () => {
		const command = restyleCommand(document, both, { width: STYLE.width });
		expect(command.added).toEqual([]);
		expect(command.removed).toEqual([]);
	});

	it('reports a shared value per property, or mixed', () => {
		const wide = documentWith(
			slanted('a', 100, 100),
			slanted('b', 300, 100, { ...STYLE, width: 9 }),
		);
		expect(selectionStyle(wide, both)).toEqual({
			color: STYLE.color,
			width: 'mixed',
			opacity: STYLE.opacity,
		});
		expect(selectionStyle(wide, new Set())).toBeUndefined();
	});
});

describe('mirroring', () => {
	const document = documentWith(slanted('a', 100, 100), slanted('b', 300, 100));
	const both = new Set(['a', 'b']);

	it('keeps the extent of the selection', () => {
		for (const axis of ['horizontal', 'vertical'] as const) {
			const after = applyCommand(document, mirrorCommand(document, both, axis));
			expect(selectionExtent(after, both)).toEqual(
				selectionExtent(document, both),
			);
		}
	});

	it('swaps left and right and mirrors the pen angles with it', () => {
		const after = applyCommand(
			document,
			mirrorCommand(document, both, 'horizontal'),
		);
		// The extent runs from 100 to 340 (plus the same margin on both sides).
		const first = after.elements[0]?.samples[0];
		expect(first?.x).toBeCloseTo(340);
		expect(first?.y).toBe(100);
		expect(first?.tiltX).toBe(-30);
		expect(first?.tiltY).toBe(-20);
		expect(first?.azimuth).toBeCloseTo((5 * Math.PI) / 6);
	});

	it('swaps top and bottom and keeps the azimuth in range', () => {
		const after = applyCommand(
			document,
			mirrorCommand(document, both, 'vertical'),
		);
		const first = after.elements[0]?.samples[0];
		expect(first?.y).toBeCloseTo(120);
		expect(first?.tiltX).toBe(30);
		expect(first?.tiltY).toBe(20);
		expect(first?.azimuth).toBeCloseTo((11 * Math.PI) / 6);
	});

	it('keeps samples without pen angles free of them', () => {
		const plain: Stroke = {
			type: 'stroke',
			id: 'p',
			samples: [
				{ x: 10, y: 10, time: 0, pressure: 0.5 },
				{ x: 30, y: 10, time: 8, pressure: 0.5 },
			],
			style: STYLE,
		};
		const doc = documentWith(plain);
		const after = applyCommand(
			doc,
			mirrorCommand(doc, new Set(['p']), 'horizontal'),
		);
		expect(after.elements[0]?.samples[0]).toEqual({
			x: 30,
			y: 10,
			time: 0,
			pressure: 0.5,
		});
	});

	it('does nothing without a selection', () => {
		const command = mirrorCommand(document, new Set(), 'vertical');
		expect(command.added).toEqual([]);
	});
});
