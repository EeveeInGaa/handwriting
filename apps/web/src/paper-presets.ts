import type { HexColor, Paper } from '@handwriting/core';
import { toHexColor } from './pen-presets';

/**
 * The paper colors the paper panel offers. Only values live here; their names
 * for the UI are in `strings.ts`, keyed by the same ids.
 */

/** Preset paper colors in panel order. Each has a token `--color-paper-<id>` in `theme.css`. */
export const PAPER_COLOR_IDS = [
	'ivory',
	'white',
	'cream',
	'gray',
	'blue',
] as const;

export type PaperColorId = (typeof PAPER_COLOR_IDS)[number];

export type PaperColorEntry = {
	readonly id: PaperColorId;
	readonly color: HexColor;
};

/**
 * The resolved paper colors, in `PAPER_COLOR_IDS` order. The first one is the
 * default: a page without a stored color shows it.
 */
export type PaperPalette = readonly PaperColorEntry[];

/** The CSS variable that holds a preset paper color. */
export function paperColorToken(id: PaperColorId): string {
	return `--color-paper-${id}`;
}

/**
 * Resolves the paper colors from their tokens. A token that is missing or not
 * a `#rrggbb` color is a mistake in `theme.css`, so it throws.
 */
export function readPaperPalette(
	readToken: (name: string) => string,
): PaperPalette {
	return PAPER_COLOR_IDS.map((id) => {
		const color = toHexColor(readToken(paperColorToken(id)));
		if (color === undefined) {
			throw new Error(
				`The ${paperColorToken(id)} token must be a #rrggbb color.`,
			);
		}
		return { id, color };
	});
}

/** The color a page shows: its own, or the default paper color. */
export function paperColor(paper: Paper, palette: PaperPalette): HexColor {
	const fallback = palette[0];
	if (fallback === undefined) throw new Error('The paper palette is empty.');
	return paper.color ?? fallback.color;
}
