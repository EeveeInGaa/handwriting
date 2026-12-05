import { describe, expect, it } from 'vitest';
import {
	PAPER_COLOR_IDS,
	paperColor,
	paperColorToken,
	readPaperPalette,
} from './paper-presets';

describe('readPaperPalette', () => {
	it('resolves every paper color from its token, in panel order', () => {
		const palette = readPaperPalette((name) =>
			name === paperColorToken('cream') ? ' #F7F0DC ' : '#ffffff',
		);

		expect(palette.map((entry) => entry.id)).toEqual([...PAPER_COLOR_IDS]);
		expect(palette[2]).toEqual({ id: 'cream', color: '#f7f0dc' });
	});

	it('throws when a token is missing or not #rrggbb', () => {
		expect(() => readPaperPalette(() => '')).toThrow('--color-paper-ivory');
	});
});

describe('paperColor', () => {
	const palette = readPaperPalette((name) =>
		name === paperColorToken('ivory') ? '#fdfcf9' : '#ffffff',
	);

	it('shows the color the page stores', () => {
		expect(paperColor({ pattern: 'lines', color: '#eaf1fa' }, palette)).toBe(
			'#eaf1fa',
		);
	});

	it('falls back to the first preset for a page without a color', () => {
		expect(paperColor({ pattern: 'blank' }, palette)).toBe('#fdfcf9');
	});
});
