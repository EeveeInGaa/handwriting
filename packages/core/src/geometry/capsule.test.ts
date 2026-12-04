import { describe, expect, it } from 'vitest';
import type { Capsule } from './capsule';
import { capsuleBounds, capsulesAlong, segmentInCapsule } from './capsule';

const horizontal: Capsule = {
	start: { x: 10, y: 10 },
	end: { x: 30, y: 10 },
	radius: 5,
};

describe('segmentInCapsule', () => {
	it('returns the whole segment when it lies inside', () => {
		expect(
			segmentInCapsule({ x: 15, y: 9 }, { x: 25, y: 11 }, horizontal),
		).toEqual({ from: 0, to: 1 });
	});

	it('returns nothing when the segment passes by', () => {
		expect(
			segmentInCapsule({ x: 0, y: 20 }, { x: 40, y: 20 }, horizontal),
		).toBeUndefined();
	});

	it('finds the exact entry and exit through the side of the capsule', () => {
		// A vertical segment from y = 0 to y = 20 crosses the band 5 to 15.
		const span = segmentInCapsule(
			{ x: 20, y: 0 },
			{ x: 20, y: 20 },
			horizontal,
		);

		expect(span?.from).toBeCloseTo(0.25, 12);
		expect(span?.to).toBeCloseTo(0.75, 12);
	});

	it('finds the exact entry and exit through a round end', () => {
		// Along the axis, the capsule reaches from x = 5 to x = 35.
		const span = segmentInCapsule(
			{ x: 0, y: 10 },
			{ x: 40, y: 10 },
			horizontal,
		);

		expect(span?.from).toBeCloseTo(5 / 40, 12);
		expect(span?.to).toBeCloseTo(35 / 40, 12);
	});

	it('follows the round end, not the corner of a rectangle', () => {
		// The point (34, 14) lies in the bounding box but outside the end disc.
		expect(
			segmentInCapsule({ x: 34, y: 14 }, { x: 34.5, y: 14.5 }, horizontal),
		).toBeUndefined();
	});

	it('counts a segment that only touches the capsule', () => {
		const span = segmentInCapsule(
			{ x: 0, y: 15 },
			{ x: 40, y: 15 },
			horizontal,
		);

		expect(span).toBeDefined();
		expect(span?.from).toBeCloseTo(0.25, 12);
		expect(span?.to).toBeCloseTo(0.75, 12);
	});

	it('cuts a segment that starts inside and leaves', () => {
		const span = segmentInCapsule(
			{ x: 20, y: 10 },
			{ x: 20, y: 30 },
			horizontal,
		);

		expect(span?.from).toBe(0);
		expect(span?.to).toBeCloseTo(0.25, 12);
	});

	it('treats a capsule with equal ends as a disc', () => {
		const disc: Capsule = {
			start: { x: 0, y: 0 },
			end: { x: 0, y: 0 },
			radius: 2,
		};

		const span = segmentInCapsule({ x: -4, y: 0 }, { x: 4, y: 0 }, disc);

		expect(span?.from).toBeCloseTo(0.25, 12);
		expect(span?.to).toBeCloseTo(0.75, 12);
		expect(
			segmentInCapsule({ x: -4, y: 3 }, { x: 4, y: 3 }, disc),
		).toBeUndefined();
	});

	it('tests a segment of length zero as a point', () => {
		expect(
			segmentInCapsule({ x: 20, y: 14 }, { x: 20, y: 14 }, horizontal),
		).toEqual({ from: 0, to: 1 });
		expect(
			segmentInCapsule({ x: 20, y: 16 }, { x: 20, y: 16 }, horizontal),
		).toBeUndefined();
	});

	it('works for a capsule at an angle', () => {
		const diagonal: Capsule = {
			start: { x: 0, y: 0 },
			end: { x: 10, y: 10 },
			radius: 1,
		};

		expect(
			segmentInCapsule({ x: 0, y: 10 }, { x: 10, y: 0 }, diagonal),
		).toBeDefined();
		expect(
			segmentInCapsule({ x: 0, y: 3 }, { x: 3, y: 6 }, diagonal),
		).toBeUndefined();
	});
});

describe('capsuleBounds', () => {
	it('grows the bounds of the axis by the radius', () => {
		expect(capsuleBounds(horizontal)).toEqual({
			minX: 5,
			minY: 5,
			maxX: 35,
			maxY: 15,
		});
	});
});

describe('capsulesAlong', () => {
	it('gives one capsule per step of the path', () => {
		const path = [
			{ x: 0, y: 0 },
			{ x: 5, y: 0 },
			{ x: 5, y: 5 },
		];

		expect(capsulesAlong(path, 2)).toEqual([
			{ start: path[0], end: path[1], radius: 2 },
			{ start: path[1], end: path[2], radius: 2 },
		]);
	});

	it('gives a disc for a single point and nothing for no points', () => {
		const point = { x: 1, y: 2 };

		expect(capsulesAlong([point], 3)).toEqual([
			{ start: point, end: point, radius: 3 },
		]);
		expect(capsulesAlong([], 3)).toEqual([]);
	});
});
