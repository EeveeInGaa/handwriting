import { createViewStore, FIT_VIEW, MAX_ZOOM } from '@handwriting/core';
import { describe, expect, it } from 'vitest';
import { createViewActions } from './view-actions';

function setup(busy = false) {
	const view = createViewStore();
	return { view, actions: createViewActions({ view, busy: () => busy }) };
}

describe('createViewActions', () => {
	it('zooms in around the middle of what the paper shows', () => {
		const { view, actions } = setup();
		actions.zoomIn();
		expect(view.getSnapshot()).toEqual({ zoom: 2, x: 256, y: 256 });
		actions.zoomIn();
		expect(view.getSnapshot()).toEqual({ zoom: 4, x: 384, y: 384 });
	});

	it('zooms out again to where it started and stops at the limits', () => {
		const { view, actions } = setup();
		actions.zoomIn();
		actions.zoomOut();
		actions.zoomOut();
		expect(view.getSnapshot()).toEqual(FIT_VIEW);
		for (let press = 0; press < 5; press++) actions.zoomIn();
		expect(view.getSnapshot().zoom).toBe(MAX_ZOOM);
	});

	it('fits the whole page', () => {
		const { view, actions } = setup();
		view.set({ zoom: 3, x: 100, y: 500 });
		actions.fit();
		expect(view.getSnapshot()).toEqual(FIT_VIEW);
	});

	it('leaves the view alone during a gesture', () => {
		const { view, actions } = setup(true);
		actions.zoomIn();
		actions.fit();
		expect(view.getSnapshot()).toEqual(FIT_VIEW);
	});
});
