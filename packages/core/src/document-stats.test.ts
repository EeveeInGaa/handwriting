import { describe, expect, it } from 'vitest';
import { documentStats } from './document-stats';
import { documentWith, stroke } from './fixtures';

describe('documentStats', () => {
	it('counts nothing on an empty document', () => {
		expect(documentStats(documentWith())).toEqual({ strokes: 0, samples: 0 });
	});

	it('counts the strokes and the raw samples of all of them', () => {
		const document = documentWith(
			stroke('a', 3),
			stroke('b', 5),
			stroke('c', 1),
		);

		expect(documentStats(document)).toEqual({ strokes: 3, samples: 9 });
	});
});
