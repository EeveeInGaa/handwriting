import { describe, expect, it } from 'vitest';
import { documentWith, stroke } from './fixtures';
import { LIMITS } from './limits';
import { CANVAS_SIZE } from './model';
import { validateDocument } from './validate';

function rejected(input: unknown) {
	const result = validateDocument(input);
	if (result.ok) throw new Error('Expected the document to be rejected.');
	return result.error;
}

/** A valid plain-object document that tests can corrupt in one place. */
function raw() {
	return JSON.parse(JSON.stringify(documentWith(stroke('a'), stroke('b'))));
}

describe('validateDocument: valid input', () => {
	it('accepts an empty document', () => {
		expect(validateDocument(documentWith()).ok).toBe(true);
	});

	it('accepts a stroke with a single sample, which is a dot', () => {
		expect(validateDocument(documentWith(stroke('dot', 1))).ok).toBe(true);
	});

	it('keeps optional pen data when present', () => {
		const input = raw();
		input.elements[0].samples[0] = {
			x: 1,
			y: 2,
			time: 0,
			pressure: 0.7,
			tiltX: 10,
			tiltY: -20,
			azimuth: 3,
			altitude: 1,
		};

		const result = validateDocument(input);

		expect(result.ok && result.document.elements[0]?.samples[0]).toEqual(
			input.elements[0].samples[0],
		);
	});

	it('does not add optional fields that were absent', () => {
		const result = validateDocument(raw());

		const sample = result.ok
			? result.document.elements[0]?.samples[0]
			: undefined;
		expect(sample).toBeDefined();
		expect(Object.keys(sample ?? {}).sort()).toEqual([
			'pressure',
			'time',
			'x',
			'y',
		]);
	});

	it('drops unknown fields, including derived data such as bounds', () => {
		const input = raw();
		input.extra = true;
		input.elements[0].bounds = { minX: 0, minY: 0, maxX: 1, maxY: 1 };
		input.elements[0].samples[0].pointer = 'pen';

		const result = validateDocument(input);

		expect(result.ok && JSON.stringify(result.document)).toBe(
			JSON.stringify(documentWith(stroke('a'), stroke('b'))),
		);
	});

	it('returns a new object that shares nothing with the input', () => {
		const input = raw();

		const result = validateDocument(input);

		expect(result.ok && result.document).not.toBe(input);
		expect(result.ok && result.document.elements[0]).not.toBe(
			input.elements[0],
		);
	});
});

describe('validateDocument: structure', () => {
	it.each([null, 42, 'text', [], undefined])(
		'rejects %j as a document',
		(input) => {
			expect(rejected(input).code).toBe('invalid-structure');
		},
	);

	it('rejects another schema version and says so', () => {
		const input = raw();
		input.version = 2;

		expect(rejected(input)).toMatchObject({
			code: 'unsupported-version',
			path: 'version',
		});
	});

	it('rejects a missing version', () => {
		const input = raw();
		delete input.version;

		expect(rejected(input).code).toBe('unsupported-version');
	});

	it('rejects elements that are not an array', () => {
		const input = raw();
		input.elements = {};

		expect(rejected(input)).toMatchObject({
			code: 'invalid-structure',
			path: 'elements',
		});
	});

	it('rejects an updated time earlier than the created time', () => {
		const input = raw();
		input.updatedAt = input.createdAt - 1;

		expect(rejected(input)).toMatchObject({
			code: 'invalid-structure',
			path: 'updatedAt',
		});
	});

	it('rejects an unknown element type', () => {
		const input = raw();
		input.elements[1].type = 'circle';

		expect(rejected(input)).toMatchObject({
			code: 'invalid-structure',
			path: 'elements[1].type',
		});
	});

	it('rejects a stroke without samples', () => {
		const input = raw();
		input.elements[0].samples = [];

		expect(rejected(input)).toMatchObject({
			code: 'invalid-structure',
			path: 'elements[0].samples',
		});
	});

	it.each(['', 'x'.repeat(LIMITS.maxIdLength + 1), 7, undefined])(
		'rejects the id %j',
		(id) => {
			const input = raw();
			input.elements[0].id = id;

			expect(rejected(input)).toMatchObject({
				code: 'invalid-structure',
				path: 'elements[0].id',
			});
		},
	);

	it('rejects duplicate ids', () => {
		const input = raw();
		input.elements[1].id = input.elements[0].id;

		expect(rejected(input)).toMatchObject({
			code: 'invalid-structure',
			path: 'elements[1].id',
		});
	});
});

describe('validateDocument: sample values', () => {
	function withSample(change: Record<string, unknown>) {
		const input = raw();
		Object.assign(input.elements[0].samples[1], change);
		return input;
	}

	it.each([
		['x', Number.NaN],
		['y', Number.POSITIVE_INFINITY],
		['x', '5'],
		['pressure', 1.01],
		['pressure', -0.01],
		['time', -1],
		['tiltX', 91],
		['tiltY', -91],
		['azimuth', 7],
		['altitude', 2],
		['altitude', Number.NaN],
	])('rejects %s = %j', (key, value) => {
		expect(rejected(withSample({ [key]: value })).path).toBe(
			`elements[0].samples[1].${key}`,
		);
	});

	// A far-off position would cost almost unlimited work to turn into a line.
	it.each([
		['x', CANVAS_SIZE + 1.5],
		['x', 1e9],
		['y', -1.5],
	])('rejects a position off the canvas: %s = %j', (key, value) => {
		expect(rejected(withSample({ [key]: value })).path).toBe(
			`elements[0].samples[1].${key}`,
		);
	});

	it('accepts a position that misses the edge by a rounding error', () => {
		const input = withSample({ x: CANVAS_SIZE + 1e-9, y: -1e-9 });

		expect(validateDocument(input).ok).toBe(true);
	});

	it('rejects time that runs backwards within a stroke', () => {
		const input = raw();
		input.elements[0].samples[2].time = input.elements[0].samples[1].time - 1;

		expect(rejected(input)).toMatchObject({
			code: 'invalid-structure',
			path: 'elements[0].samples[2].time',
		});
	});

	it('accepts equal times and the range limits', () => {
		const input = withSample({
			time: 0,
			pressure: 1,
			tiltX: -90,
			tiltY: 90,
			azimuth: 0,
			altitude: 0,
		});

		expect(validateDocument(input).ok).toBe(true);
	});
});

