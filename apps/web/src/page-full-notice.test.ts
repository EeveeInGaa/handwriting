import type { InkDocument, Timers } from '@handwriting/core';
import { createEditorStore } from '@handwriting/core';
import { describe, expect, it, vi } from 'vitest';
import { createPageFullNotice } from './page-full-notice';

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
	const store = createEditorStore({ clock: { now: () => 1000 } });
	const { timers, advance } = manualTimers();
	const notice = createPageFullNotice({ store, timers, duration: 5000 });
	return { store, notice, advance };
}

describe('createPageFullNotice', () => {
	it('shows for a while and then goes', () => {
		const { notice, advance } = setup();
		expect(notice.getSnapshot()).toBe(false);

		notice.show();
		advance(4999);
		expect(notice.getSnapshot()).toBe(true);
		advance(1);
		expect(notice.getSnapshot()).toBe(false);
	});

	it('starts over and tells its listeners when it happens again', () => {
		const { notice, advance } = setup();
		const listener = vi.fn();
		notice.subscribe(listener);

		notice.show();
		advance(3000);
		notice.show();
		advance(3000);

		expect(notice.getSnapshot()).toBe(true);
		expect(listener).toHaveBeenCalledTimes(2);
	});

	it('goes as soon as the page changes, because there may be room again', () => {
		const { store, notice } = setup();
		notice.show();

		const { paper }: InkDocument = store.getSnapshot().document;
		store.setPaper({ ...paper, pattern: 'dots' });

		expect(notice.getSnapshot()).toBe(false);
	});
});
