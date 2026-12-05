import { describe, expect, it } from 'vitest';
import { createDocument, createStroke } from './create';
import { fixedClock, STYLE, samples, sequentialIds } from './fixtures';
import { SCHEMA_VERSION } from './model';
import { validateDocument } from './validate';

describe('createDocument', () => {
	it('starts empty and takes both timestamps from the injected clock', () => {
		const document = createDocument(fixedClock(1234));

		expect(document).toEqual({
			version: SCHEMA_VERSION,
			createdAt: 1234,
			updatedAt: 1234,
			paper: { pattern: 'blank' },
			elements: [],
		});
	});

	it('produces a document that passes validation', () => {
		expect(validateDocument(createDocument(fixedClock(0))).ok).toBe(true);
	});
});

describe('createStroke', () => {
	it('keeps the samples and style it is given and takes its id from the generator', () => {
		const input = samples(3);

		const stroke = createStroke(input, STYLE, sequentialIds('stroke'));

		expect(stroke).toEqual({
			type: 'stroke',
			id: 'stroke-1',
			samples: input,
			style: STYLE,
		});
	});

	it('asks the generator once per stroke, so ids differ', () => {
		const ids = sequentialIds('s');

		const first = createStroke(samples(1), STYLE, ids);
		const second = createStroke(samples(1), STYLE, ids);

		expect([first.id, second.id]).toEqual(['s-1', 's-2']);
	});
});