describe('validateDocument: paper', () => {
	function withPaper(paper: unknown) {
		const input = raw();
		input.paper = paper;
		return input;
	}

	it.each(['blank', 'lines', 'squares', 'dots'])(
		'accepts the %s pattern',
		(pattern) => {
			const result = validateDocument(withPaper({ pattern }));

			expect(result.ok && result.document.paper).toEqual({ pattern });
		},
	);

	it('keeps a paper color and leaves it out when absent', () => {
		const colored = validateDocument(
			withPaper({ pattern: 'dots', color: '#f7f0dc' }),
		);
		const plain = validateDocument(withPaper({ pattern: 'dots' }));

		expect(colored.ok && colored.document.paper).toEqual({
			pattern: 'dots',
			color: '#f7f0dc',
		});
		expect(plain.ok && Object.keys(plain.document.paper)).toEqual(['pattern']);
	});

	it('rejects a document without paper', () => {
		const input = raw();
		delete input.paper;

		expect(rejected(input)).toMatchObject({
			code: 'invalid-structure',
			path: 'paper',
		});
	});

	it.each([
		['pattern', { pattern: 'hexagons' }],
		['pattern', { pattern: 1 }],
		['color', { pattern: 'lines', color: '#FFFFFF' }],
		['color', { pattern: 'lines', color: 'white' }],
		['color', { pattern: 'lines', color: null }],
	])('rejects an invalid paper %s: %j', (field, paper) => {
		expect(rejected(withPaper(paper))).toMatchObject({
			code: 'invalid-structure',
			path: `paper.${field}`,
		});
	});
});

describe('validateDocument: style', () => {
	function withStyle(change: Record<string, unknown>) {
		const input = raw();
		Object.assign(input.elements[0].style, change);
		return input;
	}

	it.each([
		['color', '#FFFFFF'],
		['color', '#fff'],
		['color', 'red'],
		['color', 0],
		['width', 0],
		['width', -2],
		['width', LIMITS.maxStrokeWidth + 1],
		['opacity', 0],
		['opacity', 1.1],
		['smoothing', -0.1],
		['smoothing', 1.1],
		['smoothing', Number.NaN],
	])('rejects %s = %j', (key, value) => {
		expect(rejected(withStyle({ [key]: value })).path).toBe(
			`elements[0].style.${key}`,
		);
	});

	it('rejects a missing style', () => {
		const input = raw();
		delete input.elements[0].style;

		expect(rejected(input).path).toBe('elements[0].style');
	});

	it('accepts the boundary values of every style field', () => {
		const input = withStyle({
			width: LIMITS.maxStrokeWidth,
			opacity: 1,
			smoothing: 0,
		});

		expect(validateDocument(input).ok).toBe(true);
	});
});

describe('validateDocument: limits', () => {
	it('accepts the maximum number of elements and rejects one more', () => {
		const at = documentWith(
			...Array.from({ length: LIMITS.maxElements }, (_, i) =>
				stroke(`e${i}`, 1),
			),
		);
		const over = documentWith(
			...Array.from({ length: LIMITS.maxElements + 1 }, (_, i) =>
				stroke(`e${i}`, 1),
			),
		);

		expect(validateDocument(at).ok).toBe(true);
		expect(rejected(over)).toMatchObject({
			code: 'limit-exceeded',
			path: 'elements',
		});
	});

	it('accepts the maximum number of samples in a stroke and rejects one more', () => {
		const at = documentWith(stroke('long', LIMITS.maxSamplesPerElement));
		const over = documentWith(stroke('long', LIMITS.maxSamplesPerElement + 1));

		expect(validateDocument(at).ok).toBe(true);
		expect(rejected(over)).toMatchObject({
			code: 'limit-exceeded',
			path: 'elements[0].samples',
		});
	});

	it('limits the samples of the whole document', () => {
		const perStroke = LIMITS.maxSamplesPerElement;
		const fullStrokes = LIMITS.maxTotalSamples / perStroke;
		const at = documentWith(
			...Array.from({ length: fullStrokes }, (_, i) =>
				stroke(`s${i}`, perStroke),
			),
		);
		const over = documentWith(...at.elements, stroke('one-more', 1));

		expect(validateDocument(at).ok).toBe(true);
		expect(rejected(over)).toMatchObject({
			code: 'limit-exceeded',
			path: 'elements',
		});
	});

	it('checks a limit before it inspects the content that would exceed it', () => {
		const input = raw();
		input.elements[0].samples = new Array(LIMITS.maxSamplesPerElement + 1).fill(
			'not a sample',
		);

		expect(rejected(input).code).toBe('limit-exceeded');
	});
});
