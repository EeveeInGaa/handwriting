import type { Point } from './types';

/**
 * A 2D affine transform in the order CSS `matrix(a, b, c, d, e, f)` uses:
 * x' = a·x + c·y + e and y' = b·x + d·y + f. The same values can therefore
 * move a canvas layer and the samples it shows.
 */
export type Affine = {
	readonly a: number;
	readonly b: number;
	readonly c: number;
	readonly d: number;
	readonly e: number;
	readonly f: number;
};

export const IDENTITY: Affine = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };

export function applyAffine(m: Affine, point: Point): Point {
	return {
		x: m.a * point.x + m.c * point.y + m.e,
		y: m.b * point.x + m.d * point.y + m.f,
	};
}

/**
 * A rotation by `angle` radians around `pivot`. With y pointing down, as on
 * the canvas, a positive angle turns clockwise on the screen.
 */
export function rotationAbout(pivot: Point, angle: number): Affine {
	const cos = Math.cos(angle);
	const sin = Math.sin(angle);
	return {
		a: cos,
		b: sin,
		c: -sin,
		d: cos,
		e: pivot.x - cos * pivot.x + sin * pivot.y,
		f: pivot.y - sin * pivot.x - cos * pivot.y,
	};
}

/** A uniform scaling by `factor` that keeps `anchor` in place. */
export function scalingAbout(anchor: Point, factor: number): Affine {
	return {
		a: factor,
		b: 0,
		c: 0,
		d: factor,
		e: anchor.x * (1 - factor),
		f: anchor.y * (1 - factor),
	};
}
