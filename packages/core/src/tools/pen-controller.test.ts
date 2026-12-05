import { describe, expect, it } from 'vitest';
import { getCenterline } from '../centerline';
import { createEditorStore } from '../editor-store';
import {
	documentWith,
	manualClock,
	manualTimers,
	STYLE,
	sequentialIds,
} from '../fixtures';
import { LIMITS } from '../limits';
import type { InkSample, Stroke } from '../model';
import { CANVAS_SIZE } from '../model';
import { validateDocument } from '../validate';
import type { LiveStroke } from './pen-controller';
import {
	createPenController,
	STRAIGHT_LINE,
	snapLineEnd,
} from './pen-controller';

/** Event timestamps do not start at zero; the controller makes them relative. */
const T0 = 50_000;

function sample(x: number, y: number, time: number): InkSample {
	return { x, y, time: T0 + time, pressure: 0.5 };
}

/** A gentle curve inside the canvas, one sample every 4 ms. */
function curve(count: number): InkSample[] {
	return Array.from({ length: count }, (_, i) =>
		sample(200 + i * 5, 300 + Math.sin(i * 0.2) * 40, i * 4),
	);
}

function setup() {
	const store = createEditorStore({
		clock: manualClock(5000),
		document: documentWith(),
	});
	const timers = manualTimers();
	const pen = createPenController({
		store,
		nextId: sequentialIds('stroke'),
		timers,
	});
	const elements = () => store.getSnapshot().document.elements as Stroke[];
	return { store, pen, elements, timers };
}

function draw(
	pen: ReturnType<typeof createPenController>,
	samples: readonly InkSample[],
	style = STYLE,
): void {
	const [first, ...rest] = samples;
	if (first === undefined) return;
	pen.begin(first, style, 1);
	pen.move(rest);
}

function wholeLine(live: LiveStroke | undefined): unknown[] {
	if (live === undefined) return [];
	return [...live.frozen, ...live.tail.slice(live.frozen.length > 0 ? 1 : 0)];
}

