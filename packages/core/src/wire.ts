import type { InkDocument, InkSample } from './model';
import { ANGLE_RANGES } from './model';
import type { DocumentError } from './validate';

/**
 * The stored form of a document. Strokes keep their shape, but each sample is
 * an array and its numbers are rounded, which makes the text about a fifth of
 * what objects with full-precision numbers take:
 *
 * `[x, y, time, pressure, tiltX, tiltY, azimuth, altitude]`
 *
 * The four angles are optional. A missing one in the middle is `null`, and
 * missing ones at the end are left out.
 */
export type WireSample = readonly (number | null)[];

/**
 * Decimals kept per value. A position keeps 0.01 document units, a hundredth
 * of a pixel at the default zoom, far below what a pen, a screen or the eye
 * can tell apart. Browsers report whole degrees of tilt and times in
 * fractions of a millisecond nobody uses.
 */
const DECIMALS = {
	position: 2,
	time: 0,
	pressure: 3,
	tilt: 1,
	azimuth: 3,
	altitude: 3,
} as const;

const MAX_WIRE_SAMPLE_LENGTH = 8;
const MIN_WIRE_SAMPLE_LENGTH = 4;

function round(value: number, decimals: number): number {
	const scale = 10 ** decimals;
	const scaled = value * scale;
	// A value too large to scale is already whole; keep it as it is.
	return Number.isFinite(scaled) ? Math.round(scaled) / scale : value;
}

function roundWithin(
	value: number,
	decimals: number,
	range: { readonly min: number; readonly max: number },
): number {
	// Rounding up must not leave the range the validation accepts.
	return Math.min(range.max, Math.max(range.min, round(value, decimals)));
}

/** Rounds a sample and writes it as an array. */
export function encodeSample(sample: InkSample): WireSample {
	const out: (number | null)[] = [
		round(sample.x, DECIMALS.position),
		round(sample.y, DECIMALS.position),
		round(sample.time, DECIMALS.time),
		roundWithin(sample.pressure, DECIMALS.pressure, { min: 0, max: 1 }),
	];
	const angles = [
		sample.tiltX === undefined
			? undefined
			: roundWithin(sample.tiltX, DECIMALS.tilt, ANGLE_RANGES.tilt),
		sample.tiltY === undefined
			? undefined
			: roundWithin(sample.tiltY, DECIMALS.tilt, ANGLE_RANGES.tilt),
		sample.azimuth === undefined
			? undefined
			: roundWithin(sample.azimuth, DECIMALS.azimuth, ANGLE_RANGES.azimuth),
		sample.altitude === undefined
			? undefined
			: roundWithin(sample.altitude, DECIMALS.altitude, ANGLE_RANGES.altitude),
	];
	const last = angles.findLastIndex((angle) => angle !== undefined);
	for (let index = 0; index <= last; index += 1) {
		out.push(angles[index] ?? null);
	}
	return out;
}

/** The document as it is written: the same fields, with samples as arrays. */
export function toWire(document: InkDocument): unknown {
	return {
		...document,
		elements: document.elements.map((element) => ({
			...element,
			samples: element.samples.map(encodeSample),
		})),
	};
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function structureError(path: string, message: string): DocumentError {
	return { code: 'invalid-structure', path, message };
}

/**
 * Reads a sample array back into the shape the validation checks. The
 * numbers themselves are checked there, with the path of the offending value.
 */
function decodeSample(
	raw: unknown,
	path: string,
): Record<string, unknown> | DocumentError {
	if (
		!Array.isArray(raw) ||
		raw.length < MIN_WIRE_SAMPLE_LENGTH ||
		raw.length > MAX_WIRE_SAMPLE_LENGTH
	) {
		return structureError(
			path,
			`Expected an array of ${MIN_WIRE_SAMPLE_LENGTH} to ${MAX_WIRE_SAMPLE_LENGTH} numbers.`,
		);
	}
	const sample: Record<string, unknown> = {
		x: raw[0],
		y: raw[1],
		time: raw[2],
		pressure: raw[3],
	};
	const names = ['tiltX', 'tiltY', 'azimuth', 'altitude'] as const;
	names.forEach((name, index) => {
		const value = raw[MIN_WIRE_SAMPLE_LENGTH + index];
		if (value !== undefined && value !== null) sample[name] = value;
	});
	return sample;
}

function isError(
	value: Record<string, unknown> | DocumentError,
): value is DocumentError {
	return 'code' in value && 'path' in value && 'message' in value;
}

export type WireResult =
	| { readonly ok: true; readonly value: unknown }
	| { readonly ok: false; readonly error: DocumentError };

/**
 * Turns parsed JSON into the shape the validation expects: sample arrays
 * become sample objects. Anything else is passed on as it is, so the
 * validation reports it with its usual message.
 */
export function fromWire(input: unknown): WireResult {
	if (!isRecord(input) || !Array.isArray(input.elements)) {
		return { ok: true, value: input };
	}
	const elements: unknown[] = [];
	for (const [elementIndex, element] of input.elements.entries()) {
		if (!isRecord(element) || !Array.isArray(element.samples)) {
			elements.push(element);
			continue;
		}
		const samples: unknown[] = [];
		for (const [sampleIndex, raw] of element.samples.entries()) {
			const decoded = decodeSample(
				raw,
				`elements[${elementIndex}].samples[${sampleIndex}]`,
			);
			if (isError(decoded)) return { ok: false, error: decoded };
			samples.push(decoded);
		}
		elements.push({ ...element, samples });
	}
	return { ok: true, value: { ...input, elements } };
}
