import { describe, expect, it } from 'vitest';
import { getCenterline } from '../centerline';
import { createEditorStore } from '../editor-store';
import { documentWith, manualClock, STYLE, sequentialIds } from '../fixtures';
import { LIMITS } from '../limits';
import type { InkSample, Stroke } from '../model';
import { CANVAS_SIZE } from '../model';
import { validateDocument } from '../validate';
import type { LiveStroke } from './pen-controller';
import { createPenController } from './pen-controller';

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
	const pen = createPenController({ store, nextId: sequentialIds('stroke') });
	const elements = () => store.getSnapshot().document.elements as Stroke[];
	return { store, pen, elements };
}

function draw(
	pen: ReturnType<typeof createPenController>,
	samples: readonly InkSample[],
	style = STYLE,
): void {
	const [first, ...rest] = samples;
	if (first === undefined) return;
	pen.begin(first, style);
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

		pen.begin(sample(40, 60, 0), STYLE);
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
});
