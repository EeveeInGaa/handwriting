import { describe, expect, it } from 'vitest';
import { defaultPenStyle, toHexColor } from './pen-style';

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

describe('defaultPenStyle', () => {
	it('draws opaque, lightly smoothed strokes in the given color', () => {
		expect(defaultPenStyle('#1f1f24')).toEqual({
			color: '#1f1f24',
			width: 4,
			opacity: 1,
			smoothing: 0.2,
		});
	});
});
