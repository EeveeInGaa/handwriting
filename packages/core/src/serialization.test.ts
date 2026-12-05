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

	it('refuses a document whose JSON exceeds the text limit', () => {
		// Full-precision numbers and all pen fields make samples as large as they get.
		const heavySample = (time: number) => ({
			x: Math.PI,
			y: Math.E,
			time,
			pressure: Math.SQRT1_2,
			tiltX: Math.PI * 10,
			tiltY: -Math.E * 10,
			azimuth: Math.PI,
			altitude: Math.PI / 3,
		});
		const heavy = documentWith(
			...Array.from({ length: 4 }, (_, i) => ({
				...stroke(`s${i}`, 1),
				samples: Array.from({ length: LIMITS.maxSamplesPerElement }, (_, t) =>
					heavySample(t),
				),
			})),
		);

		const result = serializeDocument(heavy);

		expect(!result.ok && result.error.code).toBe('limit-exceeded');
	});
});

describe('parseDocument', () => {
	it('restores exactly what was serialized, including pen data', () => {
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
			'"pressure":0.5',
			'"pressure":7',
		);

		const result = parseDocument(text);

		expect(!result.ok && result.error.path).toBe(
			'elements[0].samples[0].pressure',
		);
	});

	it('does not let a __proto__ key from JSON reach the result', () => {
		const text =
			'{"version":1,"createdAt":0,"updatedAt":0,"elements":[],"__proto__":{"polluted":true}}';

		const result = parseDocument(text);

		expect(result.ok && Object.hasOwn(result.document, 'polluted')).toBe(false);
		expect(({} as Record<string, unknown>).polluted).toBeUndefined();
	});
});
