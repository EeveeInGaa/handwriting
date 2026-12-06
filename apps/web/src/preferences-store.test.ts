import type { Timers } from '@handwriting/core';
import { describe, expect, it } from 'vitest';
import type { Preferences } from './preferences';
import { createPreferencesStore } from './preferences-store';

const initial: Preferences = {
	tool: 'pen',
	pen: { color: '#1f1f24', width: 4, opacity: 1, smoothing: 0.2 },
	eraser: { mode: 'whole', size: 16 },
	selection: { shape: 'lasso' },
	penOnly: 'auto',
	hand: 'right',
	singleKeys: true,
};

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
	return { timers, advance, pending: () => scheduled.size };
}

function setup(busy = false) {
	const saved: Preferences[] = [];
	const clock = manualTimers();
	const state = { busy };
	const store = createPreferencesStore({
		initial,
		save: (preferences) => saved.push(preferences),
		busy: () => state.busy,
		timers: clock.timers,
		retryDelay: 100,
	});
	return { store, saved, state, ...clock };
}

describe('createPreferencesStore', () => {
	it('changes the pen style, notifies and saves right away', () => {
		const { store, saved } = setup();
		let notified = 0;
		store.subscribe(() => notified++);

		store.setPen({ color: '#d03119', width: 8 });

		expect(store.getSnapshot().pen).toEqual({
			color: '#d03119',
			width: 8,
			opacity: 1,
			smoothing: 0.2,
		});
		expect(notified).toBe(1);
		expect(saved).toEqual([store.getSnapshot()]);
	});

	it('keeps the same snapshot and saves nothing when nothing changes', () => {
		const { store, saved } = setup();
		const before = store.getSnapshot();

		store.setPen({ width: 4 });
		store.setPenOnly('auto');

		expect(store.getSnapshot()).toBe(before);
		expect(saved).toEqual([]);
	});

	it('waits with saving until the stroke in progress has ended', () => {
		const { store, saved, state, advance } = setup(true);

		store.setPen({ opacity: 0.5 });
		store.setPen({ smoothing: 0.7 });
		advance(100);
		expect(saved).toEqual([]);

		state.busy = false;
		advance(100);
		expect(saved).toEqual([store.getSnapshot()]);
		expect(saved[0]?.pen).toMatchObject({ opacity: 0.5, smoothing: 0.7 });
	});

	it('turns automatic pen-only on after the first pen stroke', () => {
		const { store, saved } = setup();

		store.recordPenStroke();
		store.recordPenStroke();

		expect(store.getSnapshot().penOnly).toBe('on');
		expect(saved).toHaveLength(1);
	});

	it('keeps pen-only off once the user switched it off', () => {
		const { store } = setup();
		store.setPenOnly('off');

		store.recordPenStroke();

		expect(store.getSnapshot().penOnly).toBe('off');
	});

	it('switches the writing hand and saves it', () => {
		const { store, saved } = setup();

		store.setHand('left');
		store.setHand('left');

		expect(store.getSnapshot().hand).toBe('left');
		expect(saved).toHaveLength(1);
	});

	it('changes the eraser for the next gesture and saves it', () => {
		const { store, saved } = setup();

		store.setEraser({ mode: 'partial' });
		store.setEraser({ size: 64 });
		store.setEraser({ size: 64 });

		expect(store.getSnapshot().eraser).toEqual({ mode: 'partial', size: 64 });
		expect(saved).toHaveLength(2);
	});

	it('changes the selection shape and saves only real changes', () => {
		const { store, saved } = setup();

		store.setSelection({ shape: 'rectangle' });
		store.setSelection({ shape: 'rectangle' });

		expect(store.getSnapshot().selection).toEqual({ shape: 'rectangle' });
		expect(saved).toHaveLength(1);
	});

	it('switches the tool and notifies only on a real change', () => {
		const { store } = setup();
		let notified = 0;
		store.subscribe(() => notified++);

		store.setTool('eraser');
		store.setTool('eraser');

		expect(store.getSnapshot().tool).toBe('eraser');
		expect(notified).toBe(1);
	});

	it('stops notifying after unsubscribe', () => {
		const { store } = setup();
		let notified = 0;
		const unsubscribe = store.subscribe(() => notified++);
		unsubscribe();

		store.setPenOnly('on');

		expect(notified).toBe(0);
	});
});
