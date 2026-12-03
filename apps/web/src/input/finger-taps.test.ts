import { describe, expect, it } from 'vitest';
import type { FingerTap } from './finger-taps';
import { attachFingerTaps, createFingerTapDetector } from './finger-taps';

describe('createFingerTapDetector', () => {
	it('turns a two-finger tap into undo', () => {
		const taps = createFingerTapDetector();
		taps.down(1, 'touch', 100, 100, 0);
		taps.down(2, 'touch', 160, 100, 30);

		expect(taps.up(1, 120)).toBeUndefined();
		expect(taps.up(2, 140)).toBe('undo');
	});

	it('turns a three-finger tap into redo', () => {
		const taps = createFingerTapDetector();
		taps.down(1, 'touch', 100, 100, 0);
		taps.down(2, 'touch', 160, 100, 20);
		taps.down(3, 'touch', 220, 100, 40);
		taps.up(2, 150);
		taps.up(1, 160);

		expect(taps.up(3, 170)).toBe('redo');
	});

	it('counts the most fingers down at once, even when they lift one by one', () => {
		const taps = createFingerTapDetector();
		taps.down(1, 'touch', 100, 100, 0);
		taps.down(2, 'touch', 160, 100, 10);
		taps.down(3, 'touch', 220, 100, 20);
		taps.up(3, 100);
		taps.up(2, 110);

		expect(taps.up(1, 120)).toBe('redo');
	});

	it('ignores a single finger and four fingers', () => {
		const single = createFingerTapDetector();
		single.down(1, 'touch', 100, 100, 0);
		expect(single.up(1, 50)).toBeUndefined();

		const four = createFingerTapDetector();
		for (const id of [1, 2, 3, 4]) four.down(id, 'touch', id * 50, 100, id);
		for (const id of [1, 2, 3]) four.up(id, 100);
		expect(four.up(4, 110)).toBeUndefined();
	});

	it('ignores fingers that stay down too long', () => {
		const taps = createFingerTapDetector();
		taps.down(1, 'touch', 100, 100, 0);
		taps.down(2, 'touch', 160, 100, 20);
		taps.up(1, 300);

		expect(taps.up(2, 351)).toBeUndefined();
	});

	it('ignores fingers that move further than the slop', () => {
		const taps = createFingerTapDetector();
		taps.down(1, 'touch', 100, 100, 0);
		taps.down(2, 'touch', 160, 100, 20);
		taps.move(1, 106, 106);
		expect(taps.multiFingerTapPossible()).toBe(true);

		taps.move(2, 171, 100);
		expect(taps.multiFingerTapPossible()).toBe(false);
		taps.up(1, 100);
		expect(taps.up(2, 120)).toBeUndefined();
	});

	it('ignores a tap while a pen is down, so a resting palm never undoes', () => {
		const taps = createFingerTapDetector();
		taps.down(9, 'pen', 500, 500, 0);
		taps.down(1, 'touch', 100, 100, 10);
		taps.down(2, 'touch', 160, 100, 20);
		taps.up(9, 60);
		taps.up(1, 100);

		expect(taps.up(2, 120)).toBeUndefined();
	});

	it('ignores a tap that a pen or mouse joins', () => {
		const taps = createFingerTapDetector();
		taps.down(1, 'touch', 100, 100, 0);
		taps.down(2, 'touch', 160, 100, 20);
		taps.down(9, 'mouse', 500, 500, 30);
		taps.up(9, 40);
		taps.up(1, 100);

		expect(taps.up(2, 120)).toBeUndefined();
	});

	it('ignores a tap when the browser cancels one of its touches', () => {
		const taps = createFingerTapDetector();
		taps.down(1, 'touch', 100, 100, 0);
		taps.down(2, 'touch', 160, 100, 20);
		taps.cancel(1);

		expect(taps.up(2, 120)).toBeUndefined();
		expect(taps.fingers()).toBe(0);
	});

	it('starts fresh after every tap', () => {
		const taps = createFingerTapDetector();
		taps.down(1, 'touch', 100, 100, 0);
		taps.down(2, 'touch', 160, 100, 20);
		taps.cancel(2);
		taps.up(1, 100);

		taps.down(3, 'touch', 100, 100, 1000);
		taps.down(4, 'touch', 160, 100, 1020);
		taps.up(3, 1100);
		expect(taps.up(4, 1120)).toBe('undo');
	});

	it('reports whether the fingers down can still become a tap', () => {
		const taps = createFingerTapDetector();
		taps.down(1, 'touch', 100, 100, 0);
		expect(taps.fingers()).toBe(1);
		expect(taps.multiFingerTapPossible()).toBe(false);

		taps.down(2, 'touch', 160, 100, 20);
		expect(taps.fingers()).toBe(2);
		expect(taps.multiFingerTapPossible()).toBe(true);
	});

	it('ignores lifts of contacts it never saw', () => {
		const taps = createFingerTapDetector();

		expect(taps.up(7, 10)).toBeUndefined();
		taps.cancel(7);
		expect(taps.fingers()).toBe(0);
	});
});

