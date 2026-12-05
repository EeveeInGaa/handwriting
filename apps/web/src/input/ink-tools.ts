import type {
	EraserController,
	FrameLayout,
	InkSample,
	LiveEraser,
	PenController,
	Point,
	SelectionController,
	StrokeStyle,
} from '@handwriting/core';
import type { EraserPreferences } from '../eraser-presets';
import { eraserRadius } from '../eraser-presets';
import type { SelectionPreferences } from '../selection-presets';
import { selectionGesture } from '../selection-presets';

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
		begin: (sample, unitsPerPixel) => pen.begin(sample, style(), unitsPerPixel),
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

/** The eraser tool, which also tells the live layer where to draw its outline. */
export type EraserTool = FramedInkTool & {
	/**
	 * The outline to draw, or `undefined` outside a gesture. It sits on the
	 * newest predicted point when the device predicts one, like the tip of a
	 * live stroke, so it keeps up with a fast pen.
	 */
	outline(): LiveEraser | undefined;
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
): EraserTool {
	let queued: Point[] = [];
	/** Where the pen is expected next. Only shown, never erased: it is a guess. */
	let predicted: Point | undefined;

	function flush(): void {
		if (queued.length === 0) return;
		const points = queued;
		queued = [];
		eraser.move(points);
	}

	return {
		begin(sample, unitsPerPixel) {
			queued = [];
			predicted = undefined;
			const { mode, size } = settings();
			eraser.begin(sample, { mode, radius: eraserRadius(size, unitsPerPixel) });
		},
		move(samples, guesses) {
			for (const { x, y } of samples) queued.push({ x, y });
			const guess = guesses.at(-1);
			predicted = guess === undefined ? undefined : { x: guess.x, y: guess.y };
		},
		end() {
			flush();
			predicted = undefined;
			eraser.end();
		},
		cancel() {
			queued = [];
			predicted = undefined;
			eraser.cancel();
		},
		flush,
		outline() {
			const live = eraser.getLive();
			if (live === undefined || predicted === undefined) return live;
			return { center: predicted, radius: live.radius };
		},
	};
}

/**
 * The selection tool with its shape, read when a gesture begins. Tolerances
 * are in screen points and converted with the zoom of the gesture. Predicted
 * points are left out: a lasso or a move follows only where the pointer was.
 * `rotateSide` tells which edge of the frame holds the rotation handle, the
 * one the action bar leaves free.
 */
export function selectionTool(
	selection: SelectionController,
	settings: () => SelectionPreferences,
	rotateSide: (unitsPerPixel: number) => FrameLayout['rotateSide'],
): InkTool {
	return {
		begin: (sample, unitsPerPixel) =>
			selection.begin(
				sample,
				selectionGesture(settings(), unitsPerPixel, rotateSide(unitsPerPixel)),
			),
		move: (samples) => selection.move(samples),
		end: () => selection.end(),
		cancel: () => selection.cancel(),
	};
}
