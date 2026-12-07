import { getCenterline } from './centerline';
import type { ElementsCommand } from './commands';
import { replaceElementsCommand } from './commands';
import type { Affine } from './geometry/affine';
import { applyAffine, rotationAbout, scalingAbout } from './geometry/affine';
import { boundsContainPoint, clampToCanvas } from './geometry/bounds';
import { convexHull } from './geometry/hull';
import type { Bounds, Point } from './geometry/types';
import { LIMITS } from './limits';
import type { DocumentElement, InkDocument, InkSample, Stroke } from './model';
import { CANVAS_SIZE } from './model';
import { selectedStrokes } from './select';

/** The corners of the frame scale the selection, the handle on the stem rotates it. */
export type SelectionHandle = 'nw' | 'ne' | 'se' | 'sw' | 'rotate';

/**
 * Where the frame and its handles sit around the selected ink, in document
 * units. The host converts sizes given in screen points with the zoom.
 */
export type FrameLayout = {
	/** Space between the ink and the frame. */
	readonly gap: number;
	/** Length of the stem from the frame to the rotation handle. */
	readonly stem: number;
	/** The edge the rotation handle sits on; the host keeps the other one free. */
	readonly rotateSide: 'top' | 'bottom';
};

export type SelectionFrame = {
	readonly frame: Bounds;
	/** Where the stem leaves the frame. */
	readonly stemBase: Point;
	readonly handles: Readonly<Record<SelectionHandle, Point>>;
};

/**
 * A rotation and a uniform scaling of the selection as one matrix. `angle`
 * and `scale` are kept apart from it because the pen angles turn with the
 * rotation and the stroke width grows with the scale.
 */
export type SelectionTransform = {
	readonly matrix: Affine;
	/** Radians, clockwise on the screen. */
	readonly angle: number;
	readonly scale: number;
};

/**
 * The smallest size the longer side of the selection can be scaled down to,
 * in document units: below that, the strokes collapse into a blot that the
 * handles cover.
 */
export const MIN_SELECTION_SIZE = 8;

/** How close to a multiple of a quarter turn a rotation snaps onto it: 4°. */
export const ROTATION_SNAP = (4 * Math.PI) / 180;

const QUARTER_TURN = Math.PI / 2;
const FULL_TURN = 2 * Math.PI;

/**
 * The frame around the selected ink and its handles. Handles are kept on the
 * canvas, so a selection at the edge can still be scaled and rotated; there
 * they may sit on the frame or inside it.
 */
export function selectionFrame(
	bounds: Bounds,
	layout: FrameLayout,
): SelectionFrame {
	const { gap, stem, rotateSide } = layout;
	const frame = {
		minX: bounds.minX - gap,
		minY: bounds.minY - gap,
		maxX: bounds.maxX + gap,
		maxY: bounds.maxY + gap,
	};
	const middle = (frame.minX + frame.maxX) / 2;
	const edge = rotateSide === 'top' ? frame.minY : frame.maxY;
	const outward = rotateSide === 'top' ? -stem : stem;
	return {
		frame,
		stemBase: clampToCanvas({ x: middle, y: edge }),
		handles: {
			nw: clampToCanvas({ x: frame.minX, y: frame.minY }),
			ne: clampToCanvas({ x: frame.maxX, y: frame.minY }),
			se: clampToCanvas({ x: frame.maxX, y: frame.maxY }),
			sw: clampToCanvas({ x: frame.minX, y: frame.maxY }),
			rotate: clampToCanvas({ x: middle, y: edge + outward }),
		},
	};
}

/**
 * The handle within `radius` of the point, the nearest if several are, or
 * `undefined`. Inside the ink bounds no handle counts: that area moves the
 * selection, so a small selection whose handles overlap it can still be
 * dragged.
 */
