import { describe, expect, it } from 'vitest';
import type { InkSample } from '../model';
import { CANVAS_BOUNDS } from './bounds';
import { clipSamples, clipSegment, interpolateSample } from './clip';
import type { Bounds } from './types';

const BOX: Bounds = { minX: 0, minY: 0, maxX: 100, maxY: 100 };

function sample(x: number, y: number, time = 0, pressure = 0.5): InkSample {
	return { x, y, time, pressure };
}

describe('clipSegment', () => {
	it('keeps a segment that lies fully inside, untouched', () => {
		const clipped = clipSegment({ x: 10, y: 20 }, { x: 80, y: 90 }, BOX);

		expect(clipped).toEqual({
			start: { x: 10, y: 20 },
			end: { x: 80, y: 90 },
			startT: 0,
			endT: 1,
		});
	});

	it('drops a segment that lies fully outside', () => {
		expect(
			clipSegment({ x: -50, y: 10 }, { x: -10, y: 90 }, BOX),
		).toBeUndefined();
		expect(
			clipSegment({ x: 10, y: 150 }, { x: 90, y: 120 }, BOX),
		).toBeUndefined();
	});

	it('decides by the line itself, not by the bounding box of the segment', () => {
		expect(
			clipSegment({ x: -20, y: 60 }, { x: 60, y: -20 }, BOX),
		).toBeDefined();
		expect(
			clipSegment({ x: -20, y: 10 }, { x: 10, y: -20 }, BOX),
		).toBeUndefined();
	});

	it('cuts a segment that leaves through one edge', () => {
		const clipped = clipSegment({ x: 50, y: 50 }, { x: 150, y: 50 }, BOX);

		expect(clipped).toEqual({
			start: { x: 50, y: 50 },
			end: { x: 100, y: 50 },
			startT: 0,
			endT: 0.5,
		});
	});

	it('finds both crossings when a fast segment skips over the whole box', () => {
		const clipped = clipSegment({ x: -100, y: 50 }, { x: 300, y: 50 }, BOX);

		expect(clipped?.start).toEqual({ x: 0, y: 50 });
		expect(clipped?.end).toEqual({ x: 100, y: 50 });
		expect(clipped?.startT).toBe(0.25);
		expect(clipped?.endT).toBe(0.5);
	});

	it('cuts a diagonal at the edge it crosses first', () => {
		const clipped = clipSegment({ x: -10, y: 40 }, { x: 30, y: 80 }, BOX);

		expect(clipped?.start).toEqual({ x: 0, y: 50 });
		expect(clipped?.end).toEqual({ x: 30, y: 80 });
	});

	it('keeps a segment that runs exactly along an edge', () => {
		const clipped = clipSegment({ x: 0, y: 10 }, { x: 0, y: 90 }, BOX);

		expect(clipped).toEqual({
			start: { x: 0, y: 10 },
			end: { x: 0, y: 90 },
			startT: 0,
			endT: 1,
		});
		expect(
			clipSegment({ x: 100, y: 20 }, { x: 100, y: 120 }, BOX)?.end,
		).toEqual({ x: 100, y: 100 });
	});

	it('drops a segment parallel to an edge but just outside it', () => {
		expect(
			clipSegment({ x: -0.001, y: 10 }, { x: -0.001, y: 90 }, BOX),
		).toBeUndefined();
		expect(
			clipSegment({ x: 10, y: 100.001 }, { x: 90, y: 100.001 }, BOX),
		).toBeUndefined();
	});

	it('keeps a segment whose end lies exactly on an edge', () => {
		const clipped = clipSegment({ x: 50, y: 50 }, { x: 100, y: 50 }, BOX);

		expect(clipped).toEqual({
			start: { x: 50, y: 50 },
			end: { x: 100, y: 50 },
			startT: 0,
			endT: 1,
		});
	});

	it('keeps a segment that crosses a corner exactly', () => {
		const clipped = clipSegment({ x: -10, y: -10 }, { x: 10, y: 10 }, BOX);

		expect(clipped?.start).toEqual({ x: 0, y: 0 });
		expect(clipped?.end).toEqual({ x: 10, y: 10 });
	});

	it('reduces a segment that only grazes a corner to a single point', () => {
		const clipped = clipSegment({ x: -10, y: 10 }, { x: 10, y: -10 }, BOX);

		expect(clipped?.start).toEqual({ x: 0, y: 0 });
		expect(clipped?.end).toEqual({ x: 0, y: 0 });
		expect(clipped?.startT).toBe(clipped?.endT);
	});

	it('handles a zero-length segment inside and outside', () => {
		expect(clipSegment({ x: 5, y: 5 }, { x: 5, y: 5 }, BOX)).toBeDefined();
		expect(clipSegment({ x: 0, y: 0 }, { x: 0, y: 0 }, BOX)).toBeDefined();
		expect(clipSegment({ x: -5, y: 5 }, { x: -5, y: 5 }, BOX)).toBeUndefined();
	});

	// Plain interpolation lands at 1023.9999999999999 and 1024.0000000000002 here.
	it.each([
		{ from: { x: -8.1, y: 438.8 }, to: { x: 1170.6, y: 2.5 } },
		{ from: { x: 13.899999999999999, y: 826.3 }, to: { x: 1485.4, y: 878 } },
	])(
		'lands the cut point exactly on the edge despite rounding in $from.x',
		({ from, to }) => {
			const clipped = clipSegment(from, to, CANVAS_BOUNDS);

			expect(clipped?.end.x).toBe(1024);
			expect(clipped?.end.y).toBeGreaterThan(0);
			expect(clipped?.end.y).toBeLessThan(1024);
		},
	);

	it('returns nothing for coordinates that are not finite', () => {
		expect(
			clipSegment({ x: Number.NaN, y: 0 }, { x: 5, y: 5 }, BOX),
		).toBeUndefined();
		expect(
			clipSegment({ x: 0, y: 0 }, { x: Number.POSITIVE_INFINITY, y: 5 }, BOX),
		).toBeUndefined();
	});
});

