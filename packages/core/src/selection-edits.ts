import type { ElementsCommand } from './commands';
import { replaceElementsCommand } from './commands';
import type { IdGenerator } from './environment';
import type { Bounds, Point } from './geometry/types';
import type {
	DocumentElement,
	HexColor,
	InkDocument,
	InkSample,
	Stroke,
	StrokeStyle,
} from './model';
import {
	clampOffset,
	selectedStrokes,
	selectionExtent,
	strokesExtent,
	translateStroke,
} from './select';

/**
 * How far duplicated and pasted strokes sit from their originals, in document
 * units on each axis: enough to see that there are two, close enough that the
 * copy is clearly related.
 */
export const COPY_OFFSET = 16;

/**
 * The part of a stroke style that a selection can change. Smoothing is left
 * out on purpose: fragments are stored with smoothing 0 because their samples
 * already are the visible line, and smoothing them again would change it.
 */
export type StyleChange = Partial<
	Pick<StrokeStyle, 'color' | 'width' | 'opacity'>
>;

/** A style value the selected strokes share, or `'mixed'` when they differ. */
export type Shared<T> = T | 'mixed';

export type SelectionStyle = {
	readonly color: Shared<HexColor>;
	readonly width: Shared<number>;
	readonly opacity: Shared<number>;
};

/** `horizontal` swaps left and right, `vertical` swaps top and bottom. */
export type MirrorAxis = 'horizontal' | 'vertical';

/**
 * The offset for a copy: `COPY_OFFSET` down and to the right, or up and to the
 * left on an axis where that does not fit, so a copy never lands exactly on
 * its original when there is room on the other side.
 */
export function copyOffset(extent: Bounds | undefined): Point {
	const forward = clampOffset(extent, { x: COPY_OFFSET, y: COPY_OFFSET });
	const backward = clampOffset(extent, { x: -COPY_OFFSET, y: -COPY_OFFSET });
	const pick = (a: number, b: number) => (Math.abs(a) >= Math.abs(b) ? a : b);
	return { x: pick(forward.x, backward.x), y: pick(forward.y, backward.y) };
}

/** Copies of the strokes under new ids, moved by the offset, in the same order. */
export function copyStrokes(
	strokes: readonly Stroke[],
	nextId: IdGenerator,
): Stroke[] {
	const offset = copyOffset(strokesExtent(strokes));
	return strokes.map((stroke) => ({
		...translateStroke(stroke, offset),
		id: nextId(),
	}));
}

/**
 * Changes color, width or opacity of the selected strokes, each in its place.
 * Strokes that already have the requested style stay untouched, so a change
 * that changes nothing is an empty command and no history entry.
 */
export function restyleCommand(
	document: InkDocument,
	ids: ReadonlySet<string>,
	change: StyleChange,
): ElementsCommand {
	const replacements = new Map<string, readonly DocumentElement[]>();
	for (const stroke of selectedStrokes(document, ids)) {
		const style = { ...stroke.style, ...change };
		if (
			style.color === stroke.style.color &&
			style.width === stroke.style.width &&
			style.opacity === stroke.style.opacity
		) {
			continue;
		}
		replacements.set(stroke.id, [{ ...stroke, style }]);
	}
	return replaceElementsCommand(document, replacements);
}

/** The style the selected strokes share, per property, or `undefined` without a selection. */
export function selectionStyle(
	document: InkDocument,
	ids: ReadonlySet<string>,
): SelectionStyle | undefined {
	const [first, ...rest] = selectedStrokes(document, ids);
	if (first === undefined) return undefined;
	const shared = <T>(value: T, read: (stroke: Stroke) => T): Shared<T> =>
		rest.every((stroke) => read(stroke) === value) ? value : 'mixed';
	return {
		color: shared(first.style.color, (stroke) => stroke.style.color),
		width: shared(first.style.width, (stroke) => stroke.style.width),
		opacity: shared(first.style.opacity, (stroke) => stroke.style.opacity),
	};
}

const FULL_TURN = 2 * Math.PI;

/** An angle in [0, 2π), the range a document accepts for the azimuth. */
function normalizeAngle(angle: number): number {
	const turned = angle % FULL_TURN;
	return turned < 0 ? turned + FULL_TURN : turned;
}

/**
 * A sample reflected across the line through `center` along the axis. The pen
 * angles are reflected too, so the stored tilt still matches the stroke: the
 * azimuth runs clockwise from the positive x axis, so swapping left and right
 * turns it into π − azimuth, swapping top and bottom into −azimuth.
 */
function mirrorSample(
	sample: InkSample,
	axis: MirrorAxis,
	center: Point,
): InkSample {
	const { tiltX, tiltY, azimuth } = sample;
	if (axis === 'horizontal') {
		return {
			...sample,
			x: 2 * center.x - sample.x,
			...(tiltX !== undefined && { tiltX: -tiltX }),
			...(azimuth !== undefined && {
				azimuth: normalizeAngle(Math.PI - azimuth),
			}),
		};
	}
	return {
		...sample,
		y: 2 * center.y - sample.y,
		...(tiltY !== undefined && { tiltY: -tiltY }),
		...(azimuth !== undefined && { azimuth: normalizeAngle(-azimuth) }),
	};
}

/**
 * Mirrors the selected strokes across the middle of their extent, so the
 * selection keeps its place and size and stays on the canvas. The centerline
 * of the mirrored samples is the mirrored centerline: smoothing does not
 * depend on the direction in space.
 */
export function mirrorCommand(
	document: InkDocument,
	ids: ReadonlySet<string>,
	axis: MirrorAxis,
): ElementsCommand {
	const replacements = new Map<string, readonly DocumentElement[]>();
	const extent = selectionExtent(document, ids);
	if (extent !== undefined) {
		const center = {
			x: (extent.minX + extent.maxX) / 2,
			y: (extent.minY + extent.maxY) / 2,
		};
		for (const stroke of selectedStrokes(document, ids)) {
			replacements.set(stroke.id, [
				{
					...stroke,
					samples: stroke.samples.map((sample) =>
						mirrorSample(sample, axis, center),
					),
				},
			]);
		}
	}
	return replaceElementsCommand(document, replacements);
}
