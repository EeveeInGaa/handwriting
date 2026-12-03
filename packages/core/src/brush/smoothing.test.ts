import { describe, expect, it } from 'vitest';
import { smoothingParameters } from './smoothing';

describe('smoothingParameters', () => {
	it('follows the input exactly when smoothing is off', () => {
		expect(smoothingParameters(0)).toEqual({
			follow: 1,
			spacing: 0,
			settleDistance: 0,
		});
	});

	it('smooths more with every step of the amount', () => {
		const amounts = Array.from({ length: 21 }, (_, i) => i / 20);
		const parameters = amounts.map(smoothingParameters);

		for (let i = 1; i < parameters.length; i++) {
			const before = parameters[i - 1];
			const after = parameters[i];
			expect(after?.follow).toBeLessThan(before?.follow ?? 0);
			expect(after?.spacing).toBeGreaterThan(before?.spacing ?? 0);
			expect(after?.settleDistance).toBeGreaterThan(
				before?.settleDistance ?? 0,
			);
		}
	});

	it('interpolates between the tuned stops', () => {
		const below = smoothingParameters(0.2);
		const above = smoothingParameters(0.4);
		const between = smoothingParameters(0.3);

		expect(between.follow).toBeCloseTo((below.follow + above.follow) / 2);
		expect(between.spacing).toBeCloseTo((below.spacing + above.spacing) / 2);
	});

	it('clamps amounts outside 0 to 1 and treats invalid ones as off', () => {
		expect(smoothingParameters(-0.5)).toEqual(smoothingParameters(0));
		expect(smoothingParameters(3)).toEqual(smoothingParameters(1));
		expect(smoothingParameters(Number.NaN)).toEqual(smoothingParameters(0));
	});
});
