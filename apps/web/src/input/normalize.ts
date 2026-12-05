import type { CanvasView, InkSample, Point } from '@handwriting/core';
import { CANVAS_SIZE, FIT_VIEW } from '@handwriting/core';

/**
 * Maps viewport coordinates (`clientX`, `clientY`) to document units. Built
 * from the canvas rectangle and the view once per gesture, so pointer events
 * never trigger a layout read.
 */
export type ScreenToDocument = {
	readonly left: number;
	readonly top: number;
	/** Document units per CSS pixel at the zoom of the view. */
	readonly unitsPerPixel: number;
	/** The document point in the top left corner of the paper. */
	readonly origin: Point;
};

export function screenToDocument(
	rect: {
		readonly left: number;
		readonly top: number;
		readonly width: number;
	},
	view: CanvasView = FIT_VIEW,
): ScreenToDocument {
	return {
		left: rect.left,
		top: rect.top,
		unitsPerPixel: rect.width > 0 ? CANVAS_SIZE / (rect.width * view.zoom) : 1,
		origin: { x: view.x, y: view.y },
	};
}

/** The document point under a viewport point. */
export function toDocumentPoint(
	client: Point,
	transform: ScreenToDocument,
): Point {
	return {
		x:
			transform.origin.x +
			(client.x - transform.left) * transform.unitsPerPixel,
		y:
			transform.origin.y + (client.y - transform.top) * transform.unitsPerPixel,
	};
}

/** The fields of a `PointerEvent` that a sample is made from. */
export type PointerSampleSource = {
	readonly clientX: number;
	readonly clientY: number;
	readonly timeStamp: number;
	readonly pointerType: string;
	readonly pressure: number;
	readonly tiltX: number;
	readonly tiltY: number;
	/** Missing in browsers without Pointer Events level 3 angles. */
	readonly altitudeAngle?: number;
	readonly azimuthAngle?: number;
};

const MAX_TILT = 90;
const MAX_AZIMUTH = 2 * Math.PI;
const MAX_ALTITUDE = Math.PI / 2;

function clamp(value: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, value));
}

/**
 * Normalizes one pointer event into a sample. Values are clamped to the ranges
 * a document accepts. Angles are kept for pens only: mice and fingers report
 * placeholder angles that carry no information.
 */
export function toInkSample(
	event: PointerSampleSource,
	transform: ScreenToDocument,
): InkSample {
	const { x, y } = toDocumentPoint(
		{ x: event.clientX, y: event.clientY },
		transform,
	);
	const sample: {
		-readonly [Key in keyof InkSample]: InkSample[Key];
	} = {
		x,
		y,
		time: event.timeStamp,
		pressure: Number.isFinite(event.pressure)
			? clamp(event.pressure, 0, 1)
			: 0.5,
	};
	if (event.pointerType !== 'pen') return sample;

	if (Number.isFinite(event.tiltX)) {
		sample.tiltX = clamp(event.tiltX, -MAX_TILT, MAX_TILT);
	}
	if (Number.isFinite(event.tiltY)) {
		sample.tiltY = clamp(event.tiltY, -MAX_TILT, MAX_TILT);
	}
	const { altitudeAngle, azimuthAngle } = event;
	if (altitudeAngle !== undefined && Number.isFinite(altitudeAngle)) {
		sample.altitude = clamp(altitudeAngle, 0, MAX_ALTITUDE);
	}
	if (azimuthAngle !== undefined && Number.isFinite(azimuthAngle)) {
		sample.azimuth = clamp(azimuthAngle, 0, MAX_AZIMUTH);
	}
	return sample;
}
