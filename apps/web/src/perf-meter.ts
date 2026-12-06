import type { InkSample, Timers } from '@handwriting/core';

/** A monotonic clock in milliseconds, injected so tests need no real time. */
export type PerfClock = { now(): number };

/** What the info panel shows of the measurements. Immutable; a new object per refresh. */
export type PerfSnapshot = {
	/** Frames per second of the latest run of frames, or `undefined` before two frames came in a row. */
	readonly fps: number | undefined;
	/** From a pointer event to the end of the frame that drew it. Median of the latest frames. */
	readonly latencyMedian: number | undefined;
	readonly latencyMax: number | undefined;
	/** Latest sample of the gesture in progress, or `undefined` between gestures. */
	readonly live: InkSample | undefined;
};

export type PerfMeter = {
	/** Whether measuring is on. Turning it off drops everything measured so far. */
	setEnabled(enabled: boolean): void;
	/** A pointer event arrived. `timeStamp` is the event's own, on the same clock as `now`. */
	input(timeStamp: number, sample: InkSample): void;
	/** The gesture ended, so no live values are shown any more. */
	inputEnd(): void;
	/** A frame has been drawn. Called at the end of the animation frame callback. */
	frame(): void;
	subscribe(listener: () => void): () => void;
	getSnapshot(): PerfSnapshot;
};

export type PerfMeterOptions = {
	readonly clock: PerfClock;
	readonly timers: Timers;
};

/** How many frames the statistics look back on. */
const WINDOW = 60;
/** A longer gap between two frames means the drawing paused, and the run starts over. */
const PAUSE_MS = 100;
/** How often the snapshot refreshes while measuring, so the panel never renders per frame. */
const REFRESH_MS = 200;

const EMPTY: PerfSnapshot = {
	fps: undefined,
	latencyMedian: undefined,
	latencyMax: undefined,
	live: undefined,
};

/** A fixed-size ring of numbers, so the hot path allocates nothing. */
function createRing() {
	const values = new Float64Array(WINDOW);
	let length = 0;
	let next = 0;
	return {
		push(value: number): void {
			values[next] = value;
			next = (next + 1) % WINDOW;
			if (length < WINDOW) length += 1;
		},
		clear(): void {
			length = 0;
			next = 0;
		},
		length: () => length,
		/** Copies the values out, for the rare statistics. */
		toArray: () => Array.from(values.subarray(0, length)),
	};
}

function median(sorted: readonly number[]): number {
	const middle = sorted.length >> 1;
	const upper = sorted[middle] ?? 0;
	const lower = sorted[middle - 1] ?? upper;
	return sorted.length % 2 === 0 ? (lower + upper) / 2 : upper;
}

/**
 * Measures the time from a pointer event to the frame that draws it, the frame
 * rate while drawing, and the latest live sample for the info panel.
 *
 * It costs nothing while switched off: every call on the drawing path is one
 * comparison. While on, a call writes into a fixed ring or a field; the
 * statistics are computed only when the snapshot refreshes, a few times per
 * second and only if something was measured since the last refresh.
 */
export function createPerfMeter({
	clock,
	timers,
}: PerfMeterOptions): PerfMeter {
	const latencies = createRing();
	const intervals = createRing();
	const listeners = new Set<() => void>();
	let enabled = false;
	let snapshot: PerfSnapshot = EMPTY;
	let timer: number | undefined;
	let dirty = false;
	/** The oldest pointer event that no frame has drawn yet. */
	let pendingInput: number | undefined;
	let live: InkSample | undefined;
	let lastFrame: number | undefined;

	function compute(): PerfSnapshot {
		const sorted = latencies.toArray().sort((a, b) => a - b);
		const gaps = intervals.toArray();
		const mean =
			gaps.length === 0
				? 0
				: gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length;
		return {
			fps: mean > 0 ? 1000 / mean : undefined,
			latencyMedian: sorted.length === 0 ? undefined : median(sorted),
			latencyMax: sorted.at(-1),
			live,
		};
	}

	function refresh(): void {
		timer = timers.setTimeout(refresh, REFRESH_MS);
		if (!dirty) return;
		dirty = false;
		snapshot = compute();
		for (const listener of listeners) listener();
	}

	function publishNow(): void {
		dirty = false;
		snapshot = compute();
		for (const listener of listeners) listener();
	}

	return {
		setEnabled(next) {
			if (next === enabled) return;
			enabled = next;
			if (next) {
				timer = timers.setTimeout(refresh, REFRESH_MS);
				return;
			}
			if (timer !== undefined) timers.clearTimeout(timer);
			timer = undefined;
			latencies.clear();
			intervals.clear();
			pendingInput = undefined;
			live = undefined;
			lastFrame = undefined;
			dirty = false;
			snapshot = EMPTY;
			for (const listener of listeners) listener();
		},
		input(timeStamp, sample) {
			if (!enabled) return;
			// Several events before one frame: the oldest waited longest.
			if (pendingInput === undefined) pendingInput = timeStamp;
			live = sample;
			dirty = true;
		},
		inputEnd() {
			if (!enabled || live === undefined) return;
			live = undefined;
			dirty = true;
			// The last values of a gesture should vanish at once, not after a refresh.
			publishNow();
		},
		frame() {
			if (!enabled) return;
			const now = clock.now();
			if (lastFrame !== undefined) {
				const gap = now - lastFrame;
				if (gap <= PAUSE_MS) intervals.push(gap);
				else intervals.clear();
				dirty = true;
			}
			lastFrame = now;
			if (pendingInput !== undefined) {
				latencies.push(now - pendingInput);
				pendingInput = undefined;
				dirty = true;
			}
		},
		subscribe(listener) {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		getSnapshot: () => snapshot,
	};
}
