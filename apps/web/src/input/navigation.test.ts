import type { CanvasView } from '@handwriting/core';
import { FIT_VIEW } from '@handwriting/core';
import { describe, expect, it } from 'vitest';
import type { TouchNavigationOptions, WheelInput } from './navigation';
import { createTouchNavigation, navigate, wheelStep } from './navigation';
import { screenToDocument, toDocumentPoint } from './normalize';

/** A paper of 512 CSS pixels at the top left of the window: two units per pixel at fit. */
const RECT = { left: 0, top: 0, width: 512 };

function setup(change: Partial<TouchNavigationOptions> = {}) {
	return createTouchNavigation({
		slop: 10,
		panWithOneFinger: () => false,
		mayStart: () => true,
		...change,
	});
}

function wheel(change: Partial<WheelInput>): WheelInput {
	return {
		deltaX: 0,
		deltaY: 0,
		deltaMode: 0,
		ctrlKey: false,
		metaKey: false,
		clientX: 0,
		clientY: 0,
		...change,
	};
}

describe('navigate', () => {
	it('keeps the document point under the focus while zooming', () => {
		const view = navigate(FIT_VIEW, screenToDocument(RECT), {
			focus: { x: 128, y: 384 },
			scale: 2,
			shift: { x: 0, y: 0 },
		});
		const after = toDocumentPoint(
			{ x: 128, y: 384 },
			screenToDocument(RECT, view),
		);
		expect(view.zoom).toBe(2);
		expect(after.x).toBeCloseTo(256);
		expect(after.y).toBeCloseTo(768);
	});

	it('moves the content with the shift, at the new zoom', () => {
		const start: CanvasView = { zoom: 2, x: 256, y: 256 };
		const view = navigate(start, screenToDocument(RECT, start), {
			focus: { x: 0, y: 0 },
			scale: 1,
			shift: { x: 100, y: -50 },
		});
		// One unit per pixel at zoom 2.
		expect(view).toEqual({ zoom: 2, x: 156, y: 306 });
	});
});

describe('wheelStep', () => {
	it('scrolls the content against the wheel', () => {
		expect(wheelStep(wheel({ deltaX: 5, deltaY: 30 }))).toEqual({
			focus: { x: 0, y: 0 },
			scale: 1,
			shift: { x: -5, y: -30 },
		});
	});

	it('counts lines and pages in pixels', () => {
		expect(wheelStep(wheel({ deltaY: 3, deltaMode: 1 })).shift.y).toBe(-48);
		expect(wheelStep(wheel({ deltaY: 1, deltaMode: 2 })).shift.y).toBe(-400);
	});

	it('zooms in around the cursor with Ctrl or ⌘ when the wheel moves up', () => {
		const step = wheelStep(
			wheel({ deltaY: -10, ctrlKey: true, clientX: 40, clientY: 60 }),
		);
		expect(step.focus).toEqual({ x: 40, y: 60 });
		expect(step.scale).toBeCloseTo(Math.exp(0.1));
		expect(step.shift).toEqual({ x: 0, y: 0 });
		expect(wheelStep(wheel({ deltaY: 10, metaKey: true })).scale).toBeLessThan(
			1,
		);
	});

	it('zooms a mouse wheel notch by about a quarter', () => {
		expect(wheelStep(wheel({ deltaY: -120, ctrlKey: true })).scale).toBeCloseTo(
			Math.exp(0.25),
		);
	});
});

describe('createTouchNavigation', () => {
	it('moves nothing until a finger moved further than the slop', () => {
		const navigation = setup();
		navigation.down(1, { x: 0, y: 0 });
		navigation.down(2, { x: 100, y: 0 });

		expect(navigation.move(2, { x: 108, y: 0 })).toBeUndefined();
		expect(navigation.move(2, { x: 112, y: 0 })).toBeUndefined();
		expect(navigation.move(2, { x: 124, y: 0 })).toEqual({
			focus: { x: 56, y: 0 },
			scale: 124 / 112,
			shift: { x: 6, y: 0 },
		});
	});

	it('does not start while the host says a tap is still possible', () => {
		let tapPossible = true;
		const navigation = setup({ mayStart: () => !tapPossible });
		navigation.down(1, { x: 0, y: 0 });
		navigation.down(2, { x: 100, y: 0 });

		expect(navigation.move(2, { x: 120, y: 0 })).toBeUndefined();
		tapPossible = false;
		expect(navigation.move(2, { x: 130, y: 0 })).toBeUndefined();
		expect(navigation.move(2, { x: 140, y: 0 })).toBeDefined();
	});

	it('pans with two fingers that move together', () => {
		const navigation = setup();
		navigation.down(1, { x: 0, y: 0 });
		navigation.down(2, { x: 100, y: 0 });
		navigation.move(1, { x: 0, y: 20 });
		navigation.move(2, { x: 100, y: 20 });
		navigation.move(1, { x: 0, y: 30 });

		// The second finger catches up: same distance as at the start, midpoint 10 lower.
		const step = navigation.move(2, { x: 100, y: 30 });
		expect(step?.focus).toEqual({ x: 50, y: 25 });
		expect(step?.shift).toEqual({ x: 0, y: 5 });
		expect(step?.scale).toBeCloseTo(100 / Math.hypot(100, 10));
	});

	it('pans with one finger only when allowed', () => {
		let allowed = false;
		const navigation = setup({ panWithOneFinger: () => allowed });
		navigation.down(1, { x: 0, y: 0 });
		navigation.move(1, { x: 20, y: 0 });

		expect(navigation.move(1, { x: 30, y: 0 })).toBeUndefined();
		allowed = true;
		expect(navigation.move(1, { x: 35, y: 0 })?.shift).toEqual({ x: 5, y: 0 });
	});

	it('continues without a jump when a second finger joins or one lifts', () => {
		const navigation = setup({ panWithOneFinger: () => true });
		navigation.down(1, { x: 0, y: 0 });
		navigation.move(1, { x: 20, y: 0 });
		navigation.down(2, { x: 200, y: 0 });

		expect(navigation.move(1, { x: 22, y: 0 })?.shift).toEqual({ x: 1, y: 0 });
		navigation.up(2);
		expect(navigation.move(1, { x: 25, y: 0 })?.shift).toEqual({ x: 3, y: 0 });
	});

	it('starts over after the last finger lifts and forgets everything on reset', () => {
		const navigation = setup();
		navigation.down(1, { x: 0, y: 0 });
		navigation.down(2, { x: 100, y: 0 });
		navigation.move(2, { x: 120, y: 0 });
		navigation.up(1);
		navigation.up(2);
		navigation.down(3, { x: 0, y: 0 });
		navigation.down(4, { x: 100, y: 0 });
		expect(navigation.move(4, { x: 105, y: 0 })).toBeUndefined();

		navigation.reset();
		expect(navigation.count()).toBe(0);
		expect(navigation.has(3)).toBe(false);
		expect(navigation.move(3, { x: 50, y: 0 })).toBeUndefined();
	});
});