describe('createPenController', () => {
	it('keeps the stroke out of the document while the pen is down', () => {
		const { store, pen } = setup();
		const before = store.getSnapshot();

		draw(pen, curve(20));

		expect(store.getSnapshot()).toBe(before);
		expect(pen.getLive()?.style).toBe(STYLE);
		expect(wholeLine(pen.getLive()).length).toBeGreaterThan(1);
	});

	it('commits the stroke as one undo step with times relative to the first sample', () => {
		const { store, pen, elements } = setup();
		const input = curve(20);

		draw(pen, input);
		const changed = pen.end();

		expect(changed).toBe(true);
		expect(pen.getLive()).toBeUndefined();
		const [committed] = elements();
		expect(elements()).toHaveLength(1);
		expect(committed?.id).toBe('stroke-1');
		expect(committed?.style).toBe(STYLE);
		expect(committed?.samples).toEqual(
			input.map((s) => ({ ...s, time: s.time - T0 })),
		);

		store.undo();
		expect(elements()).toEqual([]);
	});

	it('commits exactly the line that was shown live', () => {
		const { pen, elements } = setup();
		const style = { ...STYLE, smoothing: 0.7 };

		draw(pen, curve(60), style);
		const live = wholeLine(pen.getLive());
		pen.end();

		const [committed] = elements();
		expect(committed && getCenterline(committed)).toEqual(live);
	});

	it('turns a stroke that leaves and re-enters the canvas into several strokes in one undo step', () => {
		const { store, pen, elements } = setup();

		draw(pen, [
			sample(900, 500, 0),
			sample(1100, 500, 10),
			sample(1100, 600, 20),
			sample(900, 600, 30),
			sample(800, 600, 40),
		]);
		pen.end();

		const strokes = elements();
		expect(strokes.map((s) => s.id)).toEqual(['stroke-1', 'stroke-2']);
		expect(strokes[0]?.samples.at(-1)).toMatchObject({
			x: CANVAS_SIZE,
			y: 500,
		});
		expect(strokes[1]?.samples[0]).toMatchObject({ x: CANVAS_SIZE, y: 600 });
		for (const stroke of strokes) expect(stroke.samples[0]?.time).toBe(0);

		store.undo();
		expect(elements()).toEqual([]);
		expect(store.getSnapshot().canUndo).toBe(false);
	});

	it('commits nothing for a stroke that stays outside the canvas', () => {
		const { store, pen } = setup();
		const before = store.getSnapshot();

		draw(pen, [sample(-50, 100, 0), sample(-20, 300, 8)]);

		expect(pen.end()).toBe(false);
		expect(store.getSnapshot()).toBe(before);
	});

	it('commits a tap as a dot with a single sample', () => {
		const { pen, elements } = setup();

		pen.begin(sample(40, 60, 0), STYLE, 1);
		pen.end();

		const [dot] = elements();
		expect(dot?.samples).toEqual([{ x: 40, y: 60, time: 0, pressure: 0.5 }]);
		expect(dot && getCenterline(dot)).toEqual([{ x: 40, y: 60 }]);
	});

	it('leaves the document untouched when the stroke is cancelled', () => {
		const { store, pen } = setup();
		const before = store.getSnapshot();

		draw(pen, curve(10));

		expect(pen.cancel()).toBe(true);
		expect(pen.getLive()).toBeUndefined();
		expect(pen.end()).toBe(false);
		expect(store.getSnapshot()).toBe(before);
		expect(pen.cancel()).toBe(false);
	});

	it('shows predicted samples live but never stores them', () => {
		const { pen, elements } = setup();
		const input = curve(20);

		draw(pen, input.slice(0, -1));
		pen.move(input.slice(-1), [sample(400, 330, 90), sample(410, 335, 94)]);

		expect(pen.getLive()?.tail.at(-1)).toEqual({ x: 410, y: 335 });
		pen.end();
		expect(elements()[0]?.samples).toHaveLength(input.length);
		expect(elements()[0]?.samples.at(-1)).toMatchObject({
			x: input.at(-1)?.x,
			y: input.at(-1)?.y,
		});
	});

	it('drops a prediction with the next move', () => {
		const { pen } = setup();
		const input = curve(20);

		draw(pen, input.slice(0, 10));
		pen.move([], [sample(900, 900, 50)]);
		pen.move(input.slice(10));

		expect(pen.getLive()?.tail.at(-1)).toEqual({
			x: input.at(-1)?.x,
			y: input.at(-1)?.y,
		});
	});

	it('returns the same live state until something changes', () => {
		const { pen } = setup();
		draw(pen, curve(10));

		const first = pen.getLive();
		expect(pen.getLive()).toBe(first);

		pen.move([sample(260, 330, 50)]);
		const second = pen.getLive();
		expect(second).not.toBe(first);
		expect(second?.frozen).toBe(first?.frozen);
	});

	it('skips invalid samples and never lets time run backwards', () => {
		const { store, pen, elements } = setup();

		draw(pen, [
			sample(10, 10, 0),
			sample(20, 20, 8),
			{ x: Number.NaN, y: 30, time: T0 + 12, pressure: 0.5 },
			sample(30, 30, 5),
			sample(40, 40, 16),
		]);
		pen.end();

		expect(elements()[0]?.samples.map((s) => s.time)).toEqual([0, 8, 8, 16]);
		expect(validateDocument(store.getSnapshot().document).ok).toBe(true);
	});

	it('splits a stroke with too many samples into connected strokes in one undo step', () => {
		const { store, pen, elements } = setup();
		const count = LIMITS.maxSamplesPerElement + 500;
		const input = Array.from({ length: count }, (_, i) =>
			sample(100 + (i % 800), 100 + Math.floor(i / 800), i),
		);

		draw(pen, input);
		pen.end();

		const [first, second] = elements();
		expect(elements()).toHaveLength(2);
		expect(first?.samples).toHaveLength(LIMITS.maxSamplesPerElement);
		expect(second?.samples[0]).toMatchObject({
			x: first?.samples.at(-1)?.x,
			y: first?.samples.at(-1)?.y,
			time: 0,
		});
		expect(validateDocument(store.getSnapshot().document).ok).toBe(true);

		store.undo();
		expect(elements()).toEqual([]);
	});

	it('commits a stroke that is still active when the next one begins', () => {
		const { store, pen, elements } = setup();

		draw(pen, curve(10));
		draw(pen, curve(5));
		pen.end();

		expect(elements().map((s) => s.id)).toEqual(['stroke-1', 'stroke-2']);
		store.undo();
		expect(elements().map((s) => s.id)).toEqual(['stroke-1']);
	});

	it('ignores moves and ends without an active stroke', () => {
		const { store, pen } = setup();
		const before = store.getSnapshot();

		pen.move([sample(10, 10, 0)]);

		expect(pen.getLive()).toBeUndefined();
		expect(pen.end()).toBe(false);
		expect(store.getSnapshot()).toBe(before);
	});
	describe('straight line on hold', () => {
		const { holdDelay } = STRAIGHT_LINE;

		/** A wavy stroke from (100, 300) to (400, 300). */
		function wave(): InkSample[] {
			return Array.from({ length: 61 }, (_, i) =>
				sample(100 + i * 5, 300 + Math.sin(i * 0.3) * 30, i * 4),
			);
		}

		it('turns the stroke into a straight line after the pen rests', () => {
			const { pen, timers } = setup();
			const changes: number[] = [];
			pen.subscribe(() => changes.push(1));

			draw(pen, wave());
			timers.advance(holdDelay - 1);
			expect(pen.getLive()?.frozen.length).toBeGreaterThan(0);

			timers.advance(1);
			expect(changes).toHaveLength(1);
			expect(pen.getLive()).toMatchObject({
				frozen: [],
				tail: [
					{ x: 100, y: 300 },
					{ x: 400, y: 300 + Math.sin(18) * 30 },
				],
			});
		});

		it('commits the line from its two ends, unsmoothed, as one undo step', () => {
			const { store, pen, timers, elements } = setup();
			const input = wave();

			draw(pen, input);
			timers.advance(holdDelay);
			pen.end();

			const [line] = elements();
			expect(elements()).toHaveLength(1);
			expect(line?.style).toEqual({ ...STYLE, smoothing: 0 });
			expect(line?.samples).toEqual([
				{ ...input[0], time: 0 },
				{ ...input.at(-1), time: 240 },
			]);
			const centerline = line ? getCenterline(line) : [];
			const end = input.at(-1) ?? sample(0, 0, 0);
			const slope = (end.y - 300) / 300;
			for (const point of centerline) {
				expect(point.y).toBeCloseTo(300 + (point.x - 100) * slope, 6);
			}
			store.undo();
			expect(elements()).toEqual([]);
		});

		it('lets the end follow the pen after the line appears', () => {
			const { pen, timers, elements } = setup();

			draw(pen, wave());
			timers.advance(holdDelay);
			pen.move([sample(500, 500, 900)], [sample(510, 510, 910)]);

			expect(pen.getLive()?.tail.at(-1)).toEqual({ x: 510, y: 510 });
			pen.end();
			expect(elements()[0]?.samples.at(-1)).toMatchObject({ x: 500, y: 500 });
		});

		it('stays straight when the pen rests again', () => {
			const { pen, timers } = setup();
			const changes: number[] = [];
			pen.subscribe(() => changes.push(1));

			draw(pen, wave());
			timers.advance(holdDelay);
			pen.move([sample(600, 600, 900)]);
			timers.advance(holdDelay * 2);

			expect(changes).toHaveLength(1);
			expect(pen.getLive()?.tail).toHaveLength(2);
		});

		it('keeps the curve while the pen pauses only briefly', () => {
			const { pen, timers, elements } = setup();
			const input = wave();

			draw(pen, input.slice(0, 30));
			timers.advance(holdDelay - 50);
			pen.move(input.slice(30));
			timers.advance(holdDelay - 50);
			pen.end();

			expect(elements()[0]?.samples).toHaveLength(input.length);
		});

		it('counts a tremor within the still radius as resting', () => {
			const { pen, timers } = setup();

			const input = wave();
			const end = input.at(-1) ?? sample(0, 0, 0);
			draw(pen, input);
			timers.advance(holdDelay / 2);
			pen.move([
				sample(end.x + 2, end.y + 2, 300),
				sample(end.x - 1, end.y - 1, 304),
			]);
			timers.advance(holdDelay / 2);

			expect(pen.getLive()?.tail).toHaveLength(2);
		});

		it('measures the still radius and the minimum length in screen points', () => {
			const { pen, timers, elements } = setup();

			// 4 units of drift at 2 units per point is 2 points: still resting,
			// but 24 units apart is 12 points, shorter than the minimum length.
			pen.begin(sample(100, 100, 0), STYLE, 2);
			pen.move([sample(120, 100, 10)]);
			timers.advance(holdDelay / 2);
			pen.move([sample(124, 100, 20)]);
			timers.advance(holdDelay / 2);
			pen.end();
			expect(elements()[0]?.samples).toHaveLength(3);

			pen.begin(sample(100, 200, 0), STYLE, 2);
			pen.move([sample(120, 200, 10), sample(140, 200, 20)]);
			timers.advance(holdDelay);
			pen.end();
			expect(elements()[1]?.samples).toHaveLength(2);
			expect(elements()[1]?.style.smoothing).toBe(0);
		});

		it('never turns a dot or a rest before the first movement into a line', () => {
			const { pen, timers, elements } = setup();

			pen.begin(sample(200, 200, 0), STYLE, 1);
			timers.advance(holdDelay * 2);
			pen.move(wave().map((s) => ({ ...s, time: s.time + 1000 })));
			pen.end();

			expect(elements()[0]?.samples).toHaveLength(62);
		});

		it('does nothing when the hold ends after the stroke', () => {
			const { pen, timers } = setup();
			const changes: number[] = [];
			pen.subscribe(() => changes.push(1));

			draw(pen, wave());
			pen.end();
			draw(pen, curve(3));
			pen.cancel();
			timers.advance(holdDelay * 2);

			expect(changes).toEqual([]);
		});

		it('clips a line that leaves the canvas at the edge', () => {
			const { pen, timers, elements } = setup();

			draw(pen, [sample(900, 500, 0), sample(1000, 540, 10)]);
			timers.advance(holdDelay);
			pen.move([sample(1100, 500, 600)]);
			pen.end();

			expect(elements()[0]?.samples).toMatchObject([
				{ x: 900, y: 500 },
				{ x: CANVAS_SIZE, y: 500 },
			]);
		});

		it('snaps a nearly level line onto the level, live and committed', () => {
			const { pen, timers, elements } = setup();

			// About 1° below the level: 4 units of rise over 190.
			draw(pen, [
				sample(100, 300, 0),
				sample(200, 340, 100),
				sample(290, 304, 200),
			]);
			timers.advance(holdDelay);

			const end = pen.getLive()?.tail.at(-1);
			expect(end?.y).toBe(300);
			expect(end?.x).toBeCloseTo(100 + Math.hypot(190, 4), 9);
			pen.end();
			expect(elements()[0]?.samples.at(-1)).toMatchObject({
				y: 300,
				time: 200,
				pressure: 0.5,
			});
		});

		it('leaves a line beyond the snap angle as drawn', () => {
			const { pen, timers, elements } = setup();

			draw(pen, [sample(100, 300, 0), sample(300, 330, 100)]);
			timers.advance(holdDelay);
			pen.end();

			expect(elements()[0]?.samples.at(-1)).toMatchObject({ x: 300, y: 330 });
		});

		it('stops calling a listener after it unsubscribes', () => {
			const { pen, timers } = setup();
			const changes: number[] = [];
			const unsubscribe = pen.subscribe(() => changes.push(1));

			unsubscribe();
			draw(pen, wave());
			timers.advance(holdDelay);

			expect(changes).toEqual([]);
			expect(pen.getLive()?.tail).toHaveLength(2);
		});

		describe('snapping the ends', () => {
			/** A slightly wavy stroke between two points, so nothing is straight by accident. */
			function between(
				from: [number, number],
				to: [number, number],
			): InkSample[] {
				return Array.from({ length: 41 }, (_, i) => {
					const t = i / 40;
					const wobble = i === 0 || i === 40 ? 0 : Math.sin(i) * 3;
					return sample(
						from[0] + (to[0] - from[0]) * t,
						from[1] + (to[1] - from[1]) * t + wobble,
						i * 4,
					);
				});
			}

			function straightOn(
				paper: 'blank' | 'lines' | 'squares',
				input: InkSample[],
				others: Stroke[] = [],
			) {
				const { store, pen, timers, elements } = setup();
				store.execute({
					type: 'change-elements',
					removed: [],
					added: others.map((element, index) => ({ index, element })),
				});
				store.setPaper({ pattern: paper });
				draw(pen, input);
				timers.advance(holdDelay);
				const live = pen.getLive();
				pen.end();
				return { live, line: elements().at(-1) };
			}

			it('snaps both ends to grid crossings and marks the end', () => {
				const { live, line } = straightOn(
					'squares',
					between([98, 286], [322, 290]),
				);

				expect(live?.tail).toEqual([
					{ x: 96, y: 288 },
					{ x: 320, y: 288 },
				]);
				expect(live?.snap).toEqual({ x: 320, y: 288 });
				expect(line?.samples.map(({ x, y }) => ({ x, y }))).toEqual(live?.tail);
			});

			it('on lines moves both ends onto their rows', () => {
				const { live } = straightOn('lines', between([98, 286], [322, 290]));

				expect(live?.tail).toEqual([
					{ x: 98, y: 288 },
					{ x: 322, y: 288 },
				]);
			});

			it('on blank paper only snaps the angle', () => {
				const { live } = straightOn('blank', between([98, 286], [322, 290]));

				expect(live?.snap).toBeUndefined();
				expect(live?.tail[1]?.y).toBeCloseTo(286, 9);
			});

			it('snaps the end to the end of another stroke before the grid', () => {
				const other: Stroke = {
					type: 'stroke',
					id: 'other',
					samples: [
						{ x: 500, y: 500, time: 0, pressure: 0.5 },
						{ x: 324, y: 293, time: 10, pressure: 0.5 },
					],
					style: { ...STYLE, smoothing: 0 },
				};
				const { live, line } = straightOn(
					'squares',
					between([98, 286], [322, 290]),
					[other],
				);

				expect(live?.snap).toEqual({ x: 324, y: 293 });
				expect(line?.samples.at(-1)).toMatchObject({ x: 324, y: 293 });
			});
		});
	});
});

