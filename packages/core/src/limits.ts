/**
 * Upper bounds enforced when a document is validated or loaded. They keep
 * untrusted or corrupt data from exhausting memory, and keep a document within
 * the roughly 5 MB that `localStorage` offers per origin. A stored sample
 * takes about 25 to 50 characters, so the sample and the text limits are of the same order.
 */
export const LIMITS = {
	maxElements: 5_000,
	maxSamplesPerElement: 10_000,
	maxTotalSamples: 50_000,
	/** Length of the serialized JSON text, in characters. */
	maxJsonLength: 4_000_000,
	maxIdLength: 64,
	/** A stroke wider than the canvas cannot be meaningful. */
	maxStrokeWidth: 1024,
} as const;
