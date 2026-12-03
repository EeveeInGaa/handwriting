import type { CenterlineBuilder } from '../brush/centerline-builder';
import { createCenterlineBuilder } from '../brush/centerline-builder';
import { addElementsCommand } from '../commands';
import { createStroke } from '../create';
import type { EditorStore } from '../editor-store';
import type { IdGenerator } from '../environment';
import { CANVAS_BOUNDS } from '../geometry/bounds';
import { clipSamples } from '../geometry/clip';
import type { Point } from '../geometry/types';
import { LIMITS } from '../limits';
import type { InkSample, StrokeStyle } from '../model';

/** What the live layer draws for the stroke in progress. */
export type LiveStroke = {
	readonly style: StrokeStyle;
	/**
	 * Points that never change again. The same array for the whole stroke; it
	 * only grows, so the live layer can draw just the points it has not drawn yet.
	 */
	readonly frozen: readonly Point[];
	/** The end of the line that may still change, starting at the last frozen point. */
	readonly tail: readonly Point[];
};

export type PenControllerOptions = {
	readonly store: EditorStore;
	readonly nextId: IdGenerator;
};

/**
 * Turns the samples of one pen gesture into strokes.
 *
 * While the pen is down, the stroke lives only here, outside the document, and
 * the live layer reads it through `getLive`. When the pen lifts, the samples are
 * clipped to the canvas and every visible part becomes a stroke, all added as
 * one history entry. Sample times may use any clock that counts milliseconds
 * (for example event timestamps); they are stored relative to the first sample.
 */
export type PenController = {
	/** Starts a stroke. A stroke that is still active is ended first, so no ink is lost. */
	begin(sample: InkSample, style: StrokeStyle): void;
	/**
	 * Adds samples to the active stroke. `predicted` samples only extend the live
	 * line until the next call and are never stored.
	 */
	move(samples: readonly InkSample[], predicted?: readonly InkSample[]): void;
	/** Commits the active stroke. Returns whether the document changed. */
	end(): boolean;
	/** Drops the active stroke. The document stays exactly as it was. */
	cancel(): boolean;
	/** The stroke in progress, or `undefined`. The same object until the next change. */
	getLive(): LiveStroke | undefined;
};

type ActiveStroke = {
	readonly style: StrokeStyle;
	/** Time of the first sample on the caller's clock. */
	readonly origin: number;
	readonly samples: InkSample[];
	readonly builder: CenterlineBuilder;
	predicted: readonly InkSample[];
	live: LiveStroke | undefined;
};

function isUsable(sample: InkSample): boolean {
	return (
		Number.isFinite(sample.x) &&
		Number.isFinite(sample.y) &&
		Number.isFinite(sample.time)
	);
}

/** Moves the times of a run so that it starts at zero, as a stroke must. */
function startAtZero(run: readonly InkSample[]): readonly InkSample[] {
	const offset = run[0]?.time ?? 0;
	if (offset === 0) return run;
	return run.map((sample) => ({ ...sample, time: sample.time - offset }));
}

/**
 * Splits a run that is longer than a stroke may be. Neighbouring parts share
 * their boundary sample, so the line stays connected.
 */
function splitLongRun(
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

export function createPenController(
	options: PenControllerOptions,
): PenController {
	const { store, nextId } = options;
	let active: ActiveStroke | undefined;

	function add(stroke: ActiveStroke, sample: InkSample): void {
		if (!isUsable(sample)) return;
		const previous = stroke.samples.at(-1)?.time ?? 0;
		// Validation requires times that never go backwards.
		const time = Math.max(previous, sample.time - stroke.origin);
		stroke.samples.push(time === sample.time ? sample : { ...sample, time });
		stroke.builder.append(sample);
	}

	function end(): boolean {
		const stroke = active;
		if (stroke === undefined) return false;
		active = undefined;

		const runs = clipSamples(stroke.samples, CANVAS_BOUNDS)
			.flatMap((run) => splitLongRun(run, LIMITS.maxSamplesPerElement))
			.map(startAtZero);
		if (runs.length === 0) return false;

		const strokes = runs.map((samples) =>
			createStroke(samples, stroke.style, nextId),
		);
		return store.execute(
			addElementsCommand(store.getSnapshot().document, strokes),
		);
	}

	return {
		begin(sample, style) {
			end();
			if (!isUsable(sample)) return;
			active = {
				style,
				origin: sample.time,
				samples: [],
				builder: createCenterlineBuilder(style.smoothing),
				predicted: [],
				live: undefined,
			};
			add(active, sample);
		},

		move(samples, predicted = []) {
			const stroke = active;
			if (stroke === undefined) return;
			for (const sample of samples) add(stroke, sample);
			stroke.predicted = predicted;
			stroke.live = undefined;
		},

		end,

		cancel() {
			if (active === undefined) return false;
			active = undefined;
			return true;
		},

		getLive() {
			const stroke = active;
			if (stroke === undefined) return undefined;
			// The tail is computed here, once per frame, not on every pointer event.
			stroke.live ??= {
				style: stroke.style,
				frozen: stroke.builder.frozen,
				tail: stroke.builder.tail(stroke.predicted),
			};
			return stroke.live;
		},
	};
}
