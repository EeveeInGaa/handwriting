import { LIMITS } from './limits';
import type { InkDocument } from './model';
import type { DocumentError, DocumentResult } from './validate';
import { validateDocument } from './validate';
import { fromWire, toWire } from './wire';

export type SerializeResult =
	| { readonly ok: true; readonly json: string }
	| { readonly ok: false; readonly error: DocumentError };

function tooLarge(): { ok: false; error: DocumentError } {
	return {
		ok: false,
		error: {
			code: 'limit-exceeded',
			path: '',
			message: `The document is larger than ${LIMITS.maxJsonLength} characters.`,
		},
	};
}

/**
 * Parses and validates stored or imported JSON. The size is checked before
 * parsing so that oversized input is never expanded into memory.
 */
export function parseDocument(json: string): DocumentResult {
	if (json.length > LIMITS.maxJsonLength) return tooLarge();
	let value: unknown;
	try {
		value = JSON.parse(json);
	} catch {
		return {
			ok: false,
			error: {
				code: 'invalid-json',
				path: '',
				message: 'The input is not valid JSON.',
			},
		};
	}
	const decoded = fromWire(value);
	return decoded.ok ? validateDocument(decoded.value) : decoded;
}

/**
 * Writes compact JSON, with samples as arrays of rounded numbers (see
 * `wire.ts`). The document is validated first, so whatever this returns can be
 * loaded again by `parseDocument`. Loading gives back the rounded samples:
 * rounding happens once, here, and never changes a document in memory.
 */
export function serializeDocument(document: InkDocument): SerializeResult {
	const result = validateDocument(document);
	if (!result.ok) return result;
	const json = JSON.stringify(toWire(result.document));
	if (json.length > LIMITS.maxJsonLength) return tooLarge();
	return { ok: true, json };
}
