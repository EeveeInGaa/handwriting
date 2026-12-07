import { DEFAULT_PAPER } from './create';
import type { Clock, IdGenerator, Timers } from './environment';
import type { InkDocument, InkSample, Stroke, StrokeStyle } from './model';
import { CANVAS_SIZE, SCHEMA_VERSION } from './model';

export const STYLE: StrokeStyle = {
	color: '#1a1a1a',
	width: 4,
	opacity: 1,
	smoothing: 0.3,
};

export function sequentialIds(prefix = 'id'): IdGenerator {
	let next = 1;
	return () => `${prefix}-${next++}`;
}

export function fixedClock(time: number): Clock {
	return { now: () => time };
}

/** A clock whose time can be set by the test. */
export function manualClock(
	start: number,
): Clock & { set(time: number): void } {
	let time = start;
	return {
		now: () => time,
		set: (next) => {
			time = next;
		},
	};
}

/** Timers that run only when the test advances them. */
export function manualTimers(): Timers & { advance(ms: number): void } {
	let now = 0;
	let nextHandle = 1;
	const pending = new Map<number, { at: number; callback: () => void }>();
	return {
		setTimeout(callback, delay) {
			pending.set(nextHandle, { at: now + delay, callback });
			return nextHandle++;
		},
		clearTimeout(handle) {
			pending.delete(handle);
		},
		advance(ms) {
			now += ms;
			for (const [handle, timer] of [...pending]) {
				if (timer.at <= now) {
					pending.delete(handle);
					timer.callback();
				}
			}
		},
	};
}

/** Samples on a diagonal that wraps around the canvas, 8 ms apart. */
export function samples(count: number): InkSample[] {
	return Array.from({ length: count }, (_, i) => ({
		x: i % CANVAS_SIZE,
		y: (i * 2) % CANVAS_SIZE,
		time: i * 8,
		pressure: 0.5,
	}));
}

export function stroke(id: string, count = 3): Stroke {
	return { type: 'stroke', id, samples: samples(count), style: STYLE };
}

export function documentWith(...elements: Stroke[]): InkDocument {
	return {
		version: SCHEMA_VERSION,
		createdAt: 1000,
		updatedAt: 2000,
		paper: DEFAULT_PAPER,
		elements,
	};
}
