import { describe, expect, it } from 'vitest';
import { applyAffine, IDENTITY, rotationAbout, scalingAbout } from './affine';

describe('affine transforms', () => {
	it('the identity leaves a point where it is', () => {
		expect(applyAffine(IDENTITY, { x: 3, y: 4 })).toEqual({ x: 3, y: 4 });
	});

	it('a quarter turn around a pivot turns clockwise with y pointing down', () => {
		const turn = rotationAbout({ x: 100, y: 100 }, Math.PI / 2);
		const right = applyAffine(turn, { x: 110, y: 100 });
		expect(right.x).toBeCloseTo(100);
		expect(right.y).toBeCloseTo(110);
		const pivot = applyAffine(turn, { x: 100, y: 100 });
		expect(pivot.x).toBeCloseTo(100);
		expect(pivot.y).toBeCloseTo(100);
	});

	it('scaling keeps its anchor in place and moves other points away from it', () => {
		const grow = scalingAbout({ x: 10, y: 20 }, 2);
		expect(applyAffine(grow, { x: 10, y: 20 })).toEqual({ x: 10, y: 20 });
		expect(applyAffine(grow, { x: 15, y: 30 })).toEqual({ x: 20, y: 40 });
	});
});
