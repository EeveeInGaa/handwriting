import type { Clock, IdGenerator } from './environment';
import type { InkDocument, InkSample, Stroke, StrokeStyle } from './model';
import { SCHEMA_VERSION } from './model';

export function createDocument(clock: Clock): InkDocument {
	const now = clock.now();
	return {
		version: SCHEMA_VERSION,
		createdAt: now,
		updatedAt: now,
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
