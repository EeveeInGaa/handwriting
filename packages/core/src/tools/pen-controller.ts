import type { CenterlineBuilder } from '../brush/centerline-builder';
import { createCenterlineBuilder } from '../brush/centerline-builder';
import { addElementsCommand } from '../commands';
import { createStroke } from '../create';
import type { EditorStore } from '../editor-store';
import type { IdGenerator, Timers } from '../environment';
import { CANVAS_BOUNDS } from '../geometry/bounds';
import { clipSamples } from '../geometry/clip';
import type { Point } from '../geometry/types';
import { LIMITS } from '../limits';
import type { InkSample, StrokeStyle } from '../model';
import { splitLongRun, startAtZero } from '../sample-runs';
import type { SnapTargets } from '../snap';
import { snapPoint, snapTargets } from '../snap';

/** What the live layer draws for the stroke in progress. */
export type LiveStroke = {
	readonly style: StrokeStyle;
	/**
	 * Points that never change again. The same array for the whole stroke; it
	 * only grows, so the live layer can draw just the points it has not drawn yet.
	 * It is replaced, by an empty one, only when a hold makes the stroke straight.
	 */
	readonly frozen: readonly Point[];
	/** The end of the line that may still change, starting at the last frozen point. */
	readonly tail: readonly Point[];
	/**
	 * Where the end of a straight line snapped to (the end of another stroke
	 * or a grid point), so the live layer can mark it. `undefined` otherwise.
	 */
	readonly snap?: Point;
};

export type PenControllerOptions = {
	readonly store: EditorStore;
	readonly nextId: IdGenerator;
	/** Time the hold that turns a stroke into a straight line. */
	readonly timers: Timers;
};

/**
 * Holding the pen still turns the stroke into a straight line. Distances are
 * in screen points, so the gesture feels the same at every zoom level.
 */
export const STRAIGHT_LINE = {
	/** How long the pen must rest, in milliseconds. */
	holdDelay: 450,
	/** How far the pen may drift while it rests. */
	stillRadius: 4,
	/** How far apart start and end must be, so a dot never becomes a line. */
	minLength: 16,
	/** How close to a multiple of 45° a line snaps onto it: 4°, in radians. */
	angleSnap: (4 * Math.PI) / 180,
	/** How close an end of the line snaps to the end of a stroke or to the grid. */
	snapRadius: 8,
} as const;

const EIGHTH_TURN = Math.PI / 4;
const DIAGONAL = Math.SQRT1_2;
/** The eight snap directions, exact, so a level line keeps exactly the start's y. */
const SNAP_DIRECTIONS: readonly Point[] = [
	{ x: 1, y: 0 },
	{ x: DIAGONAL, y: DIAGONAL },
	{ x: 0, y: 1 },
	{ x: -DIAGONAL, y: DIAGONAL },
	{ x: -1, y: 0 },
	{ x: -DIAGONAL, y: -DIAGONAL },
	{ x: 0, y: -1 },
	{ x: DIAGONAL, y: -DIAGONAL },
];

/**
 * The end of a straight line, turned around its start onto the nearest
 * multiple of 45° when it is within `angleSnap` of it. The length stays, so
 * the end stays as far from the start as the pen is. The turn moves the end
 * by length × sin(angle), so on a long line, or zoomed in, even a small
 * angle is a visible jump; the end snaps only if it moves at most `maxShift`.
 */
export function snapLineEnd(start: Point, end: Point, maxShift: number): Point {
	const dx = end.x - start.x;
	const dy = end.y - start.y;
	const angle = Math.atan2(dy, dx);
	const steps = Math.round(angle / EIGHTH_TURN);
	if (Math.abs(angle - steps * EIGHTH_TURN) > STRAIGHT_LINE.angleSnap) {
		return { x: end.x, y: end.y };
	}
	// atan2 returns -π to π, so `steps` runs from -4 to 4.
	const direction = SNAP_DIRECTIONS[(steps + 8) % 8] ?? { x: 1, y: 0 };
	const length = Math.hypot(dx, dy);
	const snapped = {
		x: start.x + direction.x * length,
		y: start.y + direction.y * length,
	};
	if (Math.hypot(snapped.x - end.x, snapped.y - end.y) > maxShift) {
		return { x: end.x, y: end.y };
	}
	return snapped;
}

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
	/**
	 * Starts a stroke. A stroke that is still active is ended first, so no ink
	 * is lost. `unitsPerPixel` converts the hold tolerances to document units.
	 */
	begin(sample: InkSample, style: StrokeStyle, unitsPerPixel: number): void;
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
	/**
	 * Calls `listener` when the live stroke changes without new input: a hold
	 * turned it into a straight line. Returns a function that unsubscribes.
	 */
	subscribe(listener: () => void): () => void;
};

