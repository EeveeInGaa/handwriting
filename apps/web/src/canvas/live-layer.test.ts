import type { LiveStroke, Point, Stroke, StrokeStyle } from '@handwriting/core';
import { describe, expect, it } from 'vitest';
import { createRecordingContext } from './fake-context';
import { createLiveLayer } from './live-layer';

const style: StrokeStyle = {
	color: '#112233',
	width: 4,
	opacity: 0.5,
	smoothing: 0,
};

function points(count: number, offset = 0): Point[] {
	return Array.from({ length: count }, (_, index) => ({
		x: offset + index,
		y: 10,
	}));
}

function live(frozen: readonly Point[], tail: readonly Point[]): LiveStroke {
	return { style, frozen, tail };
}

function setup() {
	const ink = createRecordingContext();
	const tail = createRecordingContext();
	const layer = createLiveLayer(ink, tail);
	layer.setView({
		size: 200,
		pixelsPerUnit: 2,
		origin: { x: 0, y: 0 },
		zoom: 1,
	});
	ink.calls.length = 0;
	tail.calls.length = 0;
	return { ink, tail, layer };
}

describe('createLiveLayer', () => {
	it('adds only the newly frozen points to the ink layer', () => {
		const { ink, layer } = setup();
		// The core hands out the same array for the whole stroke and only appends to it.
		const frozen = points(10);
		layer.draw(live(frozen, points(2, 9)));
		ink.calls.length = 0;

		frozen.push(...points(3, 10));
		layer.draw(live(frozen, points(2, 12)));

		// The three new points plus the last point drawn before, to join them.
		expect(ink.pointsDrawn()).toBe(4);
		expect(ink.calls).not.toContain('clearRect(0,0,200,200)');
	});

	it('redraws only the tail layer when no point was frozen', () => {
		const { ink, tail, layer } = setup();
		const frozen = points(5);
		layer.draw(live(frozen, points(3, 4)));
		ink.calls.length = 0;
		tail.calls.length = 0;

		layer.draw(live(frozen, points(4, 4)));

		expect(ink.calls).toEqual([]);
		expect(tail.calls).toContain('clearRect(0,0,200,200)');
		expect(tail.pointsDrawn()).toBe(4);
	});

	it('starts over when a new stroke begins', () => {
		const { ink, layer } = setup();
		layer.draw(live(points(5), points(2, 4)));
		ink.calls.length = 0;

		layer.draw(live(points(2, 50), points(2, 51)));

		expect(ink.calls).toContain('clearRect(0,0,200,200)');
		expect(ink.pointsDrawn()).toBe(2);
	});

	it('clears the curve drawn so far when a hold makes the stroke straight', () => {
		const { ink, tail, layer } = setup();
		layer.draw(live(points(20), points(3, 19)));
		ink.calls.length = 0;
		tail.calls.length = 0;

		layer.draw(
			live(
				[],
				[
					{ x: 0, y: 10 },
					{ x: 40, y: 30 },
				],
			),
		);

		expect(ink.calls).toContain('clearRect(0,0,200,200)');
		expect(ink.pointsDrawn()).toBe(0);
		expect(tail.pointsDrawn()).toBe(2);
	});

	it('draws a stroke of a single point as a dot', () => {
		const { tail, layer } = setup();

		layer.draw(live([], [{ x: 5, y: 6 }]));

		expect(tail.calls).toContain(`arc(5,6,2,0,${2 * Math.PI})`);
		expect(tail.calls).toContain('fill()');
	});

	it('clears both layers once when the stroke ends', () => {
		const { ink, tail, layer } = setup();
		layer.draw(live(points(3), points(2, 2)));
		ink.calls.length = 0;
		tail.calls.length = 0;

		layer.draw(undefined);
		layer.draw(undefined);

		expect(ink.calls.filter((call) => call.startsWith('clearRect'))).toEqual([
			'clearRect(0,0,200,200)',
		]);
		expect(tail.calls.filter((call) => call.startsWith('clearRect'))).toEqual([
			'clearRect(0,0,200,200)',
		]);
	});

	it('repaints the whole frozen part after the view changes', () => {
		const { ink, layer } = setup();
		const frozen = points(6);
		layer.draw(live(frozen, points(2, 5)));

		layer.setView({
			size: 400,
			pixelsPerUnit: 4,
			origin: { x: 0, y: 0 },
			zoom: 1,
		});
		ink.calls.length = 0;
		layer.draw(live(frozen, points(2, 5)));

		expect(ink.pointsDrawn()).toBe(6);
		expect(ink.calls).toContain('setTransform(4,0,0,4,0,0)');
	});

	it('draws the eraser outline on the tail layer and clears it after the gesture', () => {
		const { ink, tail, layer } = setup();
		const eraser = { center: { x: 30, y: 40 }, radius: 8 };

		layer.draw(undefined);
		layer.drawEraser(eraser, '#1f1f24');

		expect(tail.calls).toContain(`arc(30,40,8,0,${2 * Math.PI})`);
		expect(tail.calls.at(-1)).toBe('stroke()');
		expect(tail.strokeStyle).toBe('#1f1f24');
		expect(ink.calls).toEqual([]);

		tail.calls.length = 0;
		layer.draw(undefined);
		expect(tail.calls).toContain('clearRect(0,0,200,200)');
	});

	it('leaves the layers alone when no eraser is in use', () => {
		const { tail, layer } = setup();
		layer.draw(live(points(3), points(2, 2)));
		tail.calls.length = 0;

		layer.drawEraser(undefined, '#1f1f24');

		expect(tail.calls).toEqual([]);
	});

	it('draws a hovering pen tip with its opacity and an outline around it', () => {
		const { tail, layer } = setup();
		const alphas: number[] = [];
		const fill = tail.fill;
		tail.fill = () => {
			alphas.push(tail.globalAlpha);
			fill();
		};

		layer.draw(undefined);
		layer.drawHover(
			{
				center: { x: 30, y: 40 },
				outline: 6,
				ink: { radius: 4, color: '#d03119', opacity: 0.25 },
			},
			'#1f1f24',
		);

		expect(tail.calls).toContain(`arc(30,40,4,0,${2 * Math.PI})`);
		expect(tail.calls).toContain(`arc(30,40,6,0,${2 * Math.PI})`);
		expect(alphas).toEqual([0.25]);
		expect(tail.globalAlpha).toBe(1);
		expect(tail.fillStyle).toBe('#d03119');
		expect(tail.strokeStyle).toBe('#1f1f24');

		tail.calls.length = 0;
		layer.draw(undefined);
		expect(tail.calls).toContain('clearRect(0,0,200,200)');
	});

	it('draws a hovering eraser as its outline only', () => {
		const { tail, layer } = setup();

		layer.drawHover({ center: { x: 30, y: 40 }, outline: 8 }, '#1f1f24');

		expect(tail.calls).toContain(`arc(30,40,8,0,${2 * Math.PI})`);
		expect(tail.calls).not.toContain('fill()');
	});

	it('rings the point a straight line snapped to, over the line, and clears it on the next frame', () => {
		const { tail, layer } = setup();

		layer.draw(
			live(
				[],
				[
					{ x: 10, y: 10 },
					{ x: 64, y: 32 },
				],
			),
		);
		layer.drawSnap({ x: 64, y: 32 }, 5, '#2563d9');

		expect(tail.calls.at(-1)).toBe('stroke()');
		expect(tail.calls).toContain(`arc(64,32,5,0,${2 * Math.PI})`);
		expect(tail.strokeStyle).toBe('#2563d9');
		tail.calls.length = 0;
		layer.draw(
			live(
				[],
				[
					{ x: 10, y: 10 },
					{ x: 70, y: 32 },
				],
			),
		);
		expect(tail.calls).not.toContain(`arc(64,32,5,0,${2 * Math.PI})`);
	});

	it('draws no ring when the line did not snap', () => {
		const { tail, layer } = setup();

		layer.drawSnap(undefined, 5, '#2563d9');

		expect(tail.calls).toEqual([]);
	});

	it('leaves the layers alone when nothing hovers', () => {
		const { tail, layer } = setup();

		layer.drawHover(undefined, '#1f1f24');

		expect(tail.calls).toEqual([]);
	});

	it('draws strokes about to be moved and clears them on the next frame', () => {
		const { ink, layer } = setup();
		const scratch = createRecordingContext();
		const stroke: Stroke = {
			type: 'stroke',
			id: 'moved',
			samples: [
				{ x: 10, y: 10, time: 0, pressure: 0.5 },
				{ x: 30, y: 10, time: 8, pressure: 0.5 },
			],
			style: { ...style, opacity: 1 },
		};

		layer.drawMoving([stroke], {
			context: scratch,
			image: {} as CanvasImageSource,
		});
		expect(ink.pointsDrawn()).toBeGreaterThan(1);

		ink.calls.length = 0;
		layer.draw(undefined);
		expect(ink.calls).toContain('clearRect(0,0,200,200)');
	});

	it('draws a selection frame dashed and leaves later outlines solid', () => {
		const { tail, layer } = setup();

		layer.drawSelection(
			{ kind: 'box', bounds: { minX: 10, minY: 20, maxX: 30, maxY: 40 } },
			'#000000',
		);

		expect(tail.calls).toContain('moveTo(10,20)');
		expect(tail.calls).toContain('lineTo(30,40)');
		expect(tail.calls.filter((call) => call.startsWith('setLineDash'))).toEqual(
			['setLineDash(6,4)', 'setLineDash()'],
		);
	});

	it('keeps frame and outlines as thin on screen when zoomed in, and draws them shifted by the view', () => {
		const { tail, layer } = setup();
		layer.setView({
			size: 200,
			pixelsPerUnit: 8,
			origin: { x: 50, y: 20 },
			zoom: 4,
		});

		layer.drawSelection(
			{ kind: 'box', bounds: { minX: 60, minY: 30, maxX: 70, maxY: 40 } },
			'#000000',
		);

		expect(tail.calls).toContain('setTransform(8,0,0,8,-400,-160)');
		expect(tail.calls).toContain('setLineDash(1.5,1)');
		expect(tail.lineWidth).toBe(0.25);
	});

	it('draws the handles of a frame solid, filled, with the stem to the rotation handle', () => {
		const { tail, layer } = setup();

		layer.drawSelection(
			{
				kind: 'box',
				bounds: { minX: 10, minY: 20, maxX: 30, maxY: 40 },
				handles: {
					points: [
						{ x: 10, y: 20 },
						{ x: 20, y: 60 },
					],
					stem: [
						{ x: 20, y: 40 },
						{ x: 20, y: 60 },
					],
					radius: 3,
				},
			},
			'#000000',
			'#ffffff',
		);

		expect(tail.calls).toContain('arc(10,20,3,0,6.283185307179586)');
		expect(tail.calls).toContain('moveTo(20,40)');
		expect(tail.calls.filter((call) => call.startsWith('fill('))).toHaveLength(
			2,
		);
		expect(tail.fillStyle).toBe('#ffffff');
		expect(tail.calls.at(-1)).toBe('stroke()');
		expect(tail.calls.indexOf('setLineDash()')).toBeLessThan(
			tail.calls.indexOf('moveTo(20,40)'),
		);
	});

	it('draws the ends of a straight line as filled handles without a frame', () => {
		const { tail, layer } = setup();

		layer.drawSelection(
			{
				kind: 'ends',
				points: [
					{ x: 10, y: 20 },
					{ x: 90, y: 20 },
				],
				radius: 3,
			},
			'#0000ff',
			'#ffffff',
		);

		expect(tail.calls).toContain(`arc(10,20,3,0,${2 * Math.PI})`);
		expect(tail.calls).toContain(`arc(90,20,3,0,${2 * Math.PI})`);
		expect(tail.calls.filter((call) => call === 'fill()')).toHaveLength(2);
		expect(tail.calls.some((call) => call.startsWith('setLineDash'))).toBe(
			false,
		);
		expect(tail.calls.some((call) => call.startsWith('lineTo'))).toBe(false);
	});

	it('closes a lasso back to its start', () => {
		const { tail, layer } = setup();

		layer.drawSelection(
			{
				kind: 'path',
				points: [
					{ x: 1, y: 1 },
					{ x: 9, y: 1 },
					{ x: 9, y: 9 },
				],
			},
			'#000000',
		);

		expect(tail.calls.filter((call) => call.startsWith('lineTo')).at(-1)).toBe(
			'lineTo(1,1)',
		);
	});
});
