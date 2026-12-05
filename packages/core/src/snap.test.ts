import { describe, expect, it } from 'vitest';
import { documentWith, STYLE } from './fixtures';
import type { InkDocument, PaperPattern, Stroke } from './model';
import {
	centerlineBounds,
	gridSnapOf,
	snapCoordinate,
	snapOffset,
	snapPoint,
	snapTargets,
} from './snap';

function line(
	id: string,
	from: [number, number],
	to: [number, number],
): Stroke {
	return {
		type: 'stroke',
		id,
		samples: [
			{ x: from[0], y: from[1], time: 0, pressure: 0.5 },
			{ x: to[0], y: to[1], time: 10, pressure: 0.5 },
		],
		style: { ...STYLE, smoothing: 0 },
	};
}

function page(pattern: PaperPattern, ...strokes: Stroke[]): InkDocument {
	return { ...documentWith(...strokes), paper: { pattern } };
}

describe('gridSnapOf', () => {
	it('snaps only to a grid the paper shows', () => {
		expect(gridSnapOf('blank')).toBe('none');
		expect(gridSnapOf('lines')).toBe('rows');
		expect(gridSnapOf('squares')).toBe('crossings');
		expect(gridSnapOf('dots')).toBe('crossings');
	});
});

describe('snapTargets', () => {
	it('collects both ends of every stroke and one end of a dot', () => {
		const dot: Stroke = {
			...line('dot', [50, 50], [50, 50]),
			samples: [{ x: 50, y: 50, time: 0, pressure: 0.5 }],
		};
		const targets = snapTargets(
			page('dots', line('a', [100, 100], [200, 150]), dot),
		);

		expect(targets.grid).toBe('crossings');
		expect(targets.points).toEqual([
			{ x: 100, y: 100 },
			{ x: 200, y: 150 },
			{ x: 50, y: 50 },
		]);
	});
});

describe('snapCoordinate', () => {
	it('finds the nearest grid line within the radius', () => {
		expect(snapCoordinate(70, 8)).toBe(64);
		expect(snapCoordinate(80, 8)).toBeUndefined();
	});

	it('never snaps to the edges of the canvas', () => {
		expect(snapCoordinate(3, 8)).toBeUndefined();
		expect(snapCoordinate(1022, 8)).toBeUndefined();
	});
});

describe('snapPoint', () => {
	it('prefers the end of a stroke over the grid, and the nearest end', () => {
		const targets = snapTargets(
			page(
				'squares',
				line('a', [100, 100], [70, 70]),
				line('b', [66, 66], [300, 300]),
			),
		);

		expect(snapPoint({ x: 65, y: 65 }, targets, 8)).toEqual({
			point: { x: 66, y: 66 },
			kind: 'end',
		});
	});

	it('snaps to a grid crossing within the radius, measured as a distance', () => {
		const targets = snapTargets(page('dots'));

		expect(snapPoint({ x: 66, y: 61 }, targets, 8)).toEqual({
			point: { x: 64, y: 64 },
			kind: 'grid',
		});
		// Each axis is within 8, the crossing is not.
		expect(snapPoint({ x: 70, y: 70 }, targets, 8).kind).toBeUndefined();
	});

	it('on lines moves only onto the row and keeps x', () => {
		const targets = snapTargets(page('lines'));

		expect(snapPoint({ x: 77, y: 61 }, targets, 8)).toEqual({
			point: { x: 77, y: 64 },
			kind: 'grid',
		});
	});

	it('leaves the point where it is on blank paper away from stroke ends', () => {
		const point = { x: 64, y: 64 };

		expect(snapPoint(point, snapTargets(page('blank')), 8)).toEqual({
			point,
			kind: undefined,
		});
	});
});

describe('snapOffset', () => {
	const bounds = centerlineBounds([line('a', [100, 100], [200, 200])]);

	it('puts the nearer edge on a grid line, per axis', () => {
		// x edges 95 and 195: 96 is 1 away, 192 is 3; y edges 130 and 230: 128 is 2 away.
		expect(snapOffset(bounds, { x: -5, y: 30 }, 'crossings', 8)).toEqual({
			x: -4,
			y: 28,
		});
	});

	it('snaps only vertically on lines and not at all on blank paper', () => {
		expect(snapOffset(bounds, { x: -5, y: 30 }, 'rows', 8)).toEqual({
			x: -5,
			y: 28,
		});
		expect(snapOffset(bounds, { x: -5, y: 30 }, 'none', 8)).toEqual({
			x: -5,
			y: 30,
		});
	});

	it('keeps an axis whose edges are both out of reach', () => {
		expect(snapOffset(bounds, { x: 14, y: 14 }, 'crossings', 8)).toEqual({
			x: 14,
			y: 14,
		});
	});
});
