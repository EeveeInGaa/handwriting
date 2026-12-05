import { getCenterline } from './centerline';
import { boundsFromPoints, unionBounds } from './geometry/bounds';
import type { Bounds, Point } from './geometry/types';
import type { InkDocument, PaperPattern, Stroke } from './model';
import { CANVAS_SIZE, PAPER_SPACING } from './model';

/**
 * What of the paper a point can snap to: the crossings of a grid (squares,
 * dots), only the rows (lines), or nothing (blank). A point never snaps to a
 * grid the page does not show.
 */
export type GridSnap = 'none' | 'rows' | 'crossings';

export function gridSnapOf(pattern: PaperPattern): GridSnap {
	if (pattern === 'blank') return 'none';
	return pattern === 'lines' ? 'rows' : 'crossings';
}

/** Everything a point of one gesture can snap to, collected once when it is needed. */
export type SnapTargets = {
	readonly grid: GridSnap;
	/** The ends of the strokes on the page. */
	readonly points: readonly Point[];
};

/** Where a point snapped to: the end of a stroke, the grid, or nowhere. */
export type SnapKind = 'end' | 'grid';

export type SnappedPoint = {
	readonly point: Point;
	/** `undefined` when nothing was close enough and the point stayed. */
	readonly kind: SnapKind | undefined;
};

/**
 * The targets on a page: its grid and both ends of every stroke's
 * centerline, where the ink visibly starts and ends. A dot has one end. The
 * centerlines are cached, so this costs one pass over the strokes.
 */
export function snapTargets(document: InkDocument): SnapTargets {
	const points: Point[] = [];
	for (const element of document.elements) {
		const line = getCenterline(element);
		const first = line[0];
		const last = line.at(-1);
		if (first !== undefined) points.push(first);
		if (last !== undefined && last !== first) points.push(last);
	}
	return { grid: gridSnapOf(document.paper.pattern), points };
}

/**
 * The grid line nearest to a coordinate, if it lies within `radius`. Only the
 * lines the paper draws count: the edges of the canvas are not grid lines.
 */
export function snapCoordinate(
	value: number,
	radius: number,
): number | undefined {
	const line = Math.round(value / PAPER_SPACING) * PAPER_SPACING;
	if (line <= 0 || line >= CANVAS_SIZE) return undefined;
	return Math.abs(value - line) <= radius ? line : undefined;
}

/**
 * Where a point snaps to within `radius`. The end of a stroke comes first: it
 * is a deliberate target, while the grid is everywhere. Among the ends the
 * nearest one wins. On a grid the point snaps to the nearest crossing; on
 * lines it keeps its x and moves onto the nearest row.
 */
export function snapPoint(
	point: Point,
	targets: SnapTargets,
	radius: number,
): SnappedPoint {
	let nearest: Point | undefined;
	let nearest2 = radius * radius;
	for (const target of targets.points) {
		const dx = target.x - point.x;
		const dy = target.y - point.y;
		const distance2 = dx * dx + dy * dy;
		if (distance2 <= nearest2) {
			nearest = target;
			nearest2 = distance2;
		}
	}
	if (nearest !== undefined) {
		return { point: { x: nearest.x, y: nearest.y }, kind: 'end' };
	}

	if (targets.grid === 'rows') {
		const y = snapCoordinate(point.y, radius);
		if (y !== undefined) return { point: { x: point.x, y }, kind: 'grid' };
	} else if (targets.grid === 'crossings') {
		const x = snapCoordinate(point.x, radius);
		const y = snapCoordinate(point.y, radius);
		if (
			x !== undefined &&
			y !== undefined &&
			(x - point.x) ** 2 + (y - point.y) ** 2 <= radius * radius
		) {
			return { point: { x, y }, kind: 'grid' };
		}
	}
	return { point, kind: undefined };
}

/** Bounds of the centerlines, the visible middle of the ink. `undefined` without strokes. */
export function centerlineBounds(
	strokes: readonly Stroke[],
): Bounds | undefined {
	let result: Bounds | undefined;
	for (const stroke of strokes) {
		const bounds = boundsFromPoints(getCenterline(stroke));
		if (bounds === undefined) continue;
		result = result === undefined ? bounds : unionBounds(result, bounds);
	}
	return result;
}

/**
 * The shift along one axis that puts the nearer of two edges onto a grid
 * line, or 0 when neither is within `radius`.
 */
function edgeShift(min: number, max: number, radius: number): number {
	let best = 0;
	let bestDistance = Number.POSITIVE_INFINITY;
	for (const edge of [min, max]) {
		const line = snapCoordinate(edge, radius);
		if (line === undefined) continue;
		const shift = line - edge;
		if (Math.abs(shift) < bestDistance) {
			best = shift;
			bestDistance = Math.abs(shift);
		}
	}
	return best;
}

/**
 * The offset of a moving selection, snapped so that an edge of its
 * centerline bounds lies on a grid line. Each axis snaps on its own, so a
 * selection can sit on a row and still move freely sideways; on lines only
 * the rows count. `bounds` are the bounds before the move.
 */
export function snapOffset(
	bounds: Bounds | undefined,
	offset: Point,
	grid: GridSnap,
	radius: number,
): Point {
	if (bounds === undefined || grid === 'none') return offset;
	const dy = edgeShift(bounds.minY + offset.y, bounds.maxY + offset.y, radius);
	const dx =
		grid === 'crossings'
			? edgeShift(bounds.minX + offset.x, bounds.maxX + offset.x, radius)
			: 0;
	return { x: offset.x + dx, y: offset.y + dy };
}
