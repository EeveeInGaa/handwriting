import type { HexColor, StrokeStyle } from '@handwriting/core';

/**
 * The values the pen panel offers. Only values live here; their names for the
 * UI are in `strings.ts`, keyed by the same ids and values.
 */

/** Preset colors in panel order. Each has a token `--color-pen-<id>` in `theme.css`. */
export const PEN_COLOR_IDS = [
	'graphite',
	'red',
	'orange',
	'yellow',
	'green',
	'cyan',
	'blue',
	'violet',
] as const;

export type PenColorId = (typeof PEN_COLOR_IDS)[number];

export type PaletteEntry = {
	readonly id: PenColorId;
	readonly color: HexColor;
};

/** The resolved preset colors, in `PEN_COLOR_IDS` order. The first one is the default. */
export type Palette = readonly PaletteEntry[];

/**
 * Stroke widths in document units. On the 1024-unit canvas they range from a
 * fine pen (2) to a broad marker (24); 4 suits handwriting at the default zoom.
 */
export const WIDTH_PRESETS = [2, 4, 8, 14, 24] as const;
export type WidthPreset = (typeof WIDTH_PRESETS)[number];

/** Alpha of the whole stroke. */
export const OPACITY_PRESETS = [1, 0.75, 0.5, 0.25] as const;
export type OpacityPreset = (typeof OPACITY_PRESETS)[number];

/**
 * Smoothing amounts. They sit exactly on the tuned stops of the smoothing
 * filter, so every preset gets parameters that were tuned by hand.
 */
export const SMOOTHING_PRESETS = {
	off: 0,
	light: 0.2,
	medium: 0.4,
	strong: 0.7,
} as const;
export type SmoothingPreset = keyof typeof SMOOTHING_PRESETS;
export const SMOOTHING_PRESET_IDS = Object.keys(
	SMOOTHING_PRESETS,
) as readonly SmoothingPreset[];

export const DEFAULT_WIDTH: WidthPreset = 4;
export const DEFAULT_OPACITY: OpacityPreset = 1;
export const DEFAULT_SMOOTHING: SmoothingPreset = 'light';

/** The CSS variable that holds a preset color. */
export function penColorToken(id: PenColorId): string {
	return `--color-pen-${id}`;
}

const HEX_COLOR = /^#[0-9a-f]{6}$/;

/** Accepts a CSS color only in the `#rrggbb` form that strokes store. */
export function toHexColor(value: string): HexColor | undefined {
	const color = value.trim().toLowerCase();
	return HEX_COLOR.test(color) ? (color as HexColor) : undefined;
}

/**
 * Resolves the preset colors from their tokens. A token that is missing or not
 * a `#rrggbb` color is a mistake in `theme.css`, so it throws.
 */
export function readPalette(readToken: (name: string) => string): Palette {
	return PEN_COLOR_IDS.map((id) => {
		const color = toHexColor(readToken(penColorToken(id)));
		if (color === undefined) {
			throw new Error(
				`The ${penColorToken(id)} token must be a #rrggbb color.`,
			);
		}
		return { id, color };
	});
}

/** The style for new strokes before anything was chosen. */
export function defaultPenStyle(palette: Palette): StrokeStyle {
	const first = palette[0];
	if (first === undefined) throw new Error('The palette has no colors.');
	return {
		color: first.color,
		width: DEFAULT_WIDTH,
		opacity: DEFAULT_OPACITY,
		smoothing: SMOOTHING_PRESETS[DEFAULT_SMOOTHING],
	};
}