type ActiveStroke = {
	readonly style: StrokeStyle;
	/** Time of the first sample on the caller's clock. */
	readonly origin: number;
	readonly samples: InkSample[];
	readonly builder: CenterlineBuilder;
	predicted: readonly InkSample[];
	live: LiveStroke | undefined;
	/** Squared hold tolerances in document units. */
	readonly stillRadius2: number;
	readonly minLength2: number;
	/** Where the pen started to rest. Moving farther than the radius restarts the hold. */
	anchor: Point;
	/** Set once a hold made the stroke straight; it stays straight until it ends. */
	straight: boolean;
	/** Snap radius in document units. */
	readonly snapRadius: number;
	/** Collected when the stroke turns straight; the page does not change while the pen is down. */
	targets: SnapTargets | undefined;
	/** The start of the straight line, snapped when it turned straight. */
	start: Point | undefined;
};

/**
 * The end of a straight line and what it snapped to. The end of another
 * stroke or a grid point comes first; otherwise the angle snaps to a multiple
 * of 45°. An end that would land on the start keeps the angle snap instead,
 * so the line never collapses into a dot. Drawing a line and dragging an end
 * of one share it, so both snap the same way.
 */
export function straightLineEnd(
	start: Point,
	end: Point,
	targets: SnapTargets | undefined,
	radius: number,
): { readonly point: Point; readonly snap: Point | undefined } {
	if (targets !== undefined) {
		const snapped = snapPoint(end, targets, radius);
		if (
			snapped.kind !== undefined &&
			(snapped.point.x !== start.x || snapped.point.y !== start.y)
		) {
			return { point: snapped.point, snap: snapped.point };
		}
	}
	return { point: snapLineEnd(start, end, radius), snap: undefined };
}

function distance2(a: Point, b: Point): number {
	const dx = a.x - b.x;
	const dy = a.y - b.y;
	return dx * dx + dy * dy;
}

function isUsable(sample: InkSample): boolean {
	return (
		Number.isFinite(sample.x) &&
		Number.isFinite(sample.y) &&
		Number.isFinite(sample.time)
	);
}

