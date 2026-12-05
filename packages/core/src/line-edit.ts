import type { ElementsCommand } from './commands';
import { replaceElementsCommand } from './commands';
import type { Point } from './geometry/types';
import type { InkDocument, Stroke } from './model';
import { CANVAS_SIZE } from './model';
import { selectedStrokes } from './select';
import type { SnapTargets } from './snap';
import { snapTargets } from './snap';
import { straightLineEnd } from './tools/pen-controller';

/** One of the two ends of a straight line. */
export type LineEnd = 'start' | 'end';

/** A straight line that can be edited by its ends. */
export type StraightLine = {
	readonly stroke: Stroke;
	readonly start: Point;
	readonly end: Point;
};

/**
 * Whether a stroke is a straight line: exactly two samples and no smoothing,
 * which is how a held pen commits a line. Its centerline runs straight from
 * one sample to the other, so the samples are its visible ends.
 */
export function isStraightLine(stroke: Stroke): boolean {
	return stroke.samples.length === 2 && stroke.style.smoothing === 0;
}

/** The straight line when exactly one stroke is selected and it is straight. */
export function straightLineOf(
	document: InkDocument,
	ids: ReadonlySet<string>,
): StraightLine | undefined {
	if (ids.size !== 1) return undefined;
	const [stroke] = selectedStrokes(document, ids);
	if (stroke === undefined || !isStraightLine(stroke)) return undefined;
	const [first, last] = stroke.samples;
	if (first === undefined || last === undefined) return undefined;
	return {
		stroke,
		start: { x: first.x, y: first.y },
		end: { x: last.x, y: last.y },
	};
}

/** The end within `radius` of a point, the nearer one when both are. */
export function lineEndAt(
	line: StraightLine,
	point: Point,
	radius: number,
): LineEnd | undefined {
	const toStart = Math.hypot(point.x - line.start.x, point.y - line.start.y);
	const toEnd = Math.hypot(point.x - line.end.x, point.y - line.end.y);
	if (Math.min(toStart, toEnd) > radius) return undefined;
	return toStart <= toEnd ? 'start' : 'end';
}

/**
 * What an end of a line can snap to: the grid and the ends of every other
 * stroke. The line's own ends are left out, or an end would stick to where it
 * already is.
 */
export function lineSnapTargets(
	document: InkDocument,
	line: StraightLine,
): SnapTargets {
	return snapTargets({
		...document,
		elements: document.elements.filter(
			(element) => element.id !== line.stroke.id,
		),
	});
}

/** The line with one end dragged to a new place, and what that end snapped to. */
export type DraggedLine = {
	readonly stroke: Stroke;
	/** Where the end snapped to an end of a stroke or the grid, for the ring. */
	readonly snap: Point | undefined;
};

function clampToCanvas(point: Point): Point {
	return {
		x: Math.min(CANVAS_SIZE, Math.max(0, point.x)),
		y: Math.min(CANVAS_SIZE, Math.max(0, point.y)),
	};
}

/**
 * Moves one end of a line to the pointer. It snaps exactly as an end does
 * while drawing a straight line, around the end that stays, and stays on
 * the canvas. An end on top of the other one would make a dot, so then the
 * line stays as it was. Only the position of the sample changes: time,
 * pressure and pen angles stay.
 */
export function dragLineEnd(
	line: StraightLine,
	which: LineEnd,
	pointer: Point,
	targets: SnapTargets,
	snapRadius: number,
): DraggedLine {
	const fixed = which === 'start' ? line.end : line.start;
	const snapped = straightLineEnd(fixed, pointer, targets, snapRadius);
	const point = clampToCanvas(snapped.point);
	if (point.x === fixed.x && point.y === fixed.y) {
		return { stroke: line.stroke, snap: undefined };
	}
	const index = which === 'start' ? 0 : 1;
	const samples = line.stroke.samples.map((sample, at) =>
		at === index ? { ...sample, x: point.x, y: point.y } : sample,
	);
	// Stroke ends and grid points lie on the canvas, so a snapped end is never clamped.
	return { stroke: { ...line.stroke, samples }, snap: snapped.snap };
}

/** Puts the edited line in place of the original, with the same id and place in the order. */
export function lineEditCommand(
	document: InkDocument,
	edited: Stroke,
): ElementsCommand {
	const original = document.elements.find(
		(element) => element.id === edited.id,
	);
	if (original === undefined || original === edited) {
		return replaceElementsCommand(document, new Map());
	}
	return replaceElementsCommand(document, new Map([[edited.id, [edited]]]));
}
