import type { InkSample, StrokeStyle, Timers } from '@handwriting/core';
import {
	createEditorStore,
	createPenController,
	createSelectionController,
	createViewStore,
	zoomAround,
} from '@handwriting/core';
import { describe, expect, it } from 'vitest';
import {
	ANNOUNCE_DELAY,
	ANNOUNCE_HOLD,
	createAnnouncer,
	ZOOM_DELAY,
} from './announcer';
import { createPageFullNotice } from './page-full-notice';
import { defaultPreferences } from './preferences';
import { createPreferencesStore } from './preferences-store';

const style: StrokeStyle = {
	color: '#1f1f24',
	width: 4,
	opacity: 1,
	smoothing: 0.2,
};

function sample(x: number, time: number): InkSample {
	return { x, y: 100, time, pressure: 0.5 };
}

/** Timers that run only when the test advances them. */
function manualTimers() {
	let now = 0;
	let nextHandle = 1;
	const scheduled = new Map<number, { at: number; run: () => void }>();
	const timers: Timers = {
		setTimeout(callback, delay) {
			const handle = nextHandle++;
			scheduled.set(handle, { at: now + delay, run: callback });
			return handle;
		},
		clearTimeout(handle) {
			scheduled.delete(handle);
		},
	};
	function advance(ms: number): void {
		now += ms;
		for (const [handle, timer] of [...scheduled]) {
			if (timer.at <= now) {
				scheduled.delete(handle);
				timer.run();
			}
		}
	}
	return { timers, advance };
}

function setup() {
	let id = 0;
	const store = createEditorStore({ clock: { now: () => 1000 } });
	const { timers, advance } = manualTimers();
	const nextId = () => `id-${++id}`;
	const pen = createPenController({ store, nextId, timers });
	const selection = createSelectionController({ store, nextId });
	const view = createViewStore();
	const preferences = createPreferencesStore({
		initial: defaultPreferences([{ id: 'graphite', color: '#1f1f24' }]),
		save: () => undefined,
		busy: () => false,
		timers,
	});
	const pageFull = createPageFullNotice({ store, timers });
	const announcer = createAnnouncer({
		store,
		selection,
		preferences,
		view,
		pageFull,
		timers,
	});

	function drawStroke(): void {
		pen.begin(sample(100, 0), style, 1);
		pen.move([sample(200, 10)]);
		pen.end();
	}
	/** Lets the announcement through, as the delay does in the app. */
	function message(): string {
		advance(ANNOUNCE_DELAY);
		return announcer.getSnapshot().message;
	}

	return {
		store,
		selection,
		view,
		preferences,
		announcer,
		pageFull,
		drawStroke,
		message,
		advance,
	};
}

describe('createAnnouncer', () => {
	it('announces a finished stroke with the number of strokes', () => {
		const { drawStroke, message } = setup();
		drawStroke();
		expect(message()).toBe('Stroke added, 1 stroke on the page');
		drawStroke();
		expect(message()).toBe('Stroke added, 2 strokes on the page');
	});

	it('says nothing while a stroke is still being drawn', () => {
		const { announcer, advance } = setup();
		advance(ANNOUNCE_DELAY);
		expect(announcer.getSnapshot().message).toBe('');
	});

	it('announces undo, redo and clear as what they are', () => {
		const { drawStroke, announcer, store, message } = setup();
		drawStroke();
		message();
		announcer.because('undo', () => store.undo());
		expect(message()).toBe('Undone, page empty');
		announcer.because('redo', () => store.redo());
		expect(message()).toBe('Redone, 1 stroke on the page');
		announcer.because('clear', () => store.clear());
		expect(message()).toBe('Canvas cleared');
	});

	it('announces the tool and the number of selected strokes in one go', () => {
		const { drawStroke, selection, preferences, message } = setup();
		drawStroke();
		message();
		preferences.setTool('select');
		selection.selectAll();
		expect(message()).toBe('Select tool. 1 stroke selected');
	});

	it('announces when the selection ends', () => {
		const { drawStroke, selection, message } = setup();
		drawStroke();
		selection.selectAll();
		message();
		selection.deselect();
		expect(message()).toBe('Selection cleared');
	});

	it('announces a change of paper without calling it a stroke', () => {
		const { store, message } = setup();
		const { paper } = store.getSnapshot().document;
		store.setPaper({ ...paper, pattern: 'dots' });
		expect(message()).toBe('Paper changed');
	});

	it('announces the zoom only where it stops, and not a pan', () => {
		const { view, announcer, advance } = setup();
		for (const factor of [1.2, 1.2, 1.2]) {
			view.set(zoomAround(view.getSnapshot(), { x: 500, y: 500 }, factor));
			advance(ZOOM_DELAY / 5);
		}
		expect(announcer.getSnapshot().message).toBe('');
		advance(ZOOM_DELAY);
		advance(ANNOUNCE_DELAY);
		expect(announcer.getSnapshot().message).toBe('Zoom 173%');

		advance(ANNOUNCE_HOLD);
		const { x, y, zoom } = view.getSnapshot();
		view.set({ zoom, x: x + 10, y });
		advance(ZOOM_DELAY);
		advance(ANNOUNCE_DELAY);
		expect(announcer.getSnapshot().message).toBe('');
	});

	it('says when copies did not fit on the page', () => {
		const { pageFull, message } = setup();
		pageFull.show();
		expect(message()).toBe('Page full, nothing was added');
	});

	it('announces switching single-key shortcuts', () => {
		const { preferences, message } = setup();
		preferences.setSingleKeys(false);
		expect(message()).toBe('Single-key shortcuts off');
	});

	it('clears the text after a while, so the same text can be read again', () => {
		const { drawStroke, announcer, message, advance } = setup();
		drawStroke();
		message();
		advance(ANNOUNCE_HOLD);
		expect(announcer.getSnapshot().message).toBe('');
	});

	it('keeps the stroke count of the committed page for the description', () => {
		const { drawStroke, announcer } = setup();
		expect(announcer.getSnapshot().strokes).toBe(0);
		drawStroke();
		expect(announcer.getSnapshot().strokes).toBe(1);
	});
});
