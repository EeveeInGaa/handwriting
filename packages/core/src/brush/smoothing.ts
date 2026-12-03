import { lerp } from '../geometry/point';

/**
 * Filter settings for one smoothing amount. Distances are in document units,
 * so the same samples always give the same line, whatever the zoom was while drawing.
 */
export type SmoothingParameters = {
	/** Share of the way to each new point that the line moves. 1 follows the input exactly. */
	readonly follow: number;
	/** Path distance between resampled points. 0 keeps every input point. */
	readonly spacing: number;
	/** Length of the end section that bends the line back onto the last input point. */
	readonly settleDistance: number;
};

/**
 * Hand-tuned stops between 0 (off) and 1 (strongest). Values in between are
 * interpolated, so every parameter changes monotonically with the amount.
 * Settling over about six resampled points spreads the end correction without
 * a visible kink.
 */
const STOPS = [
	{ amount: 0, follow: 1, spacing: 0, settleDistance: 0 },
	{ amount: 0.2, follow: 0.72, spacing: 1.3, settleDistance: 8 },
	{ amount: 0.4, follow: 0.5, spacing: 2, settleDistance: 12 },
	{ amount: 0.7, follow: 0.22, spacing: 3, settleDistance: 18 },
	{ amount: 1, follow: 0.12, spacing: 3.6, settleDistance: 22 },
] as const;

type Stop = (typeof STOPS)[number];

/** Maps a smoothing amount (0 to 1) to filter settings. Out-of-range values are clamped, invalid ones mean off. */
export function smoothingParameters(smoothing: number): SmoothingParameters {
	const amount = Number.isFinite(smoothing)
		? Math.min(1, Math.max(0, smoothing))
		: 0;

	let lower: Stop = STOPS[0];
	for (const upper of STOPS) {
		if (amount <= upper.amount) {
			const span = upper.amount - lower.amount;
			const t = span === 0 ? 0 : (amount - lower.amount) / span;
			return {
				follow: lerp(lower.follow, upper.follow, t),
				spacing: lerp(lower.spacing, upper.spacing, t),
				settleDistance: lerp(lower.settleDistance, upper.settleDistance, t),
			};
		}
		lower = upper;
	}
	return lower;
}
