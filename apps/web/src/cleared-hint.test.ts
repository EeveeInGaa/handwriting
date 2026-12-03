import type { InkSample, StrokeStyle } from '@handwriting/core';
import { createEditorStore, createPenController } from '@handwriting/core';
import { describe, expect, it, vi } from 'vitest';
import type { Timers } from './cleared-hint';
import { createClearedHint } from './cleared-hint';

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
	const pending = new Map<number, { at: number; callback: () => void }>();
	const timers: Timers = {
		setTimeout(callback, delay) {
			pending.set(nextHandle, { at: now + delay, callback });
			return nextHandle++;
		},
		clearTimeout(handle) {
			pending.delete(handle);
		},
	};
	function advance(ms: number): void {
		now += ms;
		for (const [handle, timer] of [...pending]) {
			if (timer.at <= now) {
				pending.delete(handle);
				timer.callback();
			}
		}
	}
	return { timers, advance };
}

function setup() {
	let id = 0;
	const store = createEditorStore({ clock: { now: () => 1000 } });
	const pen = createPenController({ store, nextId: () => `id-${++id}` });
	const { timers, advance } = manualTimers();
	const hint = createClearedHint({ store, timers, duration: 5000 });

	function drawStroke(): void {
		pen.begin(sample(100, 0), style);
		pen.move([sample(200, 10)]);
		pen.end();
	}

	function clear(): void {
		drawStroke();
		store.clear();
		hint.show();
	}

	return { store, hint, advance, drawStroke, clear };
}

describe('createClearedHint', () => {
	it('shows after a clear and hides after its duration', () => {
		const { hint, advance, clear } = setup();
		clear();
		expect(hint.getSnapshot()).toBe(true);

		advance(4999);
		expect(hint.getSnapshot()).toBe(true);
		advance(1);
		expect(hint.getSnapshot()).toBe(false);
	});

	it('notifies listeners when it shows and hides', () => {
		const { hint, advance, clear } = setup();
		const listener = vi.fn();
		hint.subscribe(listener);

		clear();
		advance(5000);

		expect(listener).toHaveBeenCalledTimes(2);
	});

	it('hides as soon as the document changes, so its Undo only undoes the clear', () => {
		const { store, hint, clear, drawStroke } = setup();
		clear();
		drawStroke();
		expect(hint.getSnapshot()).toBe(false);

		clear();
		store.undo();
		expect(hint.getSnapshot()).toBe(false);
	});

	it('pauses while held and restarts the full countdown when released', () => {
		const { hint, advance, clear } = setup();
		clear();
		advance(4000);
		hint.pause();
		hint.pause();
		advance(10000);
		expect(hint.getSnapshot()).toBe(true);

		hint.resume();
		advance(10000);
		expect(hint.getSnapshot()).toBe(true);

		hint.resume();
		advance(4999);
		expect(hint.getSnapshot()).toBe(true);
		advance(1);
		expect(hint.getSnapshot()).toBe(false);
	});

	it('forgets earlier holds once it is hidden', () => {
		const { hint, advance, clear } = setup();
		clear();
		hint.pause();
		hint.hide();

		clear();
		advance(5000);
		expect(hint.getSnapshot()).toBe(false);
	});

	it('ignores pause and resume while hidden', () => {
		const { hint, advance, clear } = setup();
		hint.pause();
		hint.resume();
		clear();

		advance(5000);
		expect(hint.getSnapshot()).toBe(false);
	});
});
