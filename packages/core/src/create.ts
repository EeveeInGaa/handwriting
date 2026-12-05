import type { Clock, IdGenerator } from './environment';
import type {
	InkDocument,
	InkSample,
	Paper,
	Stroke,
	StrokeStyle,
} from './model';
import { SCHEMA_VERSION } from './model';

/** A new page is blank, in the app's default paper color. */
export const DEFAULT_PAPER: Paper = { pattern: 'blank' };

export function createDocument(clock: Clock): InkDocument {
	const now = clock.now();
	return {
		version: SCHEMA_VERSION,
		createdAt: now,
		updatedAt: now,
		paper: DEFAULT_PAPER,
		elements: [],
	};
}

/**
 * Builds a stroke from normalized samples. The caller guarantees at least one
 * sample; anything that arrives from outside goes through `validateDocument`.
 */
export function createStroke(
	samples: readonly InkSample[],
	style: StrokeStyle,
	nextId: IdGenerator,
): Stroke {
	return { type: 'stroke', id: nextId(), samples, style };
}