describe('interpolateSample', () => {
	const start: InkSample = {
		x: 0,
		y: 10,
		time: 100,
		pressure: 0.2,
		tiltX: -20,
		tiltY: 10,
		azimuth: 6,
		altitude: 1,
	};
	const end: InkSample = {
		x: 10,
		y: 30,
		time: 200,
		pressure: 0.6,
		tiltX: 20,
		tiltY: 30,
		azimuth: 0.2,
		altitude: 0.5,
	};

	it('blends position, time, pressure, tilt and altitude linearly', () => {
		const middle = interpolateSample(start, end, 0.25);

		expect(middle.x).toBeCloseTo(2.5);
		expect(middle.y).toBeCloseTo(15);
		expect(middle.time).toBeCloseTo(125);
		expect(middle.pressure).toBeCloseTo(0.3);
		expect(middle.tiltX).toBeCloseTo(-10);
		expect(middle.tiltY).toBeCloseTo(15);
		expect(middle.altitude).toBeCloseTo(0.875);
	});

	it('takes the azimuth of the nearer sample instead of blending across the wrap', () => {
		expect(interpolateSample(start, end, 0.4).azimuth).toBe(6);
		expect(interpolateSample(start, end, 0.5).azimuth).toBe(0.2);
		expect(interpolateSample(start, end, 0.9).azimuth).toBe(0.2);
	});

	it('leaves out angles that neither sample has', () => {
		const middle = interpolateSample(sample(0, 0), sample(10, 10), 0.5);

		expect(Object.keys(middle).sort()).toEqual(['pressure', 'time', 'x', 'y']);
	});

	it('keeps an angle that only one sample has', () => {
		const withTilt: InkSample = { ...sample(10, 10), tiltX: 12, azimuth: 3 };

		const middle = interpolateSample(sample(0, 0), withTilt, 0.3);

		expect(middle.tiltX).toBe(12);
		expect(middle.azimuth).toBe(3);
	});
});

