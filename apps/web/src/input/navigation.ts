import type { CanvasView, Point } from '@handwriting/core';
import { panBy, zoomAround } from '@handwriting/core';
import type { ScreenToDocument } from './normalize';
import { toDocumentPoint } from './normalize';

/**
 * One step of zooming and panning, in viewport coordinates (CSS pixels):
 * zoom by `scale` around `focus`, then move the content by `shift`.
 */
export type NavigationStep = {
	readonly focus: Point;
	readonly scale: number;
	readonly shift: Point;
};

/**
 * The view after a step. The document point under `focus` stays under it
 * while zooming, then the content follows `shift`, so content under the
 * fingers stays under them. The view stays on the canvas.
 */
export function navigate(
	view: CanvasView,
	transform: ScreenToDocument,
	step: NavigationStep,
): CanvasView {
	const zoomed = zoomAround(
		view,
		toDocumentPoint(step.focus, transform),
		step.scale,
	);
	const unitsPerPixel = (transform.unitsPerPixel * view.zoom) / zoomed.zoom;
	return panBy(zoomed, {
		x: step.shift.x * unitsPerPixel,
		y: step.shift.y * unitsPerPixel,
	});
}

/** The fields of a `WheelEvent` that decide how it navigates. */
export type WheelInput = {
	readonly deltaX: number;
	readonly deltaY: number;
	/** 0: pixels, 1: lines, 2: pages, as in `WheelEvent.deltaMode`. */
	readonly deltaMode: number;
	readonly ctrlKey: boolean;
	readonly metaKey: boolean;
	readonly clientX: number;
	readonly clientY: number;
};

/** Pixels per line and per page for wheels that scroll in lines or pages. */
const LINE_PIXELS = 16;
const PAGE_PIXELS = 400;
/**
 * Zoom per pixel of wheel movement. Trackpad pinches arrive as small wheel
 * deltas with Ctrl held; a doubling takes about 70 pixels.
 */
const ZOOM_PER_PIXEL = 0.01;
/**
 * A mouse wheel moves 100 pixels or more per notch. Capped, one notch zooms
 * by about a quarter instead of jumping to the next limit.
 */
const MAX_ZOOM_PIXELS = 25;

function pixels(delta: number, mode: number): number {
	if (mode === 1) return delta * LINE_PIXELS;
	if (mode === 2) return delta * PAGE_PIXELS;
	return delta;
}

/**
 * ⌘ or Ctrl with the wheel zooms around the cursor (a trackpad pinch sends
 * the wheel with Ctrl), the wheel alone scrolls the content.
 */
export function wheelStep(input: WheelInput): NavigationStep {
	const focus = { x: input.clientX, y: input.clientY };
	const dx = pixels(input.deltaX, input.deltaMode);
	const dy = pixels(input.deltaY, input.deltaMode);
	if (input.ctrlKey || input.metaKey) {
		const capped = Math.max(-MAX_ZOOM_PIXELS, Math.min(MAX_ZOOM_PIXELS, dy));
		return {
			focus,
			scale: Math.exp(-capped * ZOOM_PER_PIXEL),
			shift: { x: 0, y: 0 },
		};
	}
	return { focus, scale: 1, shift: { x: -dx, y: -dy } };
}

export type TouchNavigationOptions = {
	/** How far a finger must move, in screen points, before the content moves. */
	readonly slop: number;
	/** Whether a single finger pans. Read on every move. */
	readonly panWithOneFinger: () => boolean;
	/**
	 * Whether navigating may start now. The host says no while the fingers
	 * can still become a tap, so a tap never moves the view.
	 */
	readonly mayStart: () => boolean;
};

/**
 * Turns fingers that do not ink into zooming and panning. Two fingers pinch:
 * the change of their distance zooms around their midpoint, the move of the
 * midpoint pans. One finger pans when allowed. Nothing moves until a finger
 * has moved further than `slop`, so resting fingers and taps leave the view
 * alone. Each move returns the step since the last one; when fingers come or
 * go, the next step starts from where they are, so the view never jumps.
 */
export type TouchNavigation = {
	/** Positions are viewport coordinates in CSS pixels. */
	down(pointerId: number, point: Point): void;
	move(pointerId: number, point: Point): NavigationStep | undefined;
	up(pointerId: number): void;
	/** Forgets every finger, for example when a pen lands. They stay ignored until lifted. */
	reset(): void;
	/** Whether this contact is one of the fingers being followed. */
	has(pointerId: number): boolean;
	/** Number of fingers being followed. */
	count(): number;
};

type Finger = { readonly start: Point; current: Point };

type Pose = { readonly center: Point; readonly distance: number };

export function createTouchNavigation(
	options: TouchNavigationOptions,
): TouchNavigation {
	const { slop, panWithOneFinger, mayStart } = options;
	const fingers = new Map<number, Finger>();
	let started = false;
	let last: Pose | undefined;

	/** Midpoint and distance of the first two fingers, or the position of a single one. */
	function pose(): Pose | undefined {
		const [first, second] = [...fingers.values()];
		if (first === undefined) return undefined;
		if (second === undefined) return { center: first.current, distance: 0 };
		const a = first.current;
		const b = second.current;
		return {
			center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
			distance: Math.hypot(b.x - a.x, b.y - a.y),
		};
	}

	function movedBeyondSlop(): boolean {
		for (const { start, current } of fingers.values()) {
			if (Math.hypot(current.x - start.x, current.y - start.y) > slop) {
				return true;
			}
		}
		return false;
	}

	return {
		down(pointerId, point) {
			fingers.set(pointerId, { start: point, current: point });
			last = pose();
		},

		move(pointerId, point) {
			const finger = fingers.get(pointerId);
			if (finger === undefined) return undefined;
			finger.current = point;
			const previous = last;
			last = pose();
			if (!started) {
				started = movedBeyondSlop() && mayStart();
				return undefined;
			}
			if (previous === undefined || last === undefined) return undefined;
			if (fingers.size === 1 && !panWithOneFinger()) return undefined;
			const scale =
				fingers.size >= 2 && previous.distance > 0
					? last.distance / previous.distance
					: 1;
			return {
				focus: previous.center,
				scale,
				shift: {
					x: last.center.x - previous.center.x,
					y: last.center.y - previous.center.y,
				},
			};
		},

		up(pointerId) {
			if (!fingers.delete(pointerId)) return;
			last = pose();
			if (fingers.size === 0) started = false;
		},

		reset() {
			fingers.clear();
			started = false;
			last = undefined;
		},

		has: (pointerId) => fingers.has(pointerId),
		count: () => fingers.size,
	};
}