export function handleAt(
	bounds: Bounds,
	layout: FrameLayout,
	point: Point,
	radius: number,
): SelectionHandle | undefined {
	if (boundsContainPoint(bounds, point)) return undefined;
	const { handles } = selectionFrame(bounds, layout);
	let best: SelectionHandle | undefined;
	let bestDistance = radius;
	for (const name of Object.keys(handles) as SelectionHandle[]) {
		const handle = handles[name];
		const distance = Math.hypot(point.x - handle.x, point.y - handle.y);
		if (distance <= bestDistance) {
			best = name;
			bestDistance = distance;
		}
	}
	return best;
}

/**
 * The corner opposite a scale handle: it stays in place while scaling. Ink can
 * reach half its width over the canvas edge; the corner is then taken on the
 * edge, because scaling down around a point outside would push samples out too.
 */
export function scaleAnchor(
	bounds: Bounds,
	handle: Exclude<SelectionHandle, 'rotate'>,
): Point {
	return clampToCanvas(oppositeCorner(bounds, handle));
}

function oppositeCorner(
	bounds: Bounds,
	handle: Exclude<SelectionHandle, 'rotate'>,
): Point {
	switch (handle) {
		case 'nw':
			return { x: bounds.maxX, y: bounds.maxY };
		case 'ne':
			return { x: bounds.minX, y: bounds.maxY };
		case 'se':
			return { x: bounds.minX, y: bounds.minY };
		case 'sw':
			return { x: bounds.maxX, y: bounds.minY };
	}
}

/**
 * Everything of the strokes that must stay on the canvas (centerline and
 * samples, as for a move), reduced to its convex hull. A transform keeps all
 * of them on the canvas exactly when it keeps the hull there, so each frame
 * of a gesture tests a few points instead of every sample.
 */
export function strokesHull(strokes: readonly Stroke[]): Point[] {
	const points: Point[] = [];
	for (const stroke of strokes) {
		points.push(...getCenterline(stroke), ...stroke.samples);
	}
	return convexHull(points);
}

/**
 * The scale factor for a pointer at `point` that grabbed a corner at
 * `start`: the share of the way from the anchor to the start that the
 * pointer covers along that diagonal. The factor stays between the smallest
 * size (`MIN_SELECTION_SIZE`) and the largest that keeps the hull on the
 * canvas, so scaling stops at the edge as moving does.
 */
export function scaleFactor(
	anchor: Point,
	start: Point,
	point: Point,
	bounds: Bounds,
	hull: readonly Point[],
): number {
	const dx = start.x - anchor.x;
	const dy = start.y - anchor.y;
	const length = dx * dx + dy * dy;
	const raw =
		length === 0
			? 1
			: ((point.x - anchor.x) * dx + (point.y - anchor.y) * dy) / length;
	const longer = Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY);
	const min = longer > 0 ? Math.min(1, MIN_SELECTION_SIZE / longer) : 1;
	let max = Number.POSITIVE_INFINITY;
	for (const q of hull) {
		for (const [from, to] of [
			[anchor.x, q.x],
			[anchor.y, q.y],
		] as const) {
			// The point moves along from + f·(to − from) and must stay in [0, size].
			if (to > from) max = Math.min(max, (CANVAS_SIZE - from) / (to - from));
			if (to < from) max = Math.min(max, from / (from - to));
		}
	}
	return Math.max(min, Math.min(Math.max(max, min), raw));
}

/** The angle snapped onto the nearest quarter turn when it is within `ROTATION_SNAP` of it. */
export function snapAngle(angle: number): number {
	// `+ 0` turns −0 into 0, so no turn is always the same value.
	const nearest = Math.round(angle / QUARTER_TURN) * QUARTER_TURN + 0;
	return Math.abs(angle - nearest) <= ROTATION_SNAP ? nearest : angle;
}

