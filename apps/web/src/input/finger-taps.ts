import type { PointerKind } from './arbitration';
import { pointerKindOf } from './arbitration';

export type FingerTap = 'undo' | 'redo';

export type FingerTapOptions = {
	/** How far a finger may move, in screen points, and still tap. */
	readonly slop: number;
	/** Longest time from the first finger down to the last finger up, in milliseconds. */
	readonly maxDuration: number;
};

export const FINGER_TAP: FingerTapOptions = { slop: 10, maxDuration: 350 };

/**
 * Recognizes taps with several fingers: two fingers undo, three redo. It runs
 * next to the arbiter and never decides who inks.
 *
 * A tap starts with the first finger down and ends when the last finger lifts.
 * It counts only if it ended within `maxDuration`, no finger moved further than
 * `slop`, no touch was cancelled (browsers cancel touches they classify as a
 * palm) and no pen or mouse was down at any time. The most fingers down at once
 * decide the action; four or more do nothing.
 */
export type FingerTapDetector = {
	/** Positions are in screen points, times in milliseconds. */
	down(
		pointerId: number,
		kind: PointerKind,
		x: number,
		y: number,
		time: number,
	): void;
	move(pointerId: number, x: number, y: number): void;
	/** Returns the tap that the last finger lifting completes. */
	up(pointerId: number, time: number): FingerTap | undefined;
	/** A contact that ended without a regular lift. */
	cancel(pointerId: number): void;
	/** Number of fingers down right now. */
	fingers(): number;
	/** Whether the fingers down right now can still become a tap with several fingers. */
	multiFingerTapPossible(): boolean;
};

type Candidate = {
	readonly start: number;
	peak: number;
	valid: boolean;
};

type Position = { readonly x: number; readonly y: number };

export function createFingerTapDetector(
	options: FingerTapOptions = FINGER_TAP,
): FingerTapDetector {
	const { slop, maxDuration } = options;
	const fingers = new Map<number, Position>();
	const others = new Set<number>();
	let candidate: Candidate | undefined;

	function checkTime(time: number): void {
		if (candidate !== undefined && time - candidate.start > maxDuration) {
			candidate.valid = false;
		}
	}

	function endFinger(pointerId: number): void {
		fingers.delete(pointerId);
		if (fingers.size === 0) candidate = undefined;
	}

	return {
		down(pointerId, kind, x, y, time) {
			if (kind !== 'touch') {
				others.add(pointerId);
				if (candidate !== undefined) candidate.valid = false;
				return;
			}
			if (candidate === undefined) {
				candidate = { start: time, peak: 0, valid: others.size === 0 };
			}
			fingers.set(pointerId, { x, y });
			candidate.peak = Math.max(candidate.peak, fingers.size);
			checkTime(time);
		},

		move(pointerId, x, y) {
			const origin = fingers.get(pointerId);
			if (origin === undefined || candidate === undefined) return;
			if (Math.hypot(x - origin.x, y - origin.y) > slop) {
				candidate.valid = false;
			}
		},

		up(pointerId, time) {
			if (others.delete(pointerId)) return undefined;
			if (!fingers.has(pointerId) || candidate === undefined) return undefined;
			checkTime(time);
			const { valid, peak } = candidate;
			endFinger(pointerId);
			if (fingers.size > 0 || !valid) return undefined;
			if (peak === 2) return 'undo';
			if (peak === 3) return 'redo';
			return undefined;
		},

		cancel(pointerId) {
			if (others.delete(pointerId)) return;
			if (!fingers.has(pointerId)) return;
			if (candidate !== undefined) candidate.valid = false;
			endFinger(pointerId);
		},

		fingers: () => fingers.size,

		multiFingerTapPossible: () =>
			fingers.size >= 2 && candidate !== undefined && candidate.valid,
	};
}

export type FingerTapListenerOptions = {
	/** The area where taps may start, for example the whole app. */
	readonly root: HTMLElement;
	/** Receives moves and lifts wherever the contacts end. */
	readonly target: Window;
	readonly taps: FingerTapDetector;
	readonly onTap: (tap: FingerTap) => void;
};

/**
 * Feeds every contact inside `root` into the detector, so taps work anywhere
 * in the app, not only on the paper. Contacts start in the capture phase, so
 * the detector counts a finger before the drawing surface handles it. Moves and
 * lifts are read on the window, where they arrive wherever the finger lifts;
 * capturing the pointer instead would take clicks away from buttons. Returns a
 * function that detaches the listeners.
 */
export function attachFingerTaps(
	options: FingerTapListenerOptions,
): () => void {
	const { root, target, taps, onTap } = options;

	function onDown(event: PointerEvent): void {
		taps.down(
			event.pointerId,
			pointerKindOf(event.pointerType),
			event.clientX,
			event.clientY,
			event.timeStamp,
		);
	}

	function onMove(event: PointerEvent): void {
		taps.move(event.pointerId, event.clientX, event.clientY);
	}

	function onUp(event: PointerEvent): void {
		const tap = taps.up(event.pointerId, event.timeStamp);
		if (tap !== undefined) onTap(tap);
	}

	function onCancel(event: PointerEvent): void {
		taps.cancel(event.pointerId);
	}

	root.addEventListener('pointerdown', onDown, { capture: true });
	target.addEventListener('pointermove', onMove);
	target.addEventListener('pointerup', onUp);
	target.addEventListener('pointercancel', onCancel);

	return () => {
		root.removeEventListener('pointerdown', onDown, { capture: true });
		target.removeEventListener('pointermove', onMove);
		target.removeEventListener('pointerup', onUp);
		target.removeEventListener('pointercancel', onCancel);
	};
}
