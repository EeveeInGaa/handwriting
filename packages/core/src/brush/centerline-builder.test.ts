import { describe, expect, it } from 'vitest';
import { boundsFromPoints } from '../geometry/bounds';
import type { Point } from '../geometry/types';
import { createCenterlineBuilder } from './centerline-builder';

const LEVELS = [0, 0.2, 0.4, 0.7, 1] as const;

/** A horizontal line at y = 500 with hand tremor on top. */
function shakyLine(): Point[] {
	return Array.from({ length: 150 }, (_, i) => ({
		x: 100 + i * 4,
		y: 500 + Math.sin(i * 2.3) * 3 + Math.sin(i * 0.4) * 0.6,
	}));
}

/** A large wave, like the body of a handwritten letter, with a little tremor. */
function wave(): Point[] {
	return Array.from({ length: 120 }, (_, i) => ({
		x: 100 + i * 5,
		y: 400 + Math.sin(i * 0.12) * 60 + Math.sin(i * 2.2) * 2,
	}));
}

/** Sharp turns between two horizontal levels. */
function zigzag(): Point[] {
	return Array.from({ length: 17 }, (_, i) => ({
		x: 100 + i * 24,
		y: i % 2 === 0 ? 300 : 390,
	}));
}

/** Back and forth over the same few units, as when shading in place. */
function scribble(): Point[] {
	return Array.from({ length: 600 }, (_, i) => ({
		x: 500 + (i % 2) * 3,
		y: 500 + (i % 7) * 0.5,
	}));
}

function build(points: readonly Point[], smoothing: number): readonly Point[] {
	const builder = createCenterlineBuilder(smoothing);
	for (const point of points) builder.append(point);
	return builder.points();
}

/** The whole line as the live layer would draw it: frozen points, then the tail. */
function liveLine(
	builder: ReturnType<typeof createCenterlineBuilder>,
	predicted?: readonly Point[],
): Point[] {
	const tail = builder.tail(predicted);
	return [...builder.frozen, ...tail.slice(builder.frozen.length > 0 ? 1 : 0)];
}

function meanDistanceFromY(points: readonly Point[], y: number): number {
	const middle = points.slice(5, -5);
	const total = middle.reduce((sum, point) => sum + Math.abs(point.y - y), 0);
	return total / middle.length;
}

