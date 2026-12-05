import { describe, expect, it } from 'vitest';
import { applyCommand, revertCommand } from './commands';
import { documentWith, STYLE, stroke } from './fixtures';
import {
	dragLineEnd,
	isStraightLine,
	lineEditCommand,
	lineEndAt,
	lineSnapTargets,
	straightLineOf,
} from './line-edit';
import type { InkDocument, PaperPattern, Stroke } from './model';

function line(
	id: string,
	from: [number, number],
	to: [number, number],
): Stroke {
	return {
		type: 'stroke',
		id,
		samples: [
			{ x: from[0], y: from[1], time: 0, pressure: 0.3, tiltX: 10 },
			{ x: to[0], y: to[1], time: 40, pressure: 0.7, tiltX: 20 },
		],
		style: { ...STYLE, smoothing: 0 },
	};
}

function page(pattern: PaperPattern, ...strokes: Stroke[]): InkDocument {
	return { ...documentWith(...strokes), paper: { pattern } };
}

function lineIn(document: InkDocument, id: string) {
	const found = straightLineOf(document, new Set([id]));
	if (found === undefined) throw new Error(`${id} is not a straight line`);
	return found;
}

describe('straightLineOf', () => {
	it('finds a single selected stroke of two samples without smoothing', () => {
		const document = page('blank', line('a', [100, 100], [300, 100]));
		expect(straightLineOf(document, new Set(['a']))).toMatchObject({
			start: { x: 100, y: 100 },
			end: { x: 300, y: 100 },
		});
	});

	it('ignores curves, smoothed pairs and selections of several strokes', () => {
		const smoothed = {
			...line('s', [0, 0], [10, 10]),
			style: { ...STYLE, smoothing: 0.2 },
		};
		const document = page(
			'blank',
			stroke('curve', 5),
			smoothed,
			line('a', [100, 100], [300, 100]),
			line('b', [100, 200], [300, 200]),
		);
		expect(isStraightLine(stroke('curve', 5))).toBe(false);
		expect(straightLineOf(document, new Set(['curve']))).toBeUndefined();
		expect(straightLineOf(document, new Set(['s']))).toBeUndefined();
		expect(straightLineOf(document, new Set(['a', 'b']))).toBeUndefined();
		expect(straightLineOf(document, new Set())).toBeUndefined();
	});
});

describe('lineEndAt', () => {
	const document = page('blank', line('a', [100, 100], [110, 100]));

	it('grabs the end within the radius, the nearer one when both are close', () => {
		const target = lineIn(document, 'a');
		expect(lineEndAt(target, { x: 96, y: 103 }, 8)).toBe('start');
		expect(lineEndAt(target, { x: 107, y: 100 }, 8)).toBe('end');
		expect(lineEndAt(target, { x: 105, y: 120 }, 8)).toBeUndefined();
	});
});

describe('dragLineEnd', () => {
	it('moves only the dragged end and keeps time, pressure and angles', () => {
		const document = page('blank', line('a', [100, 100], [300, 120]));
		const target = lineIn(document, 'a');
		const dragged = dragLineEnd(
			target,
			'end',
			{ x: 320, y: 200 },
			lineSnapTargets(document, target),
			8,
		);
		expect(dragged.stroke.id).toBe('a');
		expect(dragged.stroke.samples).toEqual([
			target.stroke.samples[0],
			{ x: 320, y: 200, time: 40, pressure: 0.7, tiltX: 20 },
		]);
		expect(dragged.snap).toBeUndefined();
	});

	it('snaps to the end of another stroke first and reports where', () => {
		const document = page(
			'squares',
			line('a', [100, 100], [300, 120]),
			line('b', [405, 260], [600, 260]),
		);
		const target = lineIn(document, 'a');
		const dragged = dragLineEnd(
			target,
			'end',
			{ x: 410, y: 262 },
			lineSnapTargets(document, target),
			8,
		);
		expect(dragged.stroke.samples[1]).toMatchObject({ x: 405, y: 260 });
		expect(dragged.snap).toEqual({ x: 405, y: 260 });
	});

	it('snaps to the grid, and otherwise to the angle around the fixed end', () => {
		const document = page('squares', line('a', [100, 100], [300, 120]));
		const target = lineIn(document, 'a');
		const targets = lineSnapTargets(document, target);

		expect(
			dragLineEnd(target, 'start', { x: 30, y: 35 }, targets, 8).stroke
				.samples[0],
		).toMatchObject({ x: 32, y: 32 });
		// Almost level with the end at (300, 120): onto exactly level.
		const level = dragLineEnd(target, 'start', { x: 150, y: 123 }, targets, 4);
		expect(level.stroke.samples[0]?.y).toBe(120);
		expect(level.snap).toBeUndefined();
	});

	it('zoomed in, an end can rest in the middle of a square far along a row', () => {
		// At zoom 4 the snap radius of 8 screen points is about 2.8 units.
		const document = page('squares', line('a', [64, 64], [100, 64]));
		const target = lineIn(document, 'a');
		// The middle of the square 8 squares to the right: 3.4° below level.
		const middle = { x: 64 + 8.5 * 32, y: 64 + 16 };
		const dragged = dragLineEnd(
			target,
			'end',
			middle,
			lineSnapTargets(document, target),
			2.8,
		);
		expect(dragged.stroke.samples[1]).toMatchObject(middle);
	});

	it('does not snap to its own ends', () => {
		const document = page('blank', line('a', [100, 100], [300, 120]));
		const target = lineIn(document, 'a');
		expect(lineSnapTargets(document, target).points).toEqual([]);
	});

	it('stays on the canvas', () => {
		const document = page('blank', line('a', [100, 100], [300, 120]));
		const target = lineIn(document, 'a');
		const dragged = dragLineEnd(
			target,
			'end',
			{ x: 1200, y: -40 },
			lineSnapTargets(document, target),
			8,
		);
		expect(dragged.stroke.samples[1]).toMatchObject({ x: 1024, y: 0 });
	});

	it('keeps the line as it is when the end would land on the other end', () => {
		const document = page('blank', line('a', [100, 100], [300, 100]));
		const target = lineIn(document, 'a');
		const dragged = dragLineEnd(
			target,
			'end',
			{ x: 100, y: 100 },
			lineSnapTargets(document, target),
			8,
		);
		expect(dragged.stroke).toBe(target.stroke);
	});
});

describe('lineEditCommand', () => {
	it('replaces the line in place, keeps its id and undoes exactly', () => {
		const document = page(
			'blank',
			line('a', [100, 100], [300, 120]),
			line('b', [0, 500], [50, 500]),
		);
		const target = lineIn(document, 'a');
		const edited = dragLineEnd(
			target,
			'start',
			{ x: 200, y: 400 },
			lineSnapTargets(document, target),
			8,
		).stroke;
		const command = lineEditCommand(document, edited);
		const after = applyCommand(document, command);

		expect(after.elements.map((element) => element.id)).toEqual(['a', 'b']);
		expect(after.elements[0]).toBe(edited);
		expect(revertCommand(after, command).elements).toEqual(document.elements);
	});

	it('changes nothing when the line did not move', () => {
		const document = page('blank', line('a', [100, 100], [300, 120]));
		const command = lineEditCommand(document, lineIn(document, 'a').stroke);
		expect(command).toMatchObject({ removed: [], added: [] });
	});
});
