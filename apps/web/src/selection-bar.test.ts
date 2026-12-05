import { describe, expect, it } from 'vitest';
import type { PaperScreen } from './selection-bar';
import { BAR_GAP, BAR_HEIGHT, barPlacement, rotateSide } from './selection-bar';

// One unit per screen point: the paper is 1024 points wide and shows the whole canvas.
const SCALE: PaperScreen = {
	origin: { x: 0, y: 0 },
	unitsPerPixel: 1,
	size: 1024,
};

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
		expect(placement?.side).toBe('inside');
		expect(placement?.top).toBeGreaterThanOrEqual(0);
		expect(rotateSide(bounds, SCALE)).toBe('bottom');
	});

	it('stays on the paper at its left and right edge', () => {
		const left = { minX: 0, minY: 500, maxX: 40, maxY: 540 };
		expect(barPlacement(left, SCALE, 200)?.left).toBe(0);
		const right = { minX: 1000, minY: 500, maxX: 1024, maxY: 540 };
		expect(barPlacement(right, SCALE, 200)?.left).toBe(824);
	});

	it('converts document units to screen points with the zoom', () => {
		// The paper is 512 points wide: 2 units per point.
		const bounds = { minX: 400, minY: 400, maxX: 600, maxY: 500 };
		expect(
			barPlacement(
				bounds,
				{ origin: { x: 0, y: 0 }, unitsPerPixel: 2, size: 512 },
				100,
			),
		).toEqual({
			side: 'above',
			left: 200,
			top: 200 - 6 - BAR_GAP - BAR_HEIGHT,
		});
	});

	it('follows the view: zoomed in, the frame sits where the paper shows it', () => {
		// Zoom 4 on a 512-point paper: half a unit per point, from (200, 200).
		const zoomed: PaperScreen = {
			origin: { x: 200, y: 200 },
			unitsPerPixel: 0.5,
			size: 512,
		};
		const bounds = { minX: 300, minY: 300, maxX: 340, maxY: 320 };
		expect(barPlacement(bounds, zoomed, 100)).toEqual({
			side: 'above',
			left: 190,
			top: 200 - 6 - BAR_GAP - BAR_HEIGHT,
		});
	});

	it('shows no bar when the paper shows no part of the frame', () => {
		const zoomed: PaperScreen = {
			origin: { x: 600, y: 600 },
			unitsPerPixel: 0.5,
			size: 512,
		};
		expect(
			barPlacement({ minX: 10, minY: 10, maxX: 50, maxY: 50 }, zoomed, 100),
		).toBeUndefined();
	});
});
