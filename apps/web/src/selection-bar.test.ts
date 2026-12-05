import { describe, expect, it } from 'vitest';
import { BAR_GAP, BAR_HEIGHT, barPlacement, rotateSide } from './selection-bar';

// One unit per screen point: the paper is 1024 points wide.
const SCALE = 1;

describe('selection action bar', () => {
	it('sits above the frame, centered on it, with the rotation handle below', () => {
		const bounds = { minX: 400, minY: 300, maxX: 600, maxY: 400 };
		const placement = barPlacement(bounds, SCALE, 200);
		expect(placement).toEqual({
			side: 'above',
			left: 400,
			top: 300 - 6 - BAR_GAP - BAR_HEIGHT,
		});
		expect(rotateSide(bounds, SCALE)).toBe('bottom');
	});

	it('flips below the frame near the top of the paper, beyond the rotation handle', () => {
		const bounds = { minX: 400, minY: 20, maxX: 600, maxY: 100 };
		expect(rotateSide(bounds, SCALE)).toBe('bottom');
		expect(barPlacement(bounds, SCALE, 200)).toMatchObject({
			side: 'below',
			top: 106 + BAR_GAP + 28 + 6,
		});
	});

	it('puts the rotation handle on top at the bottom of the paper, and the bar above it', () => {
		const bounds = { minX: 400, minY: 500, maxX: 600, maxY: 1020 };
		expect(rotateSide(bounds, SCALE)).toBe('top');
		expect(barPlacement(bounds, SCALE, 200)).toMatchObject({
			side: 'above',
			top: 494 - 28 - 6 - BAR_GAP - BAR_HEIGHT,
		});
	});

	it('lies over the frame when there is no room above or below', () => {
		const bounds = { minX: 0, minY: 10, maxX: 1024, maxY: 1014 };
		const placement = barPlacement(bounds, SCALE, 200);
		expect(placement.side).toBe('inside');
		expect(placement.top).toBeGreaterThanOrEqual(0);
		expect(rotateSide(bounds, SCALE)).toBe('bottom');
	});

	it('stays on the paper at its left and right edge', () => {
		const left = { minX: 0, minY: 500, maxX: 40, maxY: 540 };
		expect(barPlacement(left, SCALE, 200).left).toBe(0);
		const right = { minX: 1000, minY: 500, maxX: 1024, maxY: 540 };
		expect(barPlacement(right, SCALE, 200).left).toBe(824);
	});

	it('converts document units to screen points with the zoom', () => {
		// The paper is 512 points wide: 2 units per point.
		const bounds = { minX: 400, minY: 400, maxX: 600, maxY: 500 };
		expect(barPlacement(bounds, 2, 100)).toEqual({
			side: 'above',
			left: 200,
			top: 200 - 6 - BAR_GAP - BAR_HEIGHT,
		});
	});
});