describe('createCenterlineBuilder', () => {
	it('gives no points before any input', () => {
		const builder = createCenterlineBuilder(0.4);

		expect(builder.points()).toEqual([]);
		expect(builder.tail()).toEqual([]);
		expect(builder.tail([{ x: 1, y: 1 }])).toEqual([]);
	});

	it('gives a single point for a single input, at every level', () => {
		for (const level of LEVELS) {
			expect(build([{ x: 20, y: 30 }], level)).toEqual([{ x: 20, y: 30 }]);
		}
	});

	it('keeps the input as it is when smoothing is off', () => {
		const input = wave();

		expect(build(input, 0)).toEqual(input);
	});

	it('skips repeated and invalid input', () => {
		const input = [
			{ x: 10, y: 10 },
			{ x: 10, y: 10 },
			{ x: 10.005, y: 10 },
			{ x: Number.NaN, y: 12 },
			{ x: 14, y: Number.POSITIVE_INFINITY },
			{ x: 20, y: 15 },
		];

		expect(build(input, 0)).toEqual([
			{ x: 10, y: 10 },
			{ x: 20, y: 15 },
		]);
	});

	it('starts and ends exactly on the input at every level', () => {
		const input = wave();

		for (const level of LEVELS) {
			const line = build(input, level);
			expect(line[0]).toEqual(input[0]);
			expect(line.at(-1)).toEqual(input.at(-1));
		}
	});

	it('keeps the starting point of a stroke shorter than the settle distance', () => {
		const input = [
			{ x: 100, y: 100 },
			{ x: 103, y: 101 },
			{ x: 106, y: 104 },
			{ x: 108, y: 109 },
		];

		for (const level of LEVELS) {
			const line = build(input, level);
			expect(line[0]).toEqual(input[0]);
			expect(line.at(-1)).toEqual(input.at(-1));
		}
	});

	it('removes more tremor with every level', () => {
		const deviations = LEVELS.map((level) =>
			meanDistanceFromY(build(shakyLine(), level), 500),
		);

		for (let i = 1; i < deviations.length; i++) {
			expect(deviations[i]).toBeLessThan(deviations[i - 1] ?? 0);
		}
		expect(deviations.at(-1)).toBeLessThan((deviations[0] ?? 0) / 3);
	});

	it('keeps the shape of a large curve at the strongest level', () => {
		const input = wave();
		const inputBounds = boundsFromPoints(input);
		const lineBounds = boundsFromPoints(build(input, 1));
		const inputHeight = (inputBounds?.maxY ?? 0) - (inputBounds?.minY ?? 0);
		const lineHeight = (lineBounds?.maxY ?? 0) - (lineBounds?.minY ?? 0);

		expect(lineHeight).toBeGreaterThan(inputHeight * 0.8);
	});

	it('never leaves the area the input covers, even at sharp turns', () => {
		for (const level of LEVELS) {
			const line = build(zigzag(), level);
			for (const point of line) {
				expect(point.x).toBeGreaterThanOrEqual(100);
				expect(point.x).toBeLessThanOrEqual(100 + 16 * 24);
				expect(point.y).toBeGreaterThanOrEqual(300);
				expect(point.y).toBeLessThanOrEqual(390);
			}
		}
	});

	it('still turns at sharp corners at the strongest level', () => {
		const bounds = boundsFromPoints(build(zigzag(), 1));

		expect((bounds?.maxY ?? 0) - (bounds?.minY ?? 0)).toBeGreaterThan(45);
	});

	it('gives the same line after every input as a full rebuild from the input so far', () => {
		const input = [...wave(), ...zigzag()];

		for (const level of LEVELS) {
			const builder = createCenterlineBuilder(level);
			input.forEach((point, i) => {
				builder.append(point);
				expect(liveLine(builder)).toEqual(build(input.slice(0, i + 1), level));
			});
		}
	});

	it('never changes a point once it is frozen', () => {
		const builder = createCenterlineBuilder(0.7);
		const frozenArray = builder.frozen;
		const seen: Point[] = [];

		for (const point of [...wave(), ...shakyLine()]) {
			builder.append(point);
			builder.tail();
			expect(builder.frozen).toBe(frozenArray);
			expect(builder.frozen.slice(0, seen.length)).toEqual(seen);
			seen.splice(0, seen.length, ...builder.frozen.map((p) => ({ ...p })));
		}
		expect(seen.length).toBeGreaterThan(100);
		expect(builder.points().slice(0, seen.length)).toEqual(seen);
	});

	it('keeps the tail short, however long the stroke gets', () => {
		for (const level of LEVELS) {
			for (const input of [shakyLine(), scribble()]) {
				const builder = createCenterlineBuilder(level);
				for (const point of [...input, ...input, ...input]) {
					builder.append(point);
					expect(builder.tail().length).toBeLessThanOrEqual(34);
				}
			}
		}
	});

	it('ends a predicted tail on the last predicted point', () => {
		const builder = createCenterlineBuilder(0.4);
		for (const point of wave().slice(0, 40)) builder.append(point);
		const predicted = [
			{ x: 310, y: 420 },
			{ x: 318, y: 424 },
		];

		expect(builder.tail(predicted).at(-1)).toEqual({ x: 318, y: 424 });
	});

	it('forgets predicted points after the call', () => {
		const input = wave();
		const builder = createCenterlineBuilder(0.7);
		for (const point of input.slice(0, 60)) builder.append(point);
		const before = builder.points();

		builder.tail([
			{ x: 900, y: 900 },
			{ x: 950, y: 100 },
		]);
		for (const point of input.slice(60)) builder.append(point);

		expect(before).toEqual(build(input.slice(0, 60), 0.7));
		expect(builder.points()).toEqual(build(input, 0.7));
	});

	it('ignores invalid predicted points', () => {
		const builder = createCenterlineBuilder(0.2);
		for (const point of wave().slice(0, 30)) builder.append(point);

		expect(builder.tail([{ x: Number.NaN, y: 3 }])).toEqual(builder.tail());
	});
});
