import { describe, expect, it } from 'vitest';
import {
	defaultPenStyle,
	PEN_COLOR_IDS,
	penColorToken,
	readPalette,
	toHexColor,
} from './pen-presets';

describe('toHexColor', () => {
	it('accepts #rrggbb and normalizes case and whitespace', () => {
		expect(toHexColor(' #1F1F24 ')).toBe('#1f1f24');
	});

	it('rejects other color formats', () => {
		expect(toHexColor('#fff')).toBeUndefined();
		expect(toHexColor('rgb(0, 0, 0)')).toBeUndefined();
		expect(toHexColor('')).toBeUndefined();
	});
});

describe('readPalette', () => {
	it('resolves every preset color from its token, in panel order', () => {
		const palette = readPalette((name) =>
			name === penColorToken('red') ? '#D03119' : '#000000',
		);

		expect(palette.map((entry) => entry.id)).toEqual([...PEN_COLOR_IDS]);
		expect(palette[1]).toEqual({ id: 'red', color: '#d03119' });
	});

	it('throws when a token is missing or not #rrggbb', () => {
		expect(() => readPalette(() => '')).toThrow('--color-pen-graphite');
	});
});

describe('defaultPenStyle', () => {
	it('draws opaque, lightly smoothed, fine strokes in the first palette color', () => {
		const palette = readPalette(() => '#1f1f24');

		expect(defaultPenStyle(palette)).toEqual({
			color: '#1f1f24',
			width: 4,
			opacity: 1,
			smoothing: 0.2,
		});
	});
});