describe('clipSamples', () => {
	it('has no runs for no samples', () => {
		expect(clipSamples([], BOX)).toEqual([]);
	});

	it('keeps a single sample that is inside and drops one that is outside', () => {
		const inside = sample(50, 50);

		expect(clipSamples([inside], BOX)).toEqual([[inside]]);
		expect(clipSamples([sample(150, 50)], BOX)).toEqual([]);
	});

	it('keeps a single sample exactly on an edge or corner', () => {
		expect(clipSamples([sample(0, 0)], BOX)).toHaveLength(1);
		expect(clipSamples([sample(100, 50)], BOX)).toHaveLength(1);
	});

	it('returns a stroke that lies inside as one run with the original samples', () => {
		const input = [sample(10, 10, 0), sample(50, 20, 8), sample(90, 90, 16)];

		const runs = clipSamples(input, BOX);

		expect(runs).toHaveLength(1);
		expect(runs[0]).toEqual(input);
		expect(runs[0]?.[1]).toBe(input[1]);
	});

	it('returns no runs for a stroke that lies outside', () => {
		const input = [sample(-50, 10), sample(-20, 50), sample(-60, 90)];

		expect(clipSamples(input, BOX)).toEqual([]);
	});

	it('ends a stroke that leaves exactly on the edge with exact time and pressure', () => {
		const input = [sample(50, 50, 0, 0.2), sample(150, 50, 100, 0.6)];

		const [run] = clipSamples(input, BOX);

		expect(run).toHaveLength(2);
		expect(run?.[0]).toBe(input[0]);
		expect(run?.[1]).toEqual({ x: 100, y: 50, time: 50, pressure: 0.4 });
	});

	it('starts a stroke that comes in from outside on the edge', () => {
		const input = [sample(-100, 50, 0, 0.2), sample(100, 50, 200, 0.6)];

		const [run] = clipSamples(input, BOX);

		expect(run?.[0]).toEqual({ x: 0, y: 50, time: 100, pressure: 0.4 });
		expect(run?.[1]).toBe(input[1]);
	});

	it('splits a stroke that leaves and re-enters into several runs', () => {
		const input = [
			sample(50, 50, 0),
			sample(150, 50, 100),
			sample(150, 80, 150),
			sample(50, 80, 250),
			sample(50, 20, 300),
		];

		const runs = clipSamples(input, BOX);

		expect(runs).toHaveLength(2);
		expect(runs[0]?.map(({ x, y }) => [x, y])).toEqual([
			[50, 50],
			[100, 50],
		]);
		expect(runs[1]?.map(({ x, y }) => [x, y])).toEqual([
			[100, 80],
			[50, 80],
			[50, 20],
		]);
		expect(runs[1]?.[0]?.time).toBeCloseTo(200);
	});

	it('keeps a stroke whole when it runs along an edge', () => {
		const input = [sample(0, 10), sample(0, 50), sample(0, 90)];

		expect(clipSamples(input, BOX)).toEqual([input]);
	});

	it('keeps a sample that lies exactly on an edge without splitting the run', () => {
		const input = [sample(50, 50), sample(100, 50), sample(50, 80)];

		const runs = clipSamples(input, BOX);

		expect(runs).toHaveLength(1);
		expect(runs[0]).toEqual(input);
	});

	it('cuts exactly at the canvas edges of 0 and 1024', () => {
		const input = [sample(-5, 512), sample(512, 512), sample(1030, 512)];

		const [run] = clipSamples(input, CANVAS_BOUNDS);

		expect(run?.map((s) => s.x)).toEqual([0, 512, 1024]);
	});

	it('keeps the stroke from a sample on the edge going outwards as a single point', () => {
		const input = [sample(100, 50), sample(150, 50)];

		const runs = clipSamples(input, BOX);

		expect(runs).toEqual([[input[0]]]);
	});

	it('does not add a point when a stroke only grazes a corner', () => {
		const input = [sample(-10, 10), sample(10, -10)];

		const runs = clipSamples(input, BOX);

		expect(runs).toHaveLength(1);
		expect(runs[0]).toHaveLength(1);
		expect(runs[0]?.[0]).toMatchObject({ x: 0, y: 0 });
	});

	it('does not change the samples it is given', () => {
		const input = Object.freeze([
			Object.freeze(sample(50, 50)),
			Object.freeze(sample(150, 50)),
		]);

		expect(() => clipSamples(input, BOX)).not.toThrow();
		expect(input[1]?.x).toBe(150);
	});
});
