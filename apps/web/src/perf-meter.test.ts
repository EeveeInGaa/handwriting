import type { InkSample, Timers } from '@handwriting/core';
import { describe, expect, it, vi } from 'vitest';
import { createPerfMeter } from './perf-meter';

const sample: InkSample = { x: 1, y: 2, time: 0, pressure: 0.4, tiltX: 10 };

/** One manual time source for the clock and the timers. */
function setup() {
	let now = 1000;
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
		const end = now + ms;
		for (;;) {
			const due = [...pending].filter(([, timer]) => timer.at <= end);
			const first = due.sort((a, b) => a[1].at - b[1].at)[0];
			if (first === undefined) break;
			pending.delete(first[0]);
			now = first[1].at;
			first[1].callback();
		}
		now = end;
	}
	const meter = createPerfMeter({ clock: { now: () => now }, timers });
	return { meter, advance, timers: pending, time: () => now };
}

describe('createPerfMeter', () => {
	it('measures nothing and schedules nothing while switched off', () => {
		const { meter, advance, timers } = setup();

		meter.input(990, sample);
		meter.frame();
		advance(1000);

		expect(timers.size).toBe(0);
		expect(meter.getSnapshot().latencyMedian).toBeUndefined();
		expect(meter.getSnapshot().live).toBeUndefined();
	});

	it('measures the time from the oldest pending event to the end of the frame', () => {
		const { meter, advance, time } = setup();
		meter.setEnabled(true);

		meter.input(time() - 12, sample);
		meter.input(time() - 4, sample);
		advance(8);
		meter.frame();
		advance(250);

		expect(meter.getSnapshot().latencyMedian).toBe(20);
		expect(meter.getSnapshot().latencyMax).toBe(20);
	});

	it('counts a frame without new input as no latency', () => {
		const { meter, advance, time } = setup();
		meter.setEnabled(true);
		meter.input(time(), sample);
		meter.frame();
		advance(16);
		meter.frame();
		advance(250);

		expect(meter.getSnapshot().latencyMedian).toBe(0);
	});

	it('derives the frame rate from frames that follow each other', () => {
		const { meter, advance } = setup();
		meter.setEnabled(true);

		for (let index = 0; index < 5; index += 1) {
			meter.frame();
			advance(20);
		}
		advance(200);

		expect(meter.getSnapshot().fps).toBeCloseTo(50);
	});

	it('starts the frame rate over after a pause', () => {
		const { meter, advance } = setup();
		meter.setEnabled(true);
		meter.frame();
		advance(10);
		meter.frame();
		advance(2000);
		meter.frame();
		advance(250);

		expect(meter.getSnapshot().fps).toBeUndefined();
	});

	it('refreshes the snapshot only after something was measured', () => {
		const { meter, advance } = setup();
		const listener = vi.fn();
		meter.subscribe(listener);
		meter.setEnabled(true);
		listener.mockClear();

		advance(1000);
		expect(listener).not.toHaveBeenCalled();

		meter.input(1000, sample);
		advance(200);
		expect(listener).toHaveBeenCalledTimes(1);
		expect(meter.getSnapshot().live).toBe(sample);
	});

	it('clears the live values when the gesture ends', () => {
		const { meter, advance } = setup();
		meter.setEnabled(true);
		meter.input(1000, sample);
		advance(200);

		meter.inputEnd();

		expect(meter.getSnapshot().live).toBeUndefined();
	});

	it('forgets everything and stops its timer when switched off', () => {
		const { meter, advance, time, timers } = setup();
		meter.setEnabled(true);
		meter.input(time(), sample);
		meter.frame();
		advance(200);

		meter.setEnabled(false);

		expect(timers.size).toBe(0);
		expect(meter.getSnapshot().latencyMedian).toBeUndefined();
	});

	it('reports the median of an even number of frames', () => {
		const { meter, advance, time } = setup();
		meter.setEnabled(true);
		for (const wait of [4, 8, 12, 16]) {
			meter.input(time() - wait, sample);
			meter.frame();
			advance(10);
		}
		advance(250);

		expect(meter.getSnapshot().latencyMedian).toBe(10);
		expect(meter.getSnapshot().latencyMax).toBe(16);
	});
});
