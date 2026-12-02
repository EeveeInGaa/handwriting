export { createDocument, createStroke } from './create';
export type { Clock, IdGenerator } from './environment';
export { LIMITS } from './limits';
export type {
	DocumentElement,
	HexColor,
	InkDocument,
	InkSample,
	Stroke,
	StrokeStyle,
} from './model';
export { CANVAS_SIZE, SCHEMA_VERSION } from './model';
export type { SerializeResult } from './serialization';
export { parseDocument, serializeDocument } from './serialization';
export type {
	DocumentError,
	DocumentErrorCode,
	DocumentResult,
} from './validate';
export { validateDocument } from './validate';
