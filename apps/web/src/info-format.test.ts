import { describe, expect, it } from 'vitest';
import {
	formatBytes,
	formatRadians,
	formatRate,
	formatTilt,
	formatTimestamp,
	NO_VALUE,
} from './info-format';

describe('info formatting', () => {
	it('writes sizes in units of 1024', () => {
		expect(formatBytes(512)).toBe('512 B');
		expect(formatBytes(1536)).toBe('1.5 KB');
		expect(formatBytes(2 * 1024 * 1024)).toBe('2.00 MB');
	});

	it('shows a placeholder where a value is missing', () => {
		expect(formatBytes(undefined)).toBe(NO_VALUE);
		expect(formatRate(undefined)).toBe(NO_VALUE);
		expect(formatTilt(undefined, undefined)).toBe(NO_VALUE);
	});

	it('shows the tilt of both axes, and an axis the device left out as a placeholder', () => {
		expect(formatTilt(12.4, -3.6)).toBe('12° · -4°');
		expect(formatTilt(12, undefined)).toBe(`12° · ${NO_VALUE}`);
	});

	it('converts radians to rounded degrees', () => {
		expect(formatRadians(Math.PI / 2)).toBe('90°');
	});

	it('writes an epoch time in the given locale and zone', () => {
		expect(formatTimestamp(0, 'en-GB', 'UTC')).toBe('01/01/1970, 00:00:00');
	});
});
