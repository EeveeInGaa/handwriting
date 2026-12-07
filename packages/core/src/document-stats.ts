import { LIMITS } from './limits';
import type { InkDocument, Stroke } from './model';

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

/** Whether the document stays within the limits of a page with these strokes added. */
export function hasRoomFor(
	document: InkDocument,
	added: readonly Stroke[],
): boolean {
	const { strokes, samples } = documentStats(document);
	const total = added.reduce(
		(sum, stroke) => sum + stroke.samples.length,
		samples,
	);
	return (
		strokes + added.length <= LIMITS.maxElements &&
		total <= LIMITS.maxTotalSamples
	);
}
