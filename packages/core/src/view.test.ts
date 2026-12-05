import { describe, expect, it } from 'vitest';
import { CANVAS_SIZE } from './model';
import {
	clampView,
	createViewStore,
	FIT_VIEW,
	isFit,
	MAX_ZOOM,
	panBy,
	visibleBounds,
	zoomAround,
} from './view';

describe('clampView', () => {
	it('keeps the zoom between fit and the largest zoom', () => {
		expect(clampView({ zoom: 0.5, x: 0, y: 0 }).zoom).toBe(1);
		expect(clampView({ zoom: 20, x: 0, y: 0 }).zoom).toBe(MAX_ZOOM);
	});

	it('keeps the view on the canvas', () => {
		expect(clampView({ zoom: 2, x: -10, y: 900 })).toEqual({
			zoom: 2,
			x: 0,
			y: CANVAS_SIZE / 2,
		});
	});

	it('shows the whole canvas at fit, wherever the view was', () => {
		expect(clampView({ zoom: 1, x: 300, y: 300 })).toEqual(FIT_VIEW);
	});

	it('falls back to fit for values that are not numbers', () => {
		expect(clampView({ zoom: Number.NaN, x: Number.NaN, y: 0 })).toEqual(
			FIT_VIEW,
		);
	});
});

describe('zoomAround', () => {
	it('keeps the focus where it is on the paper', () => {
		const focus = { x: 256, y: 768 };
		const view = zoomAround(FIT_VIEW, focus, 2);
		expect(view.zoom).toBe(2);
		// At fit the focus sits at a quarter of the width and three quarters of the height.
		expect((focus.x - view.x) * view.zoom).toBeCloseTo(256);
		expect((focus.y - view.y) * view.zoom).toBeCloseTo(768);
	});

	it('zooming in and out again around the same point returns to the view', () => {
		const start = { zoom: 2, x: 100, y: 200 };
		const focus = { x: 300, y: 400 };
		const back = zoomAround(zoomAround(start, focus, 1.5), focus, 1 / 1.5);
		expect(back.zoom).toBeCloseTo(2);
		expect(back.x).toBeCloseTo(100);
		expect(back.y).toBeCloseTo(200);
	});

	it('stops at the largest zoom', () => {
		expect(zoomAround({ zoom: 6, x: 0, y: 0 }, { x: 0, y: 0 }, 4).zoom).toBe(
			MAX_ZOOM,
		);
	});

	it('zooming out near an edge stays on the canvas', () => {
		const view = zoomAround(
			{ zoom: 4, x: 768, y: 768 },
			{ x: 1000, y: 1000 },
			0.5,
		);
		expect(view).toEqual({ zoom: 2, x: 512, y: 512 });
	});
});

describe('panBy', () => {
	it('moves the content, so the view moves the other way', () => {
		expect(panBy({ zoom: 2, x: 200, y: 200 }, { x: 50, y: -20 })).toEqual({
			zoom: 2,
			x: 150,
			y: 220,
		});
	});

	it('does nothing at fit', () => {
		expect(panBy(FIT_VIEW, { x: 50, y: 50 })).toEqual(FIT_VIEW);
	});
});

describe('visibleBounds', () => {
	it('is the part of the canvas the paper shows', () => {
		expect(visibleBounds({ zoom: 4, x: 100, y: 300 })).toEqual({
			minX: 100,
			minY: 300,
			maxX: 356,
			maxY: 556,
		});
	});
});

describe('isFit', () => {
	it('is true only for the whole canvas', () => {
		expect(isFit(FIT_VIEW)).toBe(true);
		expect(isFit({ zoom: 2, x: 0, y: 0 })).toBe(false);
	});
});

describe('createViewStore', () => {
	it('notifies after a change, clamped to the canvas', () => {
		const store = createViewStore();
		let calls = 0;
		store.subscribe(() => calls++);
		store.set({ zoom: 2, x: 2000, y: 0 });
		expect(store.getSnapshot()).toEqual({ zoom: 2, x: 512, y: 0 });
		expect(calls).toBe(1);
	});

	it('stays silent and keeps the same object when nothing changes', () => {
		const store = createViewStore();
		const before = store.getSnapshot();
		let calls = 0;
		store.subscribe(() => calls++);
		store.set({ zoom: 1, x: 40, y: 40 });
		expect(store.getSnapshot()).toBe(before);
		expect(calls).toBe(0);
	});

	it('stops notifying after unsubscribing', () => {
		const store = createViewStore();
		let calls = 0;
		const unsubscribe = store.subscribe(() => calls++);
		unsubscribe();
		store.set({ zoom: 3, x: 0, y: 0 });
		expect(calls).toBe(0);
	});
});
