import { describe, expect, it } from 'vitest';
import { createDocument, createStroke } from './create';
import {
	documentWith,
	fixedClock,
	STYLE,
	samples,
	sequentialIds,
	stroke,
} from './fixtures';
import { LIMITS } from './limits';
import type { InkSample } from './model';
import { parseDocument, serializeDocument } from './serialization';

function serialized(document: Parameters<typeof serializeDocument>[0]): string {
	const result = serializeDocument(document);
	if (!result.ok) throw new Error(result.error.message);
	return result.json;
}

describe('serializeDocument', () => {
	it('writes compact JSON', () => {
		expect(serialized(createDocument(fixedClock(5)))).toBe(
			'{"version":1,"createdAt":5,"updatedAt":5,"paper":{"pattern":"blank"},"elements":[]}',
		);
	});

	it('writes only schema fields, never derived data', () => {
		const withExtras = {
			...documentWith(stroke('a')),
			bounds: { minX: 0 },
		} as unknown as Parameters<typeof serializeDocument>[0];

		const json = serialized(withExtras);

		expect(json).not.toContain('bounds');
	});

	it('refuses a document that breaks the schema', () => {
		const broken = documentWith({ ...stroke('a'), samples: [] });

		const result = serializeDocument(broken);

		expect(result.ok).toBe(false);
	});

	/** Strokes of the greatest length that all hold the same sample. */
	function strokesOf(count: number, sample: InkSample) {
		return documentWith(
			...Array.from({ length: count }, (_, i) => ({
				...stroke(`s${i}`, 1),
				samples: new Array<InkSample>(LIMITS.maxSamplesPerElement).fill(sample),
			})),
		);
	}

	const penSample: InkSample = {
		x: 1023.45,
		y: 1023.45,
		time: 100_000,
		pressure: 0.123,
		tiltX: -45.5,
		tiltY: -45.5,
		azimuth: 6.283,
		altitude: 1.234,
	};

	it('writes a page with the most pen samples a document may hold', () => {
		const strokes = LIMITS.maxTotalSamples / LIMITS.maxSamplesPerElement;

		expect(serializeDocument(strokesOf(strokes, penSample)).ok).toBe(true);
	});

	it('refuses a document whose JSON exceeds the text limit', () => {
		// A huge time is the longest number a valid sample can hold.
		const heavy = { ...penSample, time: 1e20 };
		const strokes = Math.ceil(
			LIMITS.maxJsonLength / (70 * LIMITS.maxSamplesPerElement),
		);

		const result = serializeDocument(strokesOf(strokes, heavy));

		expect(!result.ok && result.error.path).toBe('');
		expect(!result.ok && result.error.code).toBe('limit-exceeded');
	});

	it('writes each sample as an array of rounded numbers', () => {
		const document = documentWith({
			...stroke('a', 1),
			samples: [
				{
					x: 10.123456,
					y: 20.987654,
					time: 16.7,
					pressure: 0.123456,
					tiltX: 12.34,
					tiltY: -3.26,
					azimuth: 1.23456,
					altitude: 0.98765,
				},
			],
		});

		expect(serialized(document)).toContain(
			'"samples":[[10.12,20.99,17,0.123,12.3,-3.3,1.235,0.988]]',
		);
	});

	it('leaves out missing angles at the end and marks one in the middle', () => {
		const document = documentWith({
			...stroke('a', 1),
			samples: [
				{ x: 1, y: 2, time: 0, pressure: 0.5 },
				{ x: 1, y: 2, time: 1, pressure: 0.5, tiltX: 5 },
				{ x: 1, y: 2, time: 2, pressure: 0.5, azimuth: 1 },
			],
		});

		expect(serialized(document)).toContain(
			'"samples":[[1,2,0,0.5],[1,2,1,0.5,5],[1,2,2,0.5,null,null,1]]',
		);
	});

	it('keeps a rounded angle inside the range that loading accepts', () => {
		const document = documentWith({
			...stroke('a', 1),
			samples: [
				{
					x: 1,
					y: 2,
					time: 0,
					pressure: 0.9999,
					azimuth: 2 * Math.PI,
					altitude: Math.PI / 2,
				},
			],
		});

		const parsed = parseDocument(serialized(document));

		expect(parsed.ok).toBe(true);
	});

	it('moves no position by more than half a hundredth of a unit', () => {
		const document = documentWith({
			...stroke('a', 1),
			samples: Array.from({ length: 200 }, (_, i) => ({
				x: 512 + Math.sin(i) * 300 + i * 0.000123,
				y: 512 + Math.cos(i * 1.3) * 300 - i * 0.000321,
				time: i * 8.333,
				pressure: 0.5,
			})),
		});

		const parsed = parseDocument(serialized(document));

		const loaded = parsed.ok ? parsed.document.elements[0]?.samples : [];
		const original = document.elements[0]?.samples ?? [];
		for (const [index, sample] of original.entries()) {
			expect(
				Math.abs((loaded?.[index]?.x ?? Number.NaN) - sample.x),
			).toBeLessThanOrEqual(0.005 + 1e-9);
			expect(
				Math.abs((loaded?.[index]?.y ?? Number.NaN) - sample.y),
			).toBeLessThanOrEqual(0.005 + 1e-9);
		}
	});

	it('is much smaller than samples written as objects with full precision', () => {
		const document = documentWith({
			...stroke('a', 1),
			samples: Array.from({ length: 500 }, (_, i) => ({
				x: 100 + i * 0.37123456789,
				y: 300 + Math.sin(i / 9) * 40,
				time: i * 8.333333333333334,
				pressure: 0.4 + (i % 7) * 0.0123456789,
				tiltX: 12.3456789,
				tiltY: -4.321987,
				azimuth: 1.2345678,
				altitude: 0.9876543,
			})),
		});

		expect(serialized(document).length).toBeLessThan(
			JSON.stringify(document).length / 3,
		);
	});
});

