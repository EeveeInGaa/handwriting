import type { InkSample } from './model';

/** Moves the times of a run so that it starts at zero, as a stroke must. */
export function startAtZero(run: readonly InkSample[]): readonly InkSample[] {
	const offset = run[0]?.time ?? 0;
	if (offset === 0) return run;
	return run.map((sample) => ({ ...sample, time: sample.time - offset }));
}

/**
 * Splits a run that is longer than a stroke may be. Neighbouring parts share
 * their boundary sample, so the line stays connected.
 */
export function splitLongRun(
	run: readonly InkSample[],
	maxSamples: number,
): (readonly InkSample[])[] {
	if (run.length <= maxSamples) return [run];
	const parts: (readonly InkSample[])[] = [];
	for (let start = 0; ; start += maxSamples - 1) {
		parts.push(run.slice(start, start + maxSamples));
		if (start + maxSamples >= run.length) return parts;
	}
}
