import { describe, expect, it } from 'vitest';
import { createArbiter, pointerKindOf } from './arbitration';

describe('createArbiter', () => {
	it('lets the first contact ink', () => {
		const arbiter = createArbiter();

		expect(arbiter.down(1, 'mouse', 0)).toBe('begin');
		expect(arbiter.owns(1)).toBe(true);
	});

	it('ignores a second contact while a stroke is active', () => {
		const arbiter = createArbiter();
		arbiter.down(1, 'pen', 0);

		expect(arbiter.down(2, 'touch', 0)).toBe('ignore');
		expect(arbiter.down(3, 'pen', 0)).toBe('ignore');
		expect(arbiter.owns(1)).toBe(true);
		expect(arbiter.owns(2)).toBe(false);
	});

	it('lets a pen replace an active touch', () => {
		const arbiter = createArbiter();
		arbiter.down(1, 'touch', 0);

		expect(arbiter.down(2, 'pen', 0)).toBe('replace');
		expect(arbiter.owns(2)).toBe(true);
		expect(arbiter.owns(1)).toBe(false);
	});

	it('does not let a touch replace a touch or a mouse', () => {
		const arbiter = createArbiter();
		arbiter.down(1, 'touch', 0);
		expect(arbiter.down(2, 'touch', 0)).toBe('ignore');

		const other = createArbiter();
		other.down(1, 'mouse', 0);
		expect(other.down(2, 'touch', 0)).toBe('ignore');
	});

	it('ignores buttons other than the main one', () => {
		const arbiter = createArbiter();

		expect(arbiter.down(1, 'mouse', 2)).toBe('ignore');
		expect(arbiter.down(1, 'pen', 5)).toBe('ignore');
		expect(arbiter.owns(1)).toBe(false);
	});

	it('keeps touch from inking while pen-only is on', () => {
		let penOnly = true;
		const arbiter = createArbiter({ penOnly: () => penOnly });

		expect(arbiter.down(1, 'touch', 0)).toBe('ignore');
		expect(arbiter.down(2, 'mouse', 0)).toBe('begin');
		arbiter.release(2);
		expect(arbiter.down(3, 'pen', 0)).toBe('begin');
		arbiter.release(3);

		penOnly = false;
		expect(arbiter.down(4, 'touch', 0)).toBe('begin');
	});

	it('lets touch ink after pen strokes while pen-only is off', () => {
		const arbiter = createArbiter();
		arbiter.down(1, 'pen', 0);
		arbiter.release(1);

		expect(arbiter.down(2, 'touch', 0)).toBe('begin');
	});

	it('releases only the active pointer', () => {
		const arbiter = createArbiter();
		arbiter.down(1, 'pen', 0);

		expect(arbiter.release(2)).toBe(false);
		expect(arbiter.owns(1)).toBe(true);
		expect(arbiter.release(1)).toBe(true);
		expect(arbiter.release(1)).toBe(false);
		expect(arbiter.down(2, 'mouse', 0)).toBe('begin');
	});

	it('gives up an active touch stroke, but never a pen or mouse stroke', () => {
		const touch = createArbiter();
		touch.down(1, 'touch', 0);
		expect(touch.abandonTouch()).toBe(true);
		expect(touch.owns(1)).toBe(false);
		expect(touch.release(1)).toBe(false);
		expect(touch.down(2, 'touch', 0)).toBe('begin');

		const pen = createArbiter();
		pen.down(1, 'pen', 0);
		expect(pen.abandonTouch()).toBe(false);
		expect(pen.owns(1)).toBe(true);

		const mouse = createArbiter();
		mouse.down(1, 'mouse', 0);
		expect(mouse.abandonTouch()).toBe(false);
		expect(mouse.abandonTouch()).toBe(false);
		expect(createArbiter().abandonTouch()).toBe(false);
	});
});

describe('pointerKindOf', () => {
	it('keeps pen and touch and treats anything else as a mouse', () => {
		expect(pointerKindOf('pen')).toBe('pen');
		expect(pointerKindOf('touch')).toBe('touch');
		expect(pointerKindOf('mouse')).toBe('mouse');
		expect(pointerKindOf('')).toBe('mouse');
	});
});
