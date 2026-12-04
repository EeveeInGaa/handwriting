import { getCenterline } from './centerline';
import { createStroke } from './create';
import type { IdGenerator } from './environment';
import type { LinePiece } from './fragment';
import { bakePiece, fragmentStyle } from './fragment';
import {
	boundsFromPoints,
	expandBounds,
	intersectBounds,
} from './geometry/bounds';
import type { Capsule, Span } from './geometry/capsule';
import {
	capsuleBounds,
	capsulesAlong,
	segmentInCapsule,
} from './geometry/capsule';
import { distance, pathLength, pointBetween } from './geometry/point';
import type { Bounds, Point } from './geometry/types';
import type { Stroke } from './model';
import { getStrokeBounds } from './stroke-bounds';

/** `whole` removes every stroke the eraser touches, `partial` cuts out only what it covers. */
export type EraserMode = 'whole' | 'partial';

/**
 * Shortest piece that is kept after cutting, in document units. A shorter
 * piece would still draw a full round dot of the stroke width, much more ink
 * than was actually left outside the eraser.
 */
export const MIN_FRAGMENT_LENGTH = 0.25;

function segmentBounds(start: Point, end: Point): Bounds {
	return {
		minX: Math.min(start.x, end.x),
		minY: Math.min(start.y, end.y),
		maxX: Math.max(start.x, end.x),
		maxY: Math.max(start.y, end.y),
	};
}

/** Capsules whose bounds can reach the segment, with their spans on it. */
function spansOn(
	start: Point,
	end: Point,
	capsules: readonly Capsule[],
	reach: readonly Bounds[],
): Span[] {
	const bounds = segmentBounds(start, end);
	const spans: Span[] = [];
	capsules.forEach((capsule, i) => {
		const capsuleReach = reach[i];
		if (capsuleReach === undefined) return;
		if (intersectBounds(bounds, capsuleReach) === undefined) return;
		const span = segmentInCapsule(start, end, capsule);
		if (span !== undefined) spans.push(span);
	});
	return spans;
}

/** Whether any capsule touches the polyline. A line of one point is a dot. */
export function lineTouched(
	line: readonly Point[],
	capsules: readonly Capsule[],
): boolean {
	const reach = capsules.map(capsuleBounds);
	const [first] = line;
	if (first === undefined) return false;
	if (line.length === 1)
		return spansOn(first, first, capsules, reach).length > 0;
	for (let i = 1; i < line.length; i++) {
		const start = line[i - 1];
		const end = line[i];
		if (start === undefined || end === undefined) continue;
		if (spansOn(start, end, capsules, reach).length > 0) return true;
	}
	return false;
}

/** The parts of [0, 1] that no span covers, longer than zero. */
function keptSpans(erased: Span[]): Span[] {
	erased.sort((a, b) => a.from - b.from);
	const kept: Span[] = [];
	let cursor = 0;
	for (const span of erased) {
		if (span.from > cursor) kept.push({ from: cursor, to: span.from });
		cursor = Math.max(cursor, span.to);
	}
	if (cursor < 1) kept.push({ from: cursor, to: 1 });
	return kept;
}

/**
 * Cuts everything the capsules cover out of a polyline and returns the
 * pieces that remain, or `undefined` when nothing was cut. The pieces lie
 * exactly on the line: their points are points of the line, and their ends are
 * the exact positions where it enters and leaves a capsule. A line of one
 * point is either kept whole or removed. Pieces shorter than
 * `MIN_FRAGMENT_LENGTH` are dropped.
 *
 * A capsule that only touches the line in one point cuts nothing: removing a
 * single point would split the line without a visible gap.
 */
export function cutLine(
	line: readonly Point[],
	capsules: readonly Capsule[],
): LinePiece[] | undefined {
	if (line.length <= 1) return lineTouched(line, capsules) ? [] : undefined;

	const reach = capsules.map(capsuleBounds);
	const pieces: LinePiece[] = [];
	let current: { points: Point[]; from: number } | undefined;
	let travelled = 0;
	let cut = false;

	function close(): void {
		if (current === undefined) return;
		if (pathLength(current.points) >= MIN_FRAGMENT_LENGTH) pieces.push(current);
		current = undefined;
	}

	for (let i = 1; i < line.length; i++) {
		const start = line[i - 1];
		const end = line[i];
		if (start === undefined || end === undefined) continue;
		const length = distance(start, end);
		const erased = spansOn(start, end, capsules, reach).filter(
			(span) => span.to > span.from,
		);
		if (erased.length > 0) cut = true;

		const kept = erased.length === 0 ? [{ from: 0, to: 1 }] : keptSpans(erased);
		if (kept[0] === undefined || kept[0].from > 0) close();
		for (const { from, to } of kept) {
			if (current === undefined) {
				current = {
					points: [from === 0 ? start : pointBetween(start, end, from)],
					from: travelled + from * length,
				};
			}
			current.points.push(to === 1 ? end : pointBetween(start, end, to));
			if (to < 1) close();
		}
		travelled += length;
	}
	close();
	return cut ? pieces : undefined;
}

/**
 * What erasing along `path` does to one stroke: `undefined` when the eraser
 * misses it, otherwise the strokes that replace it (none when it is gone).
 *
 * The eraser touches the ink, not just the centerline, so each capsule grows
 * by half the stroke width. Cut pieces keep their exact shape: they are baked
 * into strokes whose samples are the visible centerline, with smoothing off.
 */
export function eraseStroke(
	stroke: Stroke,
	path: readonly Point[],
	radius: number,
	mode: EraserMode,
	nextId: IdGenerator,
): readonly Stroke[] | undefined {
	const strokeBounds = getStrokeBounds(stroke);
	const pathBounds = boundsFromPoints(path);
	if (strokeBounds === undefined || pathBounds === undefined) return undefined;
	if (
		intersectBounds(strokeBounds, expandBounds(pathBounds, radius)) ===
		undefined
	) {
		return undefined;
	}

	const line = getCenterline(stroke);
	const capsules = capsulesAlong(path, radius + stroke.style.width / 2);
	if (mode === 'whole') return lineTouched(line, capsules) ? [] : undefined;

	const pieces = cutLine(line, capsules);
	if (pieces === undefined) return undefined;
	const length = pathLength(line);
	const style = fragmentStyle(stroke.style);
	return pieces.flatMap((piece) =>
		bakePiece(stroke, length, piece).map((samples) =>
			createStroke(samples, style, nextId),
		),
	);
}
