import { getCenterline } from './centerline';
import type { ElementsCommand } from './commands';
import { replaceElementsCommand } from './commands';
import { lineTouched } from './erase';
import {
	boundsContainPoint,
	boundsFromPoints,
	expandBounds,
	intersectBounds,
	unionBounds,
} from './geometry/bounds';
import { lineMeetsOutline, pointInPolygon } from './geometry/polygon';
import type { Bounds, Point } from './geometry/types';
import type { DocumentElement, InkDocument, Stroke } from './model';
import { CANVAS_SIZE } from './model';
import { getStrokeBounds } from './stroke-bounds';

/**
 * The topmost stroke whose ink lies within `radius` of the point, or
 * `undefined`. The test runs on the shared centerline, grown by half the
 * stroke width, exactly like the eraser.
 */
export function strokeAt(
	document: InkDocument,
	point: Point,
	radius: number,
): Stroke | undefined {
	const elements = document.elements;
	for (let i = elements.length - 1; i >= 0; i--) {
		const element = elements[i];
		if (element === undefined) continue;
		const reach = radius + element.style.width / 2;
		const bounds = getStrokeBounds(element);
		if (bounds === undefined) continue;
		if (!boundsContainPoint(expandBounds(bounds, radius), point)) continue;
		const disc = { start: point, end: point, radius: reach };
		if (lineTouched(getCenterline(element), [disc])) return element;
	}
	return undefined;
}

/**
 * The ids of the strokes that the polygon reaches, in document order: any
 * part of their centerline lies inside it. A lasso that catches only the end
 * of a stroke selects the whole stroke, so everything that shows as caught
 * moves with the selection. Points of a long straight section can lie many
 * units apart, so a line that only passes through is found by the segments
 * that meet the outline.
 */
export function strokesInside(
	document: InkDocument,
	polygon: readonly Point[],
): string[] {
	const area = boundsFromPoints(polygon);
	if (area === undefined || polygon.length < 3) return [];
	const ids: string[] = [];
	for (const element of document.elements) {
		const bounds = getStrokeBounds(element);
		if (bounds === undefined || intersectBounds(bounds, area) === undefined) {
			continue;
		}
		const line = getCenterline(element);
		if (
			line.some((point) => pointInPolygon(point, polygon)) ||
			lineMeetsOutline(line, polygon)
		) {
			ids.push(element.id);
		}
	}
	return ids;
}

/** The four corners of the rectangle spanned by two points. */
export function rectanglePolygon(from: Point, to: Point): Point[] {
	return [from, { x: to.x, y: from.y }, to, { x: from.x, y: to.y }];
}

/** The selected strokes, in document order. */
export function selectedStrokes(
	document: InkDocument,
	ids: ReadonlySet<string>,
): Stroke[] {
	return document.elements.filter((element) => ids.has(element.id));
}

/** Bounds of the ink of the selected strokes, or `undefined` when none of them exists. */
export function selectionBounds(
	document: InkDocument,
	ids: ReadonlySet<string>,
): Bounds | undefined {
	let result: Bounds | undefined;
	for (const element of selectedStrokes(document, ids)) {
		const bounds = getStrokeBounds(element);
		if (bounds === undefined) continue;
		result = result === undefined ? bounds : unionBounds(result, bounds);
	}
	return result;
}

/**
 * The same stroke, moved: a new object under the same id, so the selection,
 * undo and redo keep referring to it. Only the samples move; the style stays,
 * including the smoothing of baked fragments.
 */
export function translateStroke(stroke: Stroke, offset: Point): Stroke {
	return {
		...stroke,
		samples: stroke.samples.map((sample) => ({
			...sample,
			x: sample.x + offset.x,
			y: sample.y + offset.y,
		})),
	};
}

/**
 * What of the strokes must stay on the canvas: the centerline, which is
 * drawn, and the samples, which are stored. With smoothing, the samples can
 * lie outside the centerline at sharp turns. `undefined` without strokes.
 */
export function strokesExtent(strokes: readonly Stroke[]): Bounds | undefined {
	let extent: Bounds | undefined;
	for (const stroke of strokes) {
		for (const bounds of [
			boundsFromPoints(getCenterline(stroke)),
			boundsFromPoints(stroke.samples),
		]) {
			if (bounds === undefined) continue;
			extent = extent === undefined ? bounds : unionBounds(extent, bounds);
		}
	}
	return extent;
}

/**
 * The extent of the selected strokes (see `strokesExtent`). A move computes
 * it once and clamps every offset against it.
 */
export function selectionExtent(
	document: InkDocument,
	ids: ReadonlySet<string>,
): Bounds | undefined {
	return strokesExtent(selectedStrokes(document, ids));
}

/** The offset limited so that the extent stays on the canvas. */
export function clampOffset(extent: Bounds | undefined, offset: Point): Point {
	if (extent === undefined) return { x: 0, y: 0 };
	return {
		x: clamp(offset.x, -extent.minX, CANVAS_SIZE - extent.maxX),
		y: clamp(offset.y, -extent.minY, CANVAS_SIZE - extent.maxY),
	};
}

/** Between `min` and `max`; 0 when the range is empty, so nothing moves further out. */
function clamp(value: number, min: number, max: number): number {
	if (min > max) return 0;
	return Math.min(max, Math.max(min, value));
}

/** Moves the selected strokes by the offset, each in its place in the stacking order. */
export function moveCommand(
	document: InkDocument,
	ids: ReadonlySet<string>,
	offset: Point,
): ElementsCommand {
	const replacements = new Map<string, readonly DocumentElement[]>();
	if (offset.x !== 0 || offset.y !== 0) {
		for (const element of selectedStrokes(document, ids)) {
			replacements.set(element.id, [translateStroke(element, offset)]);
		}
	}
	return replaceElementsCommand(document, replacements);
}

/** Removes the selected strokes. */
export function deleteCommand(
	document: InkDocument,
	ids: ReadonlySet<string>,
): ElementsCommand {
	const replacements = new Map<string, readonly DocumentElement[]>();
	for (const element of selectedStrokes(document, ids)) {
		replacements.set(element.id, []);
	}
	return replaceElementsCommand(document, replacements);
}