/** Whether the transform keeps every point on the canvas. */
export function keepsOnCanvas(
	matrix: Affine,
	points: readonly Point[],
): boolean {
	// Rounding in the matrix must not stop a rotation by a quarter turn at the edge.
	const slack = 1e-6;
	return points.every((point) => {
		const { x, y } = applyAffine(matrix, point);
		return (
			x >= -slack &&
			y >= -slack &&
			x <= CANVAS_SIZE + slack &&
			y <= CANVAS_SIZE + slack
		);
	});
}

export function scaleTransform(
	anchor: Point,
	factor: number,
): SelectionTransform {
	return { matrix: scalingAbout(anchor, factor), angle: 0, scale: factor };
}

export function rotateTransform(
	pivot: Point,
	angle: number,
): SelectionTransform {
	return { matrix: rotationAbout(pivot, angle), angle, scale: 1 };
}

function normalizeAngle(angle: number): number {
	const turned = angle % FULL_TURN;
	return turned < 0 ? turned + FULL_TURN : turned;
}

/** A tilt of exactly ±90° has no finite tangent; this is as flat as a pen gets. */
const FLATTEST_TILT = 89.999;

function toRadians(degrees: number): number {
	return (degrees * Math.PI) / 180;
}

function toDegrees(radians: number): number {
	return (radians * 180) / Math.PI;
}

/**
 * The pen angles of a sample turned with the ink. The azimuth simply gains
 * the angle. `tiltX` and `tiltY` are the slopes of the pen towards x and y;
 * their tangents form the direction the pen leans in, which turns like any
 * vector in the plane. Altitude does not change in a turn.
 */
function rotateAngles(sample: InkSample, angle: number): InkSample {
	const { tiltX, tiltY, azimuth } = sample;
	const turned: { -readonly [K in keyof InkSample]: InkSample[K] } = {
		...sample,
	};
	if (azimuth !== undefined) turned.azimuth = normalizeAngle(azimuth + angle);
	if (tiltX !== undefined && tiltY !== undefined) {
		const flat = (tilt: number) =>
			Math.tan(
				toRadians(Math.max(-FLATTEST_TILT, Math.min(FLATTEST_TILT, tilt))),
			);
		const vx = flat(tiltX);
		const vy = flat(tiltY);
		const cos = Math.cos(angle);
		const sin = Math.sin(angle);
		turned.tiltX = toDegrees(Math.atan(cos * vx - sin * vy));
		turned.tiltY = toDegrees(Math.atan(sin * vx + cos * vy));
	}
	return turned;
}

/**
 * The stroke rotated and scaled: a new object under the same id. The samples
 * move, the pen angles turn with them and the width grows with the scale.
 * The smoothing stays, so a baked fragment keeps smoothing 0. Rotating and
 * uniform scaling keep shapes similar, so the centerline of the moved samples
 * is the moved centerline.
 */
export function transformStroke(
	stroke: Stroke,
	transform: SelectionTransform,
): Stroke {
	const { matrix, angle, scale } = transform;
	return {
		...stroke,
		style: {
			...stroke.style,
			width: Math.min(LIMITS.maxStrokeWidth, stroke.style.width * scale),
		},
		samples: stroke.samples.map((sample) => {
			const { x, y } = applyAffine(matrix, sample);
			const moved = { ...sample, x, y };
			return angle === 0 ? moved : rotateAngles(moved, angle);
		}),
	};
}

/** Whether the transform changes nothing. */
function isIdentity({ angle, scale }: SelectionTransform): boolean {
	return angle % FULL_TURN === 0 && scale === 1;
}

/** Rotates and scales the selected strokes, each in its place in the stacking order. */
export function transformCommand(
	document: InkDocument,
	ids: ReadonlySet<string>,
	transform: SelectionTransform,
): ElementsCommand {
	const replacements = new Map<string, readonly DocumentElement[]>();
	if (!isIdentity(transform)) {
		for (const stroke of selectedStrokes(document, ids)) {
			replacements.set(stroke.id, [transformStroke(stroke, transform)]);
		}
	}
	return replaceElementsCommand(document, replacements);
}
