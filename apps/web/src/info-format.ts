/** Shown where a value is not available (yet). */
export const NO_VALUE = '–';

/** A size in bytes, in units of 1024. */
export function formatBytes(bytes: number | undefined): string {
	if (bytes === undefined) return NO_VALUE;
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
	return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatMilliseconds(value: number | undefined): string {
	return value === undefined ? NO_VALUE : `${value.toFixed(1)} ms`;
}

export function formatRate(fps: number | undefined): string {
	return fps === undefined ? NO_VALUE : `${Math.round(fps)} fps`;
}

/** A number with a fixed count of digits, so a live value does not jump in width. */
export function formatFixed(value: number | undefined, digits = 2): string {
	return value === undefined ? NO_VALUE : value.toFixed(digits);
}

/** Degrees, rounded; `value` is already in degrees. */
export function formatDegrees(value: number | undefined): string {
	return value === undefined ? NO_VALUE : `${Math.round(value)}°`;
}

/** Radians as rounded degrees. */
export function formatRadians(value: number | undefined): string {
	return value === undefined
		? NO_VALUE
		: formatDegrees((value * 180) / Math.PI);
}

/** Both tilt angles of a pen, or the placeholder when the device reports none. */
export function formatTilt(
	tiltX: number | undefined,
	tiltY: number | undefined,
): string {
	if (tiltX === undefined && tiltY === undefined) return NO_VALUE;
	return `${formatDegrees(tiltX)} · ${formatDegrees(tiltY)}`;
}

/** An epoch time as local date and time. The locale and zone are parameters for tests. */
export function formatTimestamp(
	epochMs: number,
	locale?: string,
	timeZone?: string,
): string {
	return new Intl.DateTimeFormat(locale, {
		dateStyle: 'short',
		timeStyle: 'medium',
		timeZone,
	}).format(epochMs);
}
