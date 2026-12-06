import type { InkDocument } from './model';

export type DocumentStats = {
	readonly strokes: number;
	/** Raw samples over all strokes. */
	readonly samples: number;
};

/**
 * Counts what a document holds. One pass over the strokes, never over their
 * samples, so the cost follows the number of strokes only.
 */
export function documentStats(document: InkDocument): DocumentStats {
	let samples = 0;
	for (const element of document.elements) samples += element.samples.length;
	return { strokes: document.elements.length, samples };
}
