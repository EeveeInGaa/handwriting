import { describe, expect, it } from 'vitest';
import { getCenterline } from './centerline';
import {
	cutLine,
	eraseStroke,
	lineTouched,
	MIN_FRAGMENT_LENGTH,
} from './erase';
import { sequentialIds } from './fixtures';
import { capsulesAlong } from './geometry/capsule';
import { distance, pathLength } from './geometry/point';
import type { Point } from './geometry/types';
import { LIMITS } from './limits';
import type { InkSample, Stroke, StrokeStyle } from './model';
import { parseDocument, serializeDocument } from './serialization';

const STYLE: StrokeStyle = {
	color: '#1a1a1a',
	width: 4,
	opacity: 1,
	smoothing: 0.2,
};

/** A horizontal stroke at y = 100 from x = 100 to x = 300, a sample every 5 units. */
function horizontalStroke(style: StrokeStyle = STYLE): Stroke {
	const samples: InkSample[] = [];
	for (let i = 0; i <= 40; i++) {
		samples.push({ x: 100 + i * 5, y: 100, time: i * 8, pressure: i / 40 });
	}
	return { type: 'stroke', id: 'line', samples, style };
}

/** A wave with sparse samples, so the centerline really is a smoothed curve. */
function waveStroke(smoothing: number): Stroke {
	const samples: InkSample[] = [];
	for (let i = 0; i <= 60; i++) {
		samples.push({
			x: 100 + i * 6,
			y: 300 + Math.sin(i / 4) * 60,
			time: i * 8,
			pressure: 0.5,
		});
	}
	return {
		type: 'stroke',
		id: 'wave',
		samples,
		style: { ...STYLE, smoothing },
	};
}

function distanceToSegment(point: Point, start: Point, end: Point): number {
	const dx = end.x - start.x;
	const dy = end.y - start.y;
	const lengthSquared = dx * dx + dy * dy;
	const t =
		lengthSquared === 0
			? 0
			: Math.max(
					0,
					Math.min(
						1,
						((point.x - start.x) * dx + (point.y - start.y) * dy) /
							lengthSquared,
					),
				);
	return distance(point, { x: start.x + dx * t, y: start.y + dy * t });
}

function distanceToLine(point: Point, line: readonly Point[]): number {
	let best = Number.POSITIVE_INFINITY;
	for (let i = 1; i < line.length; i++) {
		const start = line[i - 1];
		const end = line[i];
		if (start && end)
			best = Math.min(best, distanceToSegment(point, start, end));
	}
	return best;
}

describe('lineTouched', () => {
	const line = [
		{ x: 0, y: 0 },
		{ x: 100, y: 0 },
	];

	it('sees a capsule that crosses the line', () => {
		expect(lineTouched(line, capsulesAlong([{ x: 50, y: 5 }], 6))).toBe(true);
	});

	it('misses a capsule just beside the line', () => {
		expect(lineTouched(line, capsulesAlong([{ x: 50, y: 7 }], 6))).toBe(false);
	});

	it('treats a line of one point as a dot', () => {
		const dot = [{ x: 10, y: 10 }];

		expect(lineTouched(dot, capsulesAlong([{ x: 13, y: 10 }], 3))).toBe(true);
		expect(lineTouched(dot, capsulesAlong([{ x: 14, y: 10 }], 3))).toBe(false);
	});

	it('sees a fast eraser that jumped across the line between two points', () => {
		const path = [
			{ x: 50, y: -40 },
			{ x: 50, y: 40 },
		];

		expect(lineTouched(line, capsulesAlong(path, 1))).toBe(true);
	});
});

describe('cutLine', () => {
	const line = [
		{ x: 0, y: 0 },
		{ x: 50, y: 0 },
		{ x: 100, y: 0 },
	];

	it('returns undefined when nothing is cut', () => {
		expect(cutLine(line, capsulesAlong([{ x: 50, y: 20 }], 5))).toBeUndefined();
	});

	it('cutting the middle leaves two pieces that end exactly at the eraser', () => {
		const pieces = cutLine(line, capsulesAlong([{ x: 30, y: 0 }], 5));

		expect(pieces).toHaveLength(2);
		expect(pieces?.[0]?.points).toEqual([
			{ x: 0, y: 0 },
			{ x: 25, y: 0 },
		]);
		expect(pieces?.[0]?.from).toBe(0);
		expect(pieces?.[1]?.points).toEqual([
			{ x: 35, y: 0 },
			{ x: 50, y: 0 },
			{ x: 100, y: 0 },
		]);
		expect(pieces?.[1]?.from).toBeCloseTo(35, 12);
	});

	it('cutting the end leaves one piece', () => {
		const pieces = cutLine(line, capsulesAlong([{ x: 100, y: 0 }], 10));

		expect(pieces).toHaveLength(1);
		expect(pieces?.[0]?.points.at(-1)?.x).toBeCloseTo(90, 12);
	});

	it('cutting everything leaves no pieces', () => {
		const path = [
			{ x: 0, y: 0 },
			{ x: 100, y: 0 },
		];

		expect(cutLine(line, capsulesAlong(path, 1))).toEqual([]);
	});

	it('drops pieces that would be shorter than the minimum', () => {
		const path = [
			{ x: 0, y: 0 },
			{ x: 40, y: 0 },
		];
		// Leaves a piece of half the minimum before x = 100.
		const radius = 100 - 40 - MIN_FRAGMENT_LENGTH / 2;

		expect(cutLine(line, capsulesAlong(path, radius))).toEqual([]);
	});

	it('does not split the line where the eraser only touches it', () => {
		expect(cutLine(line, capsulesAlong([{ x: 50, y: 5 }], 5))).toBeUndefined();
	});

	it('removes a single-point line that is touched', () => {
		expect(
			cutLine([{ x: 1, y: 1 }], capsulesAlong([{ x: 1, y: 1 }], 1)),
		).toEqual([]);
	});
});