export function createPenController(
	options: PenControllerOptions,
): PenController {
	const { store, nextId, timers } = options;
	const listeners = new Set<() => void>();
	let active: ActiveStroke | undefined;
	let holdTimer: number | undefined;

	function add(stroke: ActiveStroke, sample: InkSample): void {
		if (!isUsable(sample)) return;
		const previous = stroke.samples.at(-1)?.time ?? 0;
		// Validation requires times that never go backwards.
		const time = Math.max(previous, sample.time - stroke.origin);
		stroke.samples.push(time === sample.time ? sample : { ...sample, time });
		// A straight line is drawn from its two ends; the curve is not needed.
		if (!stroke.straight) stroke.builder.append(sample);
	}

	function stopHold(): void {
		if (holdTimer === undefined) return;
		timers.clearTimeout(holdTimer);
		holdTimer = undefined;
	}

	function startHold(stroke: ActiveStroke): void {
		stopHold();
		holdTimer = timers.setTimeout(() => {
			holdTimer = undefined;
			straighten(stroke);
		}, STRAIGHT_LINE.holdDelay);
	}

	function straighten(stroke: ActiveStroke): void {
		if (stroke !== active || stroke.straight) return;
		const first = stroke.samples[0];
		const last = stroke.samples.at(-1);
		if (first === undefined || last === undefined) return;
		if (distance2(first, last) < stroke.minLength2) return;
		stroke.targets = snapTargets(store.getSnapshot().document);
		stroke.start = snapPoint(first, stroke.targets, stroke.snapRadius).point;
		stroke.straight = true;
		stroke.live = undefined;
		for (const listener of [...listeners]) listener();
	}

	/**
	 * The raw samples that make up the stroke: once it is straight, just both
	 * ends, moved where they snapped to as shown live. Time, pressure and
	 * angles stay as drawn.
	 */
	function strokeSamples(stroke: ActiveStroke): readonly InkSample[] {
		if (!stroke.straight) return stroke.samples;
		const first = stroke.samples[0];
		const last = stroke.samples.at(-1);
		// A hold straightens only a stroke whose ends lie apart, so both exist.
		if (first === undefined || last === undefined) return stroke.samples;
		const start = stroke.start ?? first;
		const end = straightLineEnd(
			start,
			last,
			stroke.targets,
			stroke.snapRadius,
		).point;
		return [movedTo(first, start), movedTo(last, end)];
	}

	function end(): boolean {
		const stroke = active;
		if (stroke === undefined) return false;
		active = undefined;
		stopHold();

		const style = stroke.straight
			? { ...stroke.style, smoothing: 0 }
			: stroke.style;
		const runs = clipSamples(strokeSamples(stroke), CANVAS_BOUNDS)
			.flatMap((run) => splitLongRun(run, LIMITS.maxSamplesPerElement))
			.map(startAtZero);
		if (runs.length === 0) return false;

		const strokes = runs.map((samples) => createStroke(samples, style, nextId));
		return store.execute(
			addElementsCommand(store.getSnapshot().document, strokes),
		);
	}

	return {
		begin(sample, style, unitsPerPixel) {
			end();
			if (!isUsable(sample)) return;
			const stillRadius = STRAIGHT_LINE.stillRadius * unitsPerPixel;
			const minLength = STRAIGHT_LINE.minLength * unitsPerPixel;
			const snapRadius = STRAIGHT_LINE.snapRadius * unitsPerPixel;
			active = {
				style,
				origin: sample.time,
				samples: [],
				builder: createCenterlineBuilder(style.smoothing),
				predicted: [],
				live: undefined,
				stillRadius2: stillRadius * stillRadius,
				minLength2: minLength * minLength,
				anchor: sample,
				straight: false,
				snapRadius,
				targets: undefined,
				start: undefined,
			};
			add(active, sample);
			startHold(active);
		},

		move(samples, predicted = []) {
			const stroke = active;
			if (stroke === undefined) return;
			for (const sample of samples) add(stroke, sample);
			stroke.predicted = predicted;
			stroke.live = undefined;
			// One check per event, not per sample: a pen that left the resting
			// place restarts the hold from where it is now.
			const last = stroke.samples.at(-1);
			if (
				!stroke.straight &&
				last !== undefined &&
				distance2(last, stroke.anchor) > stroke.stillRadius2
			) {
				stroke.anchor = last;
				startHold(stroke);
			}
		},

		end,

		cancel() {
			if (active === undefined) return false;
			active = undefined;
			stopHold();
			return true;
		},

		getLive() {
			const stroke = active;
			if (stroke === undefined) return undefined;
			if (stroke.straight) {
				stroke.live ??= straightLive(stroke);
				return stroke.live;
			}
			// The tail is computed here, once per frame, not on every pointer event.
			stroke.live ??= {
				style: stroke.style,
				frozen: stroke.builder.frozen,
				tail: stroke.builder.tail(stroke.predicted),
			};
			return stroke.live;
		},

		subscribe(listener) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
	};
}

const NO_POINTS: readonly Point[] = [];

/** The sample at another position; the same object when it does not move. */
function movedTo(sample: InkSample, point: Point): InkSample {
	return sample.x === point.x && sample.y === point.y
		? sample
		: { ...sample, x: point.x, y: point.y };
}

/**
 * A straight stroke has nothing frozen: its end follows the pen. Another
 * frozen array tells the live layer to clear the curve it has drawn so far.
 * The end sits on the newest predicted point, like the tip of a curved stroke,
 * snapped as it will be committed.
 */
function straightLive(stroke: ActiveStroke): LiveStroke {
	const [first] = stroke.samples;
	const end = stroke.predicted.at(-1) ?? stroke.samples.at(-1);
	if (first === undefined || end === undefined) {
		return { style: stroke.style, frozen: NO_POINTS, tail: NO_POINTS };
	}
	const start = stroke.start ?? { x: first.x, y: first.y };
	const snapped = straightLineEnd(
		start,
		end,
		stroke.targets,
		stroke.snapRadius,
	);
	const tail = [start, snapped.point];
	return snapped.snap === undefined
		? { style: stroke.style, frozen: NO_POINTS, tail }
		: { style: stroke.style, frozen: NO_POINTS, tail, snap: snapped.snap };
}
