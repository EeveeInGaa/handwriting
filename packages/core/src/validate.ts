import { LIMITS } from './limits';
import type {
	DocumentElement,
	HexColor,
	InkDocument,
	InkSample,
	Paper,
	StrokeStyle,
} from './model';
import {
	ANGLE_RANGES,
	CANVAS_SIZE,
	PAPER_PATTERNS,
	SCHEMA_VERSION,
} from './model';

export type DocumentErrorCode =
	| 'invalid-json'
	| 'unsupported-version'
	| 'invalid-structure'
	| 'limit-exceeded';

export type DocumentError = {
	readonly code: DocumentErrorCode;
	readonly message: string;
	/** Location of the offending value, for example `elements[3].samples[17].x`. Empty for the whole input. */
	readonly path: string;
};

export type DocumentResult =
	| { readonly ok: true; readonly document: InkDocument }
	| { readonly ok: false; readonly error: DocumentError };

const HEX_COLOR = /^#[0-9a-f]{6}$/;

/** Thrown inside this module only, and turned into a result at the public boundary. */
class Rejection extends Error {
	readonly error: DocumentError;

	constructor(code: DocumentErrorCode, path: string, message: string) {
		super(message);
		this.error = { code, message, path };
	}
}

function reject(code: DocumentErrorCode, path: string, message: string): never {
	throw new Rejection(code, path, message);
}

function invalid(path: string, message: string): never {
	return reject('invalid-structure', path, message);
}

function asRecord(value: unknown, path: string): Record<string, unknown> {
	if (typeof value !== 'object' || value === null || Array.isArray(value)) {
		return invalid(path, 'Expected an object.');
	}
	return value as Record<string, unknown>;
}

function asArray(value: unknown, path: string): readonly unknown[] {
	if (!Array.isArray(value)) return invalid(path, 'Expected an array.');
	return value;
}

function asNumber(
	value: unknown,
	path: string,
	min: number,
	max: number,
): number {
	if (typeof value !== 'number' || !Number.isFinite(value)) {
		return invalid(path, 'Expected a finite number.');
	}
	if (value < min || value > max) {
		return invalid(path, `Expected a number between ${min} and ${max}.`);
	}
	return value;
}

function readOptionalAngle(
	source: Record<string, unknown>,
	key: 'tiltX' | 'tiltY' | 'azimuth' | 'altitude',
	path: string,
	min: number,
	max: number,
): number | undefined {
	const value = source[key];
	if (value === undefined) return undefined;
	return asNumber(value, `${path}.${key}`, min, max);
}

/**
 * Positions may miss the canvas by floating point errors of clipping and
 * transforming, never by more. A far-off position would cost almost unlimited
 * work to turn into a centerline.
 */
const POSITION_RANGE = { min: -1, max: CANVAS_SIZE + 1 } as const;

function asPosition(value: unknown, path: string): number {
	return asNumber(value, path, POSITION_RANGE.min, POSITION_RANGE.max);
}

function readSample(
	value: unknown,
	path: string,
	previousTime: number,
): InkSample {
	const source = asRecord(value, path);
	const time = asNumber(
		source.time,
		`${path}.time`,
		previousTime,
		Number.POSITIVE_INFINITY,
	);
	const sample: {
		-readonly [K in keyof InkSample]: InkSample[K];
	} = {
		x: asPosition(source.x, `${path}.x`),
		y: asPosition(source.y, `${path}.y`),
		time,
		pressure: asNumber(source.pressure, `${path}.pressure`, 0, 1),
	};
	const tiltX = readOptionalAngle(
		source,
		'tiltX',
		path,
		ANGLE_RANGES.tilt.min,
		ANGLE_RANGES.tilt.max,
	);
	const tiltY = readOptionalAngle(
		source,
		'tiltY',
		path,
		ANGLE_RANGES.tilt.min,
		ANGLE_RANGES.tilt.max,
	);
	const azimuth = readOptionalAngle(
		source,
		'azimuth',
		path,
		ANGLE_RANGES.azimuth.min,
		ANGLE_RANGES.azimuth.max,
	);
	const altitude = readOptionalAngle(
		source,
		'altitude',
		path,
		ANGLE_RANGES.altitude.min,
		ANGLE_RANGES.altitude.max,
	);
	if (tiltX !== undefined) sample.tiltX = tiltX;
	if (tiltY !== undefined) sample.tiltY = tiltY;
	if (azimuth !== undefined) sample.azimuth = azimuth;
	if (altitude !== undefined) sample.altitude = altitude;
	return sample;
}

