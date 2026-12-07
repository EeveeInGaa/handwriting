/**
 * Upper bounds of a page, enforced when a document is validated or loaded, and
 * by pasting and duplicating. They keep untrusted or corrupt data from
 * exhausting memory, and leave room for a densely written page: 250,000
 * samples are more than a quarter of an hour of the pen on the paper at
 * 240 Hz. A stored sample takes about 25 to 60 characters, so a full page fits
 * in the text limit. That is more than `localStorage` offers per origin.
 */
export const LIMITS = {
	maxElements: 10_000,
	maxSamplesPerElement: 10_000,
	maxTotalSamples: 250_000,
	/** Length of the serialized JSON text, in characters. */
	maxJsonLength: 16_000_000,
	maxIdLength: 64,
	/** A stroke wider than the canvas cannot be meaningful. */
	maxStrokeWidth: 1024,
} as const;