describe('eraseStroke', () => {
	const ids = sequentialIds('fragment');

	it('leaves a stroke alone when the eraser is far away', () => {
		const stroke = horizontalStroke();

		expect(
			eraseStroke(stroke, [{ x: 600, y: 600 }], 10, 'whole', ids),
		).toBeUndefined();
		expect(
			eraseStroke(stroke, [{ x: 600, y: 600 }], 10, 'partial', ids),
		).toBeUndefined();
	});

	it('whole mode removes a stroke the eraser touches with its ink', () => {
		// The centerline is 11 units away; eraser 10 plus half the width 2 reaches it.
		expect(
			eraseStroke(horizontalStroke(), [{ x: 200, y: 111 }], 10, 'whole', ids),
		).toEqual([]);
	});

	it('whole mode misses a stroke whose ink is just out of reach', () => {
		expect(
			eraseStroke(horizontalStroke(), [{ x: 200, y: 112.5 }], 10, 'whole', ids),
		).toBeUndefined();
	});

	it('erasing the middle of a stroke leaves two fragments', () => {
		const stroke = horizontalStroke();

		const fragments = eraseStroke(
			stroke,
			[{ x: 200, y: 100 }],
			10,
			'partial',
			ids,
		);

		expect(fragments).toHaveLength(2);
		const [left, right] = fragments ?? [];
		// The cut lies at the eraser radius plus half the stroke width.
		expect(left?.samples.at(-1)?.x).toBeCloseTo(188, 9);
		expect(right?.samples[0]?.x).toBeCloseTo(212, 9);
		expect(left?.samples[0]).toMatchObject({ x: 100, y: 100 });
		expect(right?.samples.at(-1)).toMatchObject({ x: 300, y: 100 });
	});

	it('gives fragments new ids and the style with smoothing off', () => {
		const stroke = horizontalStroke();

		const fragments =
			eraseStroke(stroke, [{ x: 200, y: 100 }], 10, 'partial', ids) ?? [];

		expect(new Set(fragments.map((each) => each.id)).size).toBe(2);
		for (const fragment of fragments) {
			expect(fragment.id).not.toBe(stroke.id);
			expect(fragment.style).toEqual({ ...STYLE, smoothing: 0 });
		}
	});

	it('keeps time and pressure on their course along the stroke', () => {
		const fragments =
			eraseStroke(
				horizontalStroke(),
				[{ x: 200, y: 100 }],
				10,
				'partial',
				ids,
			) ?? [];
		const right = fragments[1];

		expect(right?.samples[0]?.time).toBe(0);
		// x = 212 lies 112 of 200 units along the samples, pressure grows from 0 to 1.
		expect(right?.samples[0]?.pressure).toBeCloseTo(112 / 200, 6);
		expect(right?.samples.at(-1)?.pressure).toBeCloseTo(1, 6);
		const times = right?.samples.map((sample) => sample.time) ?? [];
		expect(times).toEqual([...times].sort((a, b) => a - b));
	});

	it('fragments are valid strokes that survive saving and loading', () => {
		const fragments =
			eraseStroke(waveStroke(0.4), [{ x: 250, y: 300 }], 15, 'partial', ids) ??
			[];
		const document = {
			version: 1 as const,
			createdAt: 0,
			updatedAt: 0,
			paper: { pattern: 'blank' as const },
			elements: fragments,
		};

		const saved = serializeDocument(document);
		expect(saved.ok).toBe(true);
		if (saved.ok) expect(parseDocument(saved.json).ok).toBe(true);
	});

	it.each([0, 0.2, 0.4, 0.7, 1])(
		'fragments keep their exact visible shape (smoothing %s)',
		(smoothing) => {
			const stroke = waveStroke(smoothing);
			const original = getCenterline(stroke);

			const fragments =
				eraseStroke(stroke, [{ x: 250, y: 300 }], 15, 'partial', ids) ?? [];

			expect(fragments.length).toBeGreaterThan(0);
			let deviation = 0;
			for (const fragment of fragments) {
				for (const point of getCenterline(fragment)) {
					deviation = Math.max(deviation, distanceToLine(point, original));
				}
			}
			// Smoothing off draws a curve through the baked points, which bulges
			// slightly where the original line had a corner between two points.
			// Measured 0.02 (light) to 0.11 units (strongest); one unit is about
			// one screen pixel at the default zoom.
			expect(deviation).toBeLessThan(0.15);
		},
	);

	it('fragments of fragments stay in place too', () => {
		const stroke = waveStroke(0.7);
		const original = getCenterline(stroke);
		const first =
			eraseStroke(stroke, [{ x: 250, y: 300 }], 15, 'partial', ids) ?? [];

		// A point three quarters along the original line, in the second fragment.
		const target = original[Math.floor(original.length * 0.75)] ?? {
			x: 0,
			y: 0,
		};
		const second = first.flatMap(
			(fragment) =>
				eraseStroke(fragment, [target], 15, 'partial', ids) ?? [fragment],
		);

		expect(second.length).toBeGreaterThan(first.length);
		for (const fragment of second) {
			for (const point of getCenterline(fragment)) {
				expect(distanceToLine(point, original)).toBeLessThan(0.15);
			}
		}
	});

	it('erasing along a line keeps the rest the size of the original and in place', () => {
		const samples: InkSample[] = [];
		for (let i = 0; i <= 120; i++) {
			const x = 100 + i * 3.3;
			samples.push({
				x,
				y: 500 + Math.sin(x / 80) * 40,
				time: i * 4,
				pressure: 0.5,
			});
		}
		let rest: Stroke = { type: 'stroke', id: 'long', samples, style: STYLE };
		const original = getCenterline(rest);

		// Each step cuts the start off the rest, as an eraser that follows the line does.
		for (let step = 0; step < 60; step++) {
			const start = rest.samples[0] ?? { x: 0, y: 0 };
			const next = eraseStroke(rest, [start], 3, 'partial', ids)?.at(-1);
			if (next === undefined || next.type !== 'stroke') break;
			expect(next.samples.length).toBeLessThanOrEqual(samples.length);
			rest = next;
		}

		expect(rest.id).not.toBe('long');
		for (const point of getCenterline(rest)) {
			expect(distanceToLine(point, original)).toBeLessThan(0.15);
		}
	});

	it('splits a fragment with more points than a stroke may hold', () => {
		// A tight zigzag: every sample is a corner, so baking keeps all of them
		// and the curves between them.
		const samples: InkSample[] = [];
		for (let i = 0; i < 9000; i++) {
			samples.push({
				x: 10 + (i % 1000),
				y: 20 + Math.floor(i / 1000) * 100 + (i % 2 === 0 ? 2 : -2),
				time: i,
				pressure: 0.5,
			});
		}
		const stroke: Stroke = {
			type: 'stroke',
			id: 'zigzag',
			samples,
			style: { ...STYLE, smoothing: 0 },
		};
		expect(getCenterline(stroke).length).toBeGreaterThan(
			LIMITS.maxSamplesPerElement,
		);

		const fragments =
			eraseStroke(stroke, [{ x: 10, y: 22 }], 2, 'partial', ids) ?? [];

		for (const fragment of fragments) {
			expect(fragment.samples.length).toBeLessThanOrEqual(
				LIMITS.maxSamplesPerElement,
			);
			expect(fragment.samples[0]?.time).toBe(0);
		}
		// The long piece became several parts. Neighbouring parts share their
		// boundary point, so the line stays connected.
		const full = fragments.findIndex(
			(fragment) => fragment.samples.length === LIMITS.maxSamplesPerElement,
		);
		expect(full).toBeGreaterThanOrEqual(0);
		expect(fragments[full + 1]?.samples[0]).toMatchObject({
			x: fragments[full]?.samples.at(-1)?.x,
			y: fragments[full]?.samples.at(-1)?.y,
		});
	});

	it('removes a dot the eraser touches', () => {
		const dot: Stroke = {
			type: 'stroke',
			id: 'dot',
			samples: [{ x: 50, y: 50, time: 0, pressure: 0.5 }],
			style: STYLE,
		};

		expect(eraseStroke(dot, [{ x: 60, y: 50 }], 8, 'partial', ids)).toEqual([]);
		expect(
			eraseStroke(dot, [{ x: 60, y: 50 }], 7, 'partial', ids),
		).toBeUndefined();
	});

	it('erases along the whole path, not only at its points', () => {
		const path = [
			{ x: 200, y: 50 },
			{ x: 200, y: 150 },
		];

		const fragments = eraseStroke(horizontalStroke(), path, 3, 'partial', ids);

		expect(fragments).toHaveLength(2);
		expect(pathLength(fragments?.[0]?.samples ?? [])).toBeCloseTo(95, 6);
	});
});