/** A pointer event stand-in with only the fields the listener reads. */
function pointerEvent(
	type: string,
	pointerId: number,
	x: number,
	time: number,
	pointerType = 'touch',
): Event {
	const event = new Event(type);
	Object.defineProperties(event, {
		pointerId: { value: pointerId },
		pointerType: { value: pointerType },
		clientX: { value: x },
		clientY: { value: 100 },
		timeStamp: { value: time },
	});
	return event;
}

function listenerSetup() {
	const root = new EventTarget();
	const target = new EventTarget();
	const found: FingerTap[] = [];
	const detach = attachFingerTaps({
		root: root as HTMLElement,
		target: target as Window,
		taps: createFingerTapDetector(),
		onTap: (tap) => found.push(tap),
	});
	return { root, target, found, detach };
}

describe('attachFingerTaps', () => {
	it('recognizes a tap that starts anywhere in the root and ends on the window', () => {
		const { root, target, found } = listenerSetup();

		root.dispatchEvent(pointerEvent('pointerdown', 1, 10, 0));
		root.dispatchEvent(pointerEvent('pointerdown', 2, 60, 20));
		target.dispatchEvent(pointerEvent('pointerup', 1, 10, 100));
		target.dispatchEvent(pointerEvent('pointerup', 2, 60, 110));

		expect(found).toEqual(['undo']);
	});

	it('ignores a tap that moved or was cancelled', () => {
		const { root, target, found } = listenerSetup();

		root.dispatchEvent(pointerEvent('pointerdown', 1, 10, 0));
		root.dispatchEvent(pointerEvent('pointerdown', 2, 60, 20));
		target.dispatchEvent(pointerEvent('pointermove', 2, 90, 40));
		target.dispatchEvent(pointerEvent('pointerup', 1, 10, 100));
		target.dispatchEvent(pointerEvent('pointerup', 2, 90, 110));

		root.dispatchEvent(pointerEvent('pointerdown', 3, 10, 200));
		root.dispatchEvent(pointerEvent('pointerdown', 4, 60, 220));
		target.dispatchEvent(pointerEvent('pointercancel', 3, 10, 250));
		target.dispatchEvent(pointerEvent('pointerup', 4, 60, 260));

		expect(found).toEqual([]);
	});

	it('counts nothing while a pen is down', () => {
		const { root, target, found } = listenerSetup();

		root.dispatchEvent(pointerEvent('pointerdown', 9, 300, 0, 'pen'));
		root.dispatchEvent(pointerEvent('pointerdown', 1, 10, 10));
		root.dispatchEvent(pointerEvent('pointerdown', 2, 60, 20));
		target.dispatchEvent(pointerEvent('pointerup', 1, 10, 100));
		target.dispatchEvent(pointerEvent('pointerup', 2, 60, 110));

		expect(found).toEqual([]);
	});

	it('stops listening once detached', () => {
		const { root, target, found, detach } = listenerSetup();
		detach();

		root.dispatchEvent(pointerEvent('pointerdown', 1, 10, 0));
		root.dispatchEvent(pointerEvent('pointerdown', 2, 60, 20));
		target.dispatchEvent(pointerEvent('pointerup', 1, 10, 100));
		target.dispatchEvent(pointerEvent('pointerup', 2, 60, 110));

		expect(found).toEqual([]);
	});
});
