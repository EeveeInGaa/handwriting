/** Version written into every document. Loading rejects any other value. */
export const SCHEMA_VERSION = 1;

/**
 * Side length of the square canvas in document units. It is a constant, not a
 * document field: a different size would be a different schema version.
 */
export const CANVAS_SIZE = 1024;

export type HexColor = `#${string}`;

/**
 * One normalized input sample. Angles follow the Pointer Events API:
 * tilt in degrees, azimuth and altitude in radians.
 */
export type InkSample = {
	readonly x: number;
	readonly y: number;
	/** Milliseconds since the first sample of the same stroke. */
	readonly time: number;
	/** Normalized pressure, 0 to 1. */
	readonly pressure: number;
	readonly tiltX?: number;
	readonly tiltY?: number;
	readonly azimuth?: number;
	readonly altitude?: number;
};

/** Allowed ranges of the pen angles, shared by validation and storage. */
export const ANGLE_RANGES = {
	/** Degrees. */
	tilt: { min: -90, max: 90 },
	/** Radians. */
	azimuth: { min: 0, max: 2 * Math.PI },
	/** Radians. */
	altitude: { min: 0, max: Math.PI / 2 },
} as const;

export type StrokeStyle = {
	/** Lowercase `#rrggbb`. Transparency lives in `opacity`. */
	readonly color: HexColor;
	/** Stroke width in document units. */
	readonly width: number;
	/** Alpha of the whole stroke, greater than 0 and at most 1. */
	readonly opacity: number;
	/** Smoothing amount, 0 (off) to 1 (strongest). */
	readonly smoothing: number;
};

/** Raw samples are the source of truth. Smoothed paths and bounds are derived, never stored. */
export type Stroke = {
	readonly type: 'stroke';
	readonly id: string;
	readonly samples: readonly InkSample[];
	readonly style: StrokeStyle;
};

export type DocumentElement = Stroke;

/** What the paper shows under the ink. `blank` shows only its color. */
export const PAPER_PATTERNS = ['blank', 'lines', 'squares', 'dots'] as const;
export type PaperPattern = (typeof PAPER_PATTERNS)[number];

/**
 * Distance between neighbouring lines, grid lines or dots in document units:
 * 32 rows on the canvas, a comfortable line height for handwriting at the
 * default zoom. One value for every pattern, so a grid to snap to later is
 * the grid the paper shows.
 */
export const PAPER_SPACING = 32;

/** The paper is part of the page: handwriting on lines needs its lines. */
export type Paper = {
	readonly pattern: PaperPattern;
	/**
	 * Lowercase `#rrggbb`. Without it, the app shows its own default paper
	 * color, which the core does not know.
	 */
	readonly color?: HexColor;
};

export type InkDocument = {
	readonly version: typeof SCHEMA_VERSION;
	/** Milliseconds since the Unix epoch. */
	readonly createdAt: number;
	/** Milliseconds since the Unix epoch. Never earlier than `createdAt`. */
	readonly updatedAt: number;
	readonly paper: Paper;
	readonly elements: readonly DocumentElement[];
};
