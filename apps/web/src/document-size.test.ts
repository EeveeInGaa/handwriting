import type { StrokeStyle, Timers } from '@handwriting/core';
import {
	addElementsCommand,
	createEditorStore,
	createStroke,
} from '@handwriting/core';
import { describe, expect, it, vi } from 'vitest';
import { createDocumentSize } from './document-size';

const style: StrokeStyle = {
	color: '#1f1f24',
	width: 4,
	opacity: 1,
	smoothing: 0.2,
};

function setup() {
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
	const store = createEditorStore({ clock: { now: () => 1000 } });
	let id = 0;
	function add(apply: 'execute' | 'preview'): void {
		const stroke = createStroke(
			[{ x: 10, y: 10, time: 0, pressure: 0.5 }],
			style,
			() => `id-${++id}`,
		);
		store[apply](addElementsCommand(store.getSnapshot().document, [stroke]));
	}
	const draw = () => add('execute');
	return {
		size: createDocumentSize({ store, timers }),
		store,
		draw,
		preview: () => add('preview'),
		advance,
		pending,
	};
}

describe('createDocumentSize', () => {
	it('knows nothing and holds nothing while switched off', () => {
		const { size, draw, advance, pending } = setup();

		draw();
		advance(1000);

		expect(size.getSnapshot()).toBeUndefined();
		expect(pending.size).toBe(0);
	});

	it('measures at once when switched on', () => {
		const { size } = setup();

		size.setEnabled(true);

		expect(size.getSnapshot()).toBeGreaterThan(0);
	});

	it('measures a change after the document has rested, once for a burst', () => {
		const { size, draw, advance } = setup();
		size.setEnabled(true);
		const empty = size.getSnapshot() ?? 0;
		const listener = vi.fn();
		size.subscribe(listener);

		draw();
		draw();
		expect(size.getSnapshot()).toBe(empty);
		advance(300);

		expect(size.getSnapshot()).toBeGreaterThan(empty);
		expect(listener).toHaveBeenCalledTimes(1);
	});

	it('does not measure while a gesture previews changes', () => {
		const { size, store, preview, advance } = setup();
		size.setEnabled(true);
		const empty = size.getSnapshot();

		store.beginGesture();
		preview();
		advance(1000);

		expect(size.getSnapshot()).toBe(empty);
	});

	it('forgets the size and stops listening when switched off', () => {
		const { size, draw, advance, pending } = setup();
		size.setEnabled(true);
		draw();

		size.setEnabled(false);
		advance(1000);

		expect(size.getSnapshot()).toBeUndefined();
		expect(pending.size).toBe(0);
	});
});
