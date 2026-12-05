import { describe, expect, it } from 'vitest';
import { STYLE } from './fixtures';
import { applyAffine } from './geometry/affine';
import type { Stroke } from './model';
import { CANVAS_SIZE } from './model';
import type { FrameLayout } from './selection-transform';
import {
	handleAt,
	keepsOnCanvas,
	MIN_SELECTION_SIZE,
	rotateTransform,
	scaleFactor,
	scaleTransform,
	selectionFrame,
	snapAngle,
	transformStroke,
} from './selection-transform';

const LAYOUT: FrameLayout = { gap: 6, stem: 24, rotateSide: 'top' };
const BOUNDS = { minX: 100, minY: 100, maxX: 200, maxY: 160 };

function fragment(): Stroke {
	return {
		type: 'stroke',
		id: 'piece',
		style: { ...STYLE, smoothing: 0 },
		samples: [
			{ x: 10, y: 0, time: 0, pressure: 0.5, tiltX: 30, tiltY: 0, azimuth: 0 },
			{ x: 20, y: 0, time: 8, pressure: 0.5 },
		],
	};
}

describe('selection frame', () => {
	it('puts the corner handles on the frame and the rotation handle on a stem', () => {
		const { frame, handles, stemBase } = selectionFrame(BOUNDS, LAYOUT);
		expect(frame).toEqual({ minX: 94, minY: 94, maxX: 206, maxY: 166 });
		expect(handles.se).toEqual({ x: 206, y: 166 });
		expect(stemBase).toEqual({ x: 150, y: 94 });
		expect(handles.rotate).toEqual({ x: 150, y: 70 });
		const below = selectionFrame(BOUNDS, { ...LAYOUT, rotateSide: 'bottom' });
		expect(below.handles.rotate).toEqual({ x: 150, y: 190 });
	});

	it('keeps handles on the canvas when the selection touches its edge', () => {
		const edge = { minX: 0, minY: 2, maxX: CANVAS_SIZE, maxY: 50 };
		const { handles } = selectionFrame(edge, LAYOUT);
		expect(handles.nw).toEqual({ x: 0, y: 0 });
		expect(handles.rotate.y).toBe(0);
		expect(handles.se.x).toBe(CANVAS_SIZE);
	});

	it('finds the nearest handle within the radius, but none inside the ink', () => {
		expect(handleAt(BOUNDS, LAYOUT, { x: 208, y: 168 }, 10)).toBe('se');
		expect(handleAt(BOUNDS, LAYOUT, { x: 150, y: 72 }, 10)).toBe('rotate');
		expect(handleAt(BOUNDS, LAYOUT, { x: 300, y: 300 }, 10)).toBeUndefined();
		// A corner of the ink lies within reach of the handle, but moves instead.
		expect(handleAt(BOUNDS, LAYOUT, { x: 199, y: 159 }, 10)).toBeUndefined();
	});
});

describe('scale factor', () => {
	const anchor = { x: 100, y: 100 };
	const start = { x: 200, y: 200 };
	const hull = [anchor, start];

	it('is the share of the diagonal the pointer covers', () => {
		const bounds = { minX: 100, minY: 100, maxX: 200, maxY: 200 };
		expect(scaleFactor(anchor, start, { x: 300, y: 300 }, bounds, hull)).toBe(
			2,
		);
		expect(scaleFactor(anchor, start, { x: 150, y: 150 }, bounds, hull)).toBe(
			0.5,
		);
	});

	it('stops at the canvas edge and at the smallest size', () => {
		const bounds = { minX: 100, minY: 100, maxX: 200, maxY: 200 };
		const far = scaleFactor(anchor, start, { x: 9000, y: 9000 }, bounds, hull);
		expect(applyAffine(scaleTransform(anchor, far).matrix, start).x).toBe(
			CANVAS_SIZE,
		);
		const small = scaleFactor(anchor, start, { x: 0, y: 0 }, bounds, hull);
		expect(small * 100).toBe(MIN_SELECTION_SIZE);
	});
});

describe('rotation', () => {
	it('snaps onto a quarter turn within 4 degrees', () => {
		const degrees = (value: number) => (value * Math.PI) / 180;
		expect(snapAngle(degrees(87))).toBe(Math.PI / 2);
		expect(snapAngle(degrees(-3))).toBe(0);
		expect(snapAngle(degrees(80))).toBeCloseTo(degrees(80));
	});

	it('tells whether a transform keeps the points on the canvas', () => {
		const pivot = { x: 50, y: 50 };
		const points = [
			{ x: 0, y: 50 },
			{ x: 100, y: 50 },
		];
		expect(
			keepsOnCanvas(rotateTransform(pivot, Math.PI / 2).matrix, points),
		).toBe(true);
		const corner = [{ x: 0, y: 0 }];
		expect(
			keepsOnCanvas(rotateTransform(pivot, Math.PI / 4).matrix, corner),
		).toBe(false);
	});
});

describe('transformed stroke', () => {
	it('turns the pen angles with the ink and keeps the smoothing', () => {
		const turned = transformStroke(
			fragment(),
			rotateTransform({ x: 0, y: 0 }, Math.PI / 2),
		);
		const [first, second] = turned.samples;
		expect(first?.x).toBeCloseTo(0);
		expect(first?.y).toBeCloseTo(10);
		expect(first?.azimuth).toBeCloseTo(Math.PI / 2);
		expect(first?.tiltX).toBeCloseTo(0);
		expect(first?.tiltY).toBeCloseTo(30);
		expect(second?.tiltX).toBeUndefined();
		expect(turned.style).toEqual(fragment().style);
		expect(turned.id).toBe('piece');
	});

	it('grows the width with the scale and keeps the pen angles', () => {
		const scaled = transformStroke(
			fragment(),
			scaleTransform({ x: 0, y: 0 }, 2),
		);
		expect(scaled.style.width).toBe(STYLE.width * 2);
		expect(scaled.samples[0]).toMatchObject({ x: 20, tiltX: 30, azimuth: 0 });
	});
});
