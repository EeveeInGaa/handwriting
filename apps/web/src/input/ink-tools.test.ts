import type {
	EraserController,
	EraserSettings,
	InkSample,
	LiveEraser,
	Point,
} from '@handwriting/core';
import {
	createEditorStore,
	createPenController,
	createSelectionController,
} from '@handwriting/core';
import { describe, expect, it } from 'vitest';
import { eraserTool, penTool, selectionTool } from './ink-tools';

function sample(x: number, y: number): InkSample {
	return { x, y, time: 0, pressure: 0.5 };
}

function recordingEraser() {
	const calls: string[] = [];
	const moves: (readonly Point[])[] = [];
	let settings: EraserSettings | undefined;
	let live: LiveEraser | undefined;
	const eraser: EraserController = {
		begin(point, next) {
			settings = next;
			live = { center: point, radius: next.radius };
			calls.push('begin');
		},
		move(points) {
			moves.push(points);
			const last = points.at(-1);
			if (live !== undefined && last !== undefined) {
				live = { center: last, radius: live.radius };
			}
			calls.push('move');
		},
		end() {
			calls.push('end');
			return true;
		},
		cancel() {
			live = undefined;
			calls.push('cancel');
			return true;
		},
		getLive: () => live,
	};
	return { eraser, calls, moves, settings: () => settings };
}

describe('penTool', () => {
	it('measures the hold that straightens a stroke in screen points', () => {
		const store = createEditorStore({ clock: { now: () => 0 } });
		const holds: (() => void)[] = [];
		const pen = createPenController({
			store,
			nextId: () => 'line',
			timers: {
				setTimeout: (callback) => holds.push(callback),
				clearTimeout: () => {},
			},
		});
		const tool = penTool(pen, () => ({
			color: '#1f1f24',
			width: 2,
			opacity: 1,
			smoothing: 0.2,
		}));

		const smoothing = () =>
			store.getSnapshot().document.elements.map((s) => s.style.smoothing);

		// 24 units are 12 screen points at 2 units per point: too short for a line.
		tool.begin(sample(100, 100), 2);
		tool.move([sample(124, 100)], []);
		for (const hold of holds) hold();
		tool.end();
		expect(smoothing()).toEqual([0.2]);

		tool.begin(sample(100, 200), 2);
		tool.move([sample(160, 200)], []);
		holds.at(-1)?.();
		tool.end();
		expect(smoothing()).toEqual([0.2, 0]);
	});
});

describe('eraserTool', () => {
	it('converts the size in screen points to a radius in document units', () => {
		const recording = recordingEraser();
		const tool = eraserTool(recording.eraser, () => ({
			mode: 'partial',
			size: 16,
		}));

		tool.begin(sample(1, 1), 2);

		expect(recording.settings()).toEqual({ mode: 'partial', radius: 16 });
	});

	it('erases once per frame along every point since the last frame', () => {
		const recording = recordingEraser();
		const tool = eraserTool(recording.eraser, () => ({
			mode: 'whole',
			size: 8,
		}));
		tool.begin(sample(0, 0), 1);

		tool.move([sample(1, 0), sample(2, 0)], [sample(9, 9)]);
		tool.move([sample(3, 0)], []);
		expect(recording.moves).toEqual([]);
		tool.flush();
		tool.flush();

		expect(recording.moves).toEqual([
			[
				{ x: 1, y: 0 },
				{ x: 2, y: 0 },
				{ x: 3, y: 0 },
			],
		]);
	});

	it('erases the last points before it ends, and drops them when cancelled', () => {
		const ended = recordingEraser();
		const tool = eraserTool(ended.eraser, () => ({ mode: 'whole', size: 8 }));
		tool.begin(sample(0, 0), 1);
		tool.move([sample(1, 0)], []);
		tool.end();
		expect(ended.calls).toEqual(['begin', 'move', 'end']);

		const cancelled = recordingEraser();
		const other = eraserTool(cancelled.eraser, () => ({
			mode: 'whole',
			size: 8,
		}));
		other.begin(sample(0, 0), 1);
		other.move([sample(1, 0)], []);
		other.cancel();
		other.flush();
		expect(cancelled.calls).toEqual(['begin', 'cancel']);
	});

	it('draws the outline at the predicted point but erases only real points', () => {
		const recording = recordingEraser();
		const tool = eraserTool(recording.eraser, () => ({
			mode: 'whole',
			size: 8,
		}));
		tool.begin(sample(0, 0), 1);

		tool.move([sample(1, 0)], [sample(2, 0), sample(3, 0)]);
		tool.flush();
		expect(tool.outline()).toEqual({ center: { x: 3, y: 0 }, radius: 4 });
		expect(recording.moves).toEqual([[{ x: 1, y: 0 }]]);

		// Without a prediction the outline sits on the last real point.
		tool.move([sample(4, 0)], []);
		tool.flush();
		expect(tool.outline()).toEqual({ center: { x: 4, y: 0 }, radius: 4 });

		tool.cancel();
		expect(tool.outline()).toBeUndefined();
	});
});

describe('selectionTool', () => {
	function setup() {
		const store = createEditorStore({ clock: { now: () => 0 } });
		store.execute({
			type: 'change-elements',
			removed: [],
			added: [
				{
					index: 0,
					element: {
						type: 'stroke',
						id: 'line',
						// Three samples, so it gets a frame: a stroke of two shows handles at its ends.
						samples: [
							sample(100, 100),
							{ ...sample(150, 100), time: 4 },
							{ ...sample(200, 100), time: 8 },
						],
						style: { color: '#1f1f24', width: 2, opacity: 1, smoothing: 0 },
					},
				},
			],
		});
		const selection = createSelectionController({
			store,
			nextId: () => 'copy',
		});
		const tool = selectionTool(
			selection,
			() => ({ shape: 'lasso' }),
			() => 'bottom',
		);
		return { selection, tool };
	}

	it('hits strokes within 8 screen points at the zoom of the gesture', () => {
		const { selection, tool } = setup();

		// 2 units per screen point: the tap reaches 16 units plus half the width.
		tool.begin(sample(150, 116), 2);
		tool.end();
		expect([...selection.getSnapshot().ids]).toEqual(['line']);

		tool.begin(sample(150, 116), 1);
		tool.end();
		expect(selection.getSnapshot().ids.size).toBe(0);
	});

	it('treats a wobble within 4 screen points as a tap', () => {
		const { selection, tool } = setup();

		tool.begin(sample(150, 100), 1);
		tool.move([sample(153, 100)], []);
		expect(selection.getLive()).toBeUndefined();
		tool.move([sample(160, 100)], []);
		expect(selection.getLive()).toBeDefined();
		tool.cancel();
	});

	it('grabs the rotation handle on the side it is given, in screen points', () => {
		const { selection, tool } = setup();
		selection.selectAll();

		// Frame 6 points below the ink, the stem 28 points further down.
		tool.begin(sample(150, 135), 1);
		tool.move([sample(200, 150)], []);
		expect(selection.getLive()).toMatchObject({
			kind: 'transform',
			handle: 'rotate',
		});
		tool.cancel();
	});
});