function readStyle(value: unknown, path: string): StrokeStyle {
	const source = asRecord(value, path);
	const color = source.color;
	if (typeof color !== 'string' || !HEX_COLOR.test(color)) {
		return invalid(`${path}.color`, 'Expected a lowercase #rrggbb color.');
	}
	const width = asNumber(
		source.width,
		`${path}.width`,
		0,
		LIMITS.maxStrokeWidth,
	);
	if (width === 0)
		return invalid(`${path}.width`, 'Expected a width greater than 0.');
	const opacity = asNumber(source.opacity, `${path}.opacity`, 0, 1);
	if (opacity === 0)
		return invalid(`${path}.opacity`, 'Expected an opacity greater than 0.');
	return {
		color: color as HexColor,
		width,
		opacity,
		smoothing: asNumber(source.smoothing, `${path}.smoothing`, 0, 1),
	};
}

function readPaper(value: unknown, path: string): Paper {
	const source = asRecord(value, path);
	const pattern = PAPER_PATTERNS.find((entry) => entry === source.pattern);
	if (pattern === undefined) {
		return invalid(
			`${path}.pattern`,
			`Expected one of ${PAPER_PATTERNS.join(', ')}.`,
		);
	}
	const color = source.color;
	if (color === undefined) return { pattern };
	if (typeof color !== 'string' || !HEX_COLOR.test(color)) {
		return invalid(`${path}.color`, 'Expected a lowercase #rrggbb color.');
	}
	return { pattern, color: color as HexColor };
}

type ReadState = { totalSamples: number; readonly ids: Set<string> };

function readElement(
	value: unknown,
	path: string,
	state: ReadState,
): DocumentElement {
	const source = asRecord(value, path);
	if (source.type !== 'stroke')
		return invalid(`${path}.type`, 'Expected the element type "stroke".');

	const id = source.id;
	if (
		typeof id !== 'string' ||
		id.length === 0 ||
		id.length > LIMITS.maxIdLength
	) {
		return invalid(
			`${path}.id`,
			`Expected a non-empty id of at most ${LIMITS.maxIdLength} characters.`,
		);
	}
	if (state.ids.has(id))
		return invalid(`${path}.id`, 'Element ids must be unique.');
	state.ids.add(id);

	const rawSamples = asArray(source.samples, `${path}.samples`);
	if (rawSamples.length === 0)
		return invalid(`${path}.samples`, 'A stroke needs at least one sample.');
	if (rawSamples.length > LIMITS.maxSamplesPerElement) {
		return reject(
			'limit-exceeded',
			`${path}.samples`,
			`A stroke holds at most ${LIMITS.maxSamplesPerElement} samples.`,
		);
	}
	state.totalSamples += rawSamples.length;
	if (state.totalSamples > LIMITS.maxTotalSamples) {
		return reject(
			'limit-exceeded',
			'elements',
			`A document holds at most ${LIMITS.maxTotalSamples} samples.`,
		);
	}

	let previousTime = 0;
	const samples = rawSamples.map((raw, index) => {
		const sample = readSample(raw, `${path}.samples[${index}]`, previousTime);
		previousTime = sample.time;
		return sample;
	});

	return {
		type: 'stroke',
		id,
		samples,
		style: readStyle(source.style, `${path}.style`),
	};
}

function readDocument(input: unknown): InkDocument {
	const source = asRecord(input, '');
	if (source.version !== SCHEMA_VERSION) {
		return reject(
			'unsupported-version',
			'version',
			`Expected schema version ${SCHEMA_VERSION}.`,
		);
	}
	const createdAt = asNumber(
		source.createdAt,
		'createdAt',
		0,
		Number.POSITIVE_INFINITY,
	);
	const updatedAt = asNumber(
		source.updatedAt,
		'updatedAt',
		createdAt,
		Number.POSITIVE_INFINITY,
	);

	const paper = readPaper(source.paper, 'paper');

	const rawElements = asArray(source.elements, 'elements');
	if (rawElements.length > LIMITS.maxElements) {
		return reject(
			'limit-exceeded',
			'elements',
			`A document holds at most ${LIMITS.maxElements} elements.`,
		);
	}
	const state: ReadState = { totalSamples: 0, ids: new Set() };
	const elements = rawElements.map((raw, index) =>
		readElement(raw, `elements[${index}]`, state),
	);

	return { version: SCHEMA_VERSION, createdAt, updatedAt, paper, elements };
}

/**
 * Checks untrusted data against schema v1 and its limits. On success the
 * result is a freshly built document: unknown fields are dropped and nothing
 * of the input is shared.
 */
export function validateDocument(input: unknown): DocumentResult {
	try {
		return { ok: true, document: readDocument(input) };
	} catch (error) {
		if (error instanceof Rejection) return { ok: false, error: error.error };
		throw error;
	}
}
