import { describe, expect, it } from 'vitest';
import { applyCommand } from './commands';
import { documentWith, STYLE } from './fixtures';
import type { InkSample, Stroke } from './model';
import {
	clampOffset,
	deleteCommand,
	moveCommand,
	rectanglePolygon,
	selectionBounds,
	selectionExtent,
	strokeAt,
	strokesInside,
	translateStroke,
} from './select';

/** A horizontal stroke from x = `from` to x = `from + 100`, a sample every 10 units. */
function horizontal(id: string, y: number, from = 100, width = 4): Stroke {
	const samples: InkSample[] = [];
	for (let i = 0; i <= 10; i++) {
		samples.push({ x: from + i * 10, y, time: i * 8, pressure: 0.5 });
	}
	return { type: 'stroke', id, samples, style: { ...STYLE, width } };
}

const TOP = horizontal('top', 100);
const MIDDLE = horizontal('middle', 200);
const document = documentWith(TOP, MIDDLE);

describe('strokeAt', () => {
	it('finds the stroke under the point, within the radius plus half the width', () => {
		expect(strokeAt(document, { x: 150, y: 100 }, 0)?.id).toBe('top');
		expect(strokeAt(document, { x: 150, y: 109 }, 8)?.id).toBe('top');
		expect(strokeAt(document, { x: 150, y: 111 }, 8)).toBeUndefined();
	});

	it('prefers the topmost of overlapping strokes', () => {
		const below = horizontal('below', 100);
		const above = horizontal('above', 100);
		expect(
			strokeAt(documentWith(below, above), { x: 150, y: 100 }, 4)?.id,
		).toBe('above');
	});

	it('hits a dot', () => {
		const dot: Stroke = {
			type: 'stroke',
			id: 'dot',
			samples: [{ x: 500, y: 500, time: 0, pressure: 0.5 }],
			style: STYLE,
		};
		expect(strokeAt(documentWith(dot), { x: 504, y: 500 }, 3)?.id).toBe('dot');
	});

	it('finds nothing in an empty document', () => {
		expect(strokeAt(documentWith(), { x: 0, y: 0 }, 10)).toBeUndefined();
	});
});

describe('strokesInside', () => {
	it('selects strokes the polygon encloses, in document order', () => {
		const all = rectanglePolygon({ x: 50, y: 50 }, { x: 300, y: 250 });
		expect(strokesInside(document, all)).toEqual(['top', 'middle']);
		const one = rectanglePolygon({ x: 50, y: 150 }, { x: 300, y: 250 });
		expect(strokesInside(document, one)).toEqual(['middle']);
	});

	it('selects a whole stroke when only a small part of it is inside', () => {
		const left = (to: number) =>
			rectanglePolygon({ x: 50, y: 50 }, { x: to, y: 150 });
		expect(strokesInside(document, left(105))).toEqual(['top']);
		expect(strokesInside(document, left(95))).toEqual([]);
	});

	it('selects a long straight stroke that a small rectangle only crosses', () => {
		// Drawn without smoothing, its centerline has points 16 units apart.
		const long: Stroke = {
			type: 'stroke',
			id: 'long',
			style: { ...STYLE, smoothing: 0 },
			samples: [
				{ x: 0, y: 512, time: 0, pressure: 0.5 },
				{ x: 1024, y: 512, time: 8, pressure: 0.5 },
			],
		};
		const across = rectanglePolygon({ x: 100, y: 500 }, { x: 108, y: 524 });

		expect(strokesInside(documentWith(long), across)).toEqual(['long']);
	});

	it('leaves a stroke whose bounds overlap but whose line stays outside', () => {
		const diagonal: Stroke = {
			type: 'stroke',
			id: 'diagonal',
			style: { ...STYLE, smoothing: 0 },
			samples: [
				{ x: 0, y: 0, time: 0, pressure: 0.5 },
				{ x: 1000, y: 1000, time: 8, pressure: 0.5 },
			],
		};
		const beside = rectanglePolygon({ x: 700, y: 100 }, { x: 710, y: 110 });

		expect(strokesInside(documentWith(diagonal), beside)).toEqual([]);
	});

	it('works with a rectangle drawn in any direction', () => {
		const reversed = rectanglePolygon({ x: 300, y: 150 }, { x: 50, y: 50 });
		expect(strokesInside(document, reversed)).toEqual(['top']);
	});

	it('selects nothing with a polygon of fewer than three points', () => {
		expect(strokesInside(document, [{ x: 0, y: 0 }])).toEqual([]);
	});
});

describe('moving a selection', () => {
	const ids = new Set(['top']);

	it('keeps id and style, including the smoothing of a fragment', () => {
		const fragment = horizontal('fragment', 300);
		const baked = { ...fragment, style: { ...fragment.style, smoothing: 0 } };
		const moved = translateStroke(baked, { x: 5, y: -10 });
		expect(moved.id).toBe('fragment');
		expect(moved.style).toBe(baked.style);
		expect(moved.samples[0]).toMatchObject({ x: 105, y: 290, time: 0 });
	});

	it('moves only the selected strokes and keeps their place in the stacking order', () => {
		const after = applyCommand(
			document,
			moveCommand(document, ids, { x: 10, y: 20 }),
		);
		expect(after.elements.map((element) => element.id)).toEqual([
			'top',
			'middle',
		]);
		expect(after.elements[0]?.samples[0]).toMatchObject({ x: 110, y: 120 });
		expect(after.elements[1]).toBe(MIDDLE);
	});

	it('changes nothing for a zero offset', () => {
		const command = moveCommand(document, ids, { x: 0, y: 0 });
		expect(command.added).toEqual([]);
		expect(command.removed).toEqual([]);
	});

	it('keeps the selection on the canvas', () => {
		const extent = selectionExtent(document, ids);
		expect(clampOffset(extent, { x: -500, y: 0 })).toEqual({ x: -100, y: 0 });
		expect(clampOffset(extent, { x: 2000, y: 2000 })).toEqual({
			x: 1024 - 200,
			y: 1024 - 100,
		});
		expect(clampOffset(extent, { x: 3, y: -4 })).toEqual({ x: 3, y: -4 });
	});

	it('does not move without a selection', () => {
		expect(
			clampOffset(selectionExtent(document, new Set()), { x: 5, y: 5 }),
		).toEqual({ x: 0, y: 0 });
	});
});

describe('selection bounds and deleting', () => {
	it('bounds cover the ink of every selected stroke', () => {
		expect(selectionBounds(document, new Set(['top', 'middle']))).toEqual({
			minX: 98,
			minY: 98,
			maxX: 202,
			maxY: 202,
		});
		expect(selectionBounds(document, new Set(['gone']))).toBeUndefined();
	});

	it('deletes only the selected strokes', () => {
		const after = applyCommand(
			document,
			deleteCommand(document, new Set(['top'])),
		);
		expect(after.elements).toEqual([MIDDLE]);
	});
});
