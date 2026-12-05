import { describe, expect, it } from 'vitest';
import type { PointerSampleSource } from './normalize';
import { screenToDocument, toInkSample } from './normalize';

function pointer(
	overrides: Partial<PointerSampleSource> = {},
): PointerSampleSource {
	return {
		clientX: 0,
		clientY: 0,
		timeStamp: 0,
		pointerType: 'mouse',
		pressure: 0.5,
		tiltX: 0,
		tiltY: 0,
		...overrides,
	};
}

describe('screenToDocument', () => {
	it('maps a canvas shown at 512 pixels onto the 1024-unit document', () => {
		const transform = screenToDocument({ left: 100, top: 50, width: 512 });
		const sample = toInkSample(
			pointer({ clientX: 100, clientY: 306 }),
			transform,
		);

		expect(transform.unitsPerPixel).toBe(2);
		expect(sample).toMatchObject({ x: 0, y: 512 });
	});

	it('maps into the part of the canvas a zoomed view shows', () => {
		const transform = screenToDocument(
			{ left: 100, top: 50, width: 512 },
			{ zoom: 4, x: 200, y: 300 },
		);
		const sample = toInkSample(
			pointer({ clientX: 356, clientY: 50 }),
			transform,
		);

		// Half a unit per pixel: 256 pixels to the right is 128 units from the view's left edge.
		expect(transform.unitsPerPixel).toBe(0.5);
		expect(sample).toMatchObject({ x: 328, y: 300 });
	});

	it('falls back to a unit scale for a canvas without width', () => {
		expect(screenToDocument({ left: 0, top: 0, width: 0 }).unitsPerPixel).toBe(
			1,
		);
	});
});

describe('toInkSample', () => {
	const identity = screenToDocument({ left: 0, top: 0, width: 1024 });

	it('keeps position, time and pressure of a mouse without angles', () => {
		const sample = toInkSample(
			pointer({ clientX: 10, clientY: 20, timeStamp: 1234.5, tiltX: 30 }),
			identity,
		);

		expect(sample).toEqual({ x: 10, y: 20, time: 1234.5, pressure: 0.5 });
	});

	it('keeps the angles of a pen', () => {
		const sample = toInkSample(
			pointer({
				pointerType: 'pen',
				pressure: 0.8,
				tiltX: -20,
				tiltY: 45,
				altitudeAngle: 1,
				azimuthAngle: 2,
			}),
			identity,
		);

		expect(sample).toEqual({
			x: 0,
			y: 0,
			time: 0,
			pressure: 0.8,
			tiltX: -20,
			tiltY: 45,
			altitude: 1,
			azimuth: 2,
		});
	});

	it('clamps values to the ranges a document accepts', () => {
		const sample = toInkSample(
			pointer({
				pointerType: 'pen',
				pressure: 1.5,
				tiltX: -120,
				tiltY: 95,
				altitudeAngle: 2,
				azimuthAngle: 7,
			}),
			identity,
		);

		expect(sample).toMatchObject({
			pressure: 1,
			tiltX: -90,
			tiltY: 90,
			altitude: Math.PI / 2,
			azimuth: 2 * Math.PI,
		});
	});

	it('leaves out angles a pen does not report', () => {
		const sample = toInkSample(
			pointer({ pointerType: 'pen', tiltX: Number.NaN }),
			identity,
		);

		expect(sample).not.toHaveProperty('tiltX');
		expect(sample).not.toHaveProperty('altitude');
		expect(sample).not.toHaveProperty('azimuth');
		expect(sample).toHaveProperty('tiltY', 0);
	});

	it('uses a medium pressure when the device reports none', () => {
		expect(toInkSample(pointer({ pressure: Number.NaN }), identity)).toEqual(
			expect.objectContaining({ pressure: 0.5 }),
		);
	});
});