describe('parseDocument', () => {
	it('restores what was serialized, including pen data, with rounded numbers', () => {
		const ids = sequentialIds('s');
		const withPen = createStroke(
			[
				{
					x: 10.123456789,
					y: 20.5,
					time: 0,
					pressure: 0.25,
					tiltX: 12,
					tiltY: -3,
				},
				{
					x: 11,
					y: 21,
					time: 16.7,
					pressure: 0.5,
					azimuth: 1.5,
					altitude: 0.8,
				},
			],
			{ ...STYLE, color: '#ff8800', opacity: 0.5 },
			ids,
		);
		const original = {
			...documentWith(withPen, createStroke(samples(4), STYLE, ids)),
		};

		const parsed = parseDocument(serialized(original));

		expect(parsed.ok && parsed.document.elements[0]?.samples).toEqual([
			{ x: 10.12, y: 20.5, time: 0, pressure: 0.25, tiltX: 12, tiltY: -3 },
			{ x: 11, y: 21, time: 17, pressure: 0.5, azimuth: 1.5, altitude: 0.8 },
		]);
		expect(parsed.ok && parsed.document.elements[1]).toEqual(
			original.elements[1],
		);
	});

	it('restores a document of already rounded numbers exactly', () => {
		const original = documentWith(stroke('a', 6), stroke('b', 2));

		const parsed = parseDocument(serialized(original));

		expect(parsed.ok && parsed.document).toEqual(original);
	});

	it('is stable: serializing a parsed document gives the same text', () => {
		const first = serialized(documentWith(stroke('a', 5), stroke('b', 2)));
		const parsed = parseDocument(first);

		expect(parsed.ok && serialized(parsed.document)).toBe(first);
	});

	it.each(['', '{', 'not json', '{"version":1,'])(
		'reports %j as invalid JSON',
		(text) => {
			const result = parseDocument(text);

			expect(!result.ok && result.error.code).toBe('invalid-json');
		},
	);

	it('rejects valid JSON that is not a document', () => {
		const result = parseDocument('[1,2,3]');

		expect(!result.ok && result.error.code).toBe('invalid-structure');
	});

	it('rejects text over the size limit without parsing it', () => {
		const result = parseDocument(' '.repeat(LIMITS.maxJsonLength + 1));

		expect(!result.ok && result.error.code).toBe('limit-exceeded');
	});

	it('reports where validation failed', () => {
		const text = serialized(documentWith(stroke('a'))).replace(
			'[0,0,0,0.5]',
			'[0,0,0,7]',
		);

		const result = parseDocument(text);

		expect(!result.ok && result.error.path).toBe(
			'elements[0].samples[0].pressure',
		);
	});

	it('rejects a sample that is not an array of four to eight numbers', () => {
		const text = serialized(documentWith(stroke('a')));

		for (const sample of ['{"x":0,"y":0,"time":0,"pressure":0.5}', '[1,2,3]']) {
			const result = parseDocument(text.replace('[0,0,0,0.5]', sample));

			expect(!result.ok && result.error).toMatchObject({
				code: 'invalid-structure',
				path: 'elements[0].samples[0]',
			});
		}
	});

	it('does not let a __proto__ key from JSON reach the result', () => {
		const text =
			'{"version":1,"createdAt":0,"updatedAt":0,"elements":[],"__proto__":{"polluted":true}}';

		const result = parseDocument(text);

		expect(result.ok && Object.hasOwn(result.document, 'polluted')).toBe(false);
		expect(({} as Record<string, unknown>).polluted).toBeUndefined();
	});
});
