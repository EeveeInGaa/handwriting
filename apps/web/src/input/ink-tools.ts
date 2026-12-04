import type {
	EraserController,
	InkSample,
	PenController,
	Point,
	StrokeStyle,
} from '@handwriting/core';
import type { EraserPreferences } from '../eraser-presets';
import { eraserRadius } from '../eraser-presets';

/**
 * What the pointer adapter drives during one gesture, whichever tool it is.
 * `unitsPerPixel` converts sizes in screen points to document units.
 */
export type InkTool = {
	begin(sample: InkSample, unitsPerPixel: number): void;
	move(samples: readonly InkSample[], predicted: readonly InkSample[]): void;
	end(): void;
	cancel(): void;
};

/** The pen with the style of the next stroke, read when a stroke begins. */
export function penTool(pen: PenController, style: () => StrokeStyle): InkTool {
	return {
		begin: (sample) => pen.begin(sample, style()),
		move: (samples, predicted) => pen.move(samples, predicted),
		end: () => pen.end(),
		cancel: () => pen.cancel(),
	};
}

/** An ink tool whose queued work runs once per frame. */
export type FramedInkTool = InkTool & {
	/** Runs the work queued since the last frame. */
	flush(): void;
};

/**
 * The eraser with its settings, read when a gesture begins.
 *
 * Each erasing step can change the document and with it redraw the static
 * layer, so pointer events only queue their points and the frame erases along
 * all of them at once. Predicted points never erase: they are guesses.
 */
export function eraserTool(
	eraser: EraserController,
	settings: () => EraserPreferences,
): FramedInkTool {
	let queued: Point[] = [];

	function flush(): void {
		if (queued.length === 0) return;
		const points = queued;
		queued = [];
		eraser.move(points);
	}

	return {
		begin(sample, unitsPerPixel) {
			queued = [];
			const { mode, size } = settings();
			eraser.begin(sample, { mode, radius: eraserRadius(size, unitsPerPixel) });
		},
		move(samples) {
			for (const { x, y } of samples) queued.push({ x, y });
		},
		end() {
			flush();
			eraser.end();
		},
		cancel() {
			queued = [];
			eraser.cancel();
		},
		flush,
	};
}
