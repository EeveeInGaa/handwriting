import type { Point } from '@handwriting/core';
import type { Context2D } from './context';

/**
 * Draws part of a centerline with the monoline look: constant width, round
 * joins and round caps. A single point becomes a dot, because browsers do not
 * agree on whether a zero-length line has caps.
 */
export function drawPolyline(
	context: Context2D,
	points: readonly Point[],
	width: number,
	color: string,
): void {
	const first = points[0];
	if (first === undefined) return;

	context.beginPath();
	if (points.length === 1) {
		context.arc(first.x, first.y, width / 2, 0, 2 * Math.PI);
		context.fillStyle = color;
		context.fill();
		return;
	}
	context.moveTo(first.x, first.y);
	for (let index = 1; index < points.length; index++) {
		const point = points[index];
		if (point !== undefined) context.lineTo(point.x, point.y);
	}
	context.lineWidth = width;
	context.lineCap = 'round';
	context.lineJoin = 'round';
	context.strokeStyle = color;
	context.stroke();
}
