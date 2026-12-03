import type { HexColor, StrokeStyle } from '@handwriting/core';

/** Stroke width in document units until width presets exist. */
const DEFAULT_WIDTH = 4;
/** The "light" smoothing preset, the default for new strokes. */
const LIGHT_SMOOTHING = 0.2;

const HEX_COLOR = /^#[0-9a-f]{6}$/;

/** Accepts a CSS color only in the `#rrggbb` form that strokes store. */
export function toHexColor(value: string): HexColor | undefined {
	const color = value.trim().toLowerCase();
	return HEX_COLOR.test(color) ? (color as HexColor) : undefined;
}

export function defaultPenStyle(color: HexColor): StrokeStyle {
	return {
		color,
		width: DEFAULT_WIDTH,
		opacity: 1,
		smoothing: LIGHT_SMOOTHING,
	};
}
