import { describe, expect, it } from 'vitest';
import { layerBounds, layerView } from './layer-view';

describe('layerView', () => {
	it('gives the buffer one pixel per device pixel', () => {
		expect(layerView(512, 2)).toEqual({
			size: 1024,
			pixelsPerUnit: 1,
			origin: { x: 0, y: 0 },
			zoom: 1,
		});
	});

	it('rounds fractional sizes to whole pixels', () => {
		expect(layerView(343.4, 3).size).toBe(1030);
	});

	it('never creates an empty buffer', () => {
		expect(layerView(0, 2).size).toBe(1);
	});

	it('treats a missing device pixel ratio as 1', () => {
		expect(layerView(300, 0).size).toBe(300);
	});

	it('zooms into the part of the canvas the view shows', () => {
		const view = layerView(512, 2, { zoom: 4, x: 100, y: 200 });
		expect(view.pixelsPerUnit).toBe(4);
		expect(layerBounds(view)).toEqual({
			minX: 100,
			minY: 200,
			maxX: 356,
			maxY: 456,
		});
	});
});