describe('snapLineEnd', () => {
	const start = { x: 500, y: 500 };
	const degrees = (d: number) => (d * Math.PI) / 180;
	const at = (angle: number, length = 100) => ({
		x: start.x + Math.cos(degrees(angle)) * length,
		y: start.y + Math.sin(degrees(angle)) * length,
	});

	it('snaps onto every multiple of 45° within 4° and keeps the length', () => {
		for (const target of [0, 45, 90, 135, 180, -135, -90, -45]) {
			const snapped = snapLineEnd(start, at(target + 3.9), 8);
			const expected = at(target);
			expect(snapped.x).toBeCloseTo(expected.x, 9);
			expect(snapped.y).toBeCloseTo(expected.y, 9);
		}
	});

	it('keeps vertical and level lines exactly on the axis', () => {
		expect(snapLineEnd(start, at(92), 8)).toMatchObject({ x: 500 });
		expect(snapLineEnd(start, at(-178), 8)).toMatchObject({ y: 500 });
	});

	it('leaves angles farther than 4° from a multiple of 45° alone', () => {
		const end = at(22.5);
		expect(snapLineEnd(start, at(4.1), 8)).toEqual(at(4.1));
		expect(snapLineEnd(start, end, 8)).toEqual(end);
	});

	it('snaps only when the end moves no farther than the given distance', () => {
		// 3° off level moves the end of a 100-unit line by about 5.2 units.
		expect(snapLineEnd(start, at(3), 6)).toMatchObject({ y: 500 });
		expect(snapLineEnd(start, at(3), 5)).toEqual(at(3));
		// A long line moves its end far, so it snaps only when it is almost level.
		expect(snapLineEnd(start, at(3, 400), 8)).toEqual(at(3, 400));
		expect(snapLineEnd(start, at(1, 400), 8)).toMatchObject({ y: 500 });
	});
});
