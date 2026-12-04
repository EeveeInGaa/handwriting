import type {
	EraserController,
	EraserSettings,
	InkSample,
	LiveEraser,
	Point,
} from '@handwriting/core';
import { describe, expect, it } from 'vitest';
import { eraserTool } from './ink-tools';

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
