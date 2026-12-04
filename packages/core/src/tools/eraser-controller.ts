import { replaceElementsCommand } from '../commands';
import type { EditorStore } from '../editor-store';
import type { IdGenerator } from '../environment';
import type { EraserMode } from '../erase';
import { eraseStroke } from '../erase';
import type { Point } from '../geometry/types';
import type { DocumentElement } from '../model';

export type EraserSettings = {
	readonly mode: EraserMode;
	/**
	 * Radius of the eraser tip in document units. The host converts the size it
	 * shows in screen points with the current zoom.
	 */
	readonly radius: number;
};

/** What the live layer draws for the eraser in use: its outline. */
export type LiveEraser = {
	readonly center: Point;
	readonly radius: number;
};

export type EraserControllerOptions = {
	readonly store: EditorStore;
	readonly nextId: IdGenerator;
};

/**
 * Erases along the path of one gesture.
 *
 * Every call that erases something applies its change to the document right
 * away, as part of one store gesture, so the static layer shows the result
 * while the eraser moves. Ending the gesture turns all of it into one history
 * entry; cancelling restores the document exactly. Fragments get their ids
 * when they are cut, so undo and redo bring back the same objects.
 *
 * The work of a call grows with the number of strokes near its path, not with
 * the number of calls, so a host should pass all points of a frame at once.
 */
export type EraserController = {
	/** Starts a gesture and erases under the first point. An active gesture is ended first. */
	begin(point: Point, settings: EraserSettings): void;
	/** Erases along the way from the last point through these points. */
	move(points: readonly Point[]): void;
	/** Commits the gesture. Returns whether the document changed. */
	end(): boolean;
	/** Restores the document as it was before the gesture. */
	cancel(): boolean;
	/** The eraser in use, or `undefined`. The same object until the next change. */
	getLive(): LiveEraser | undefined;
};

type ActiveGesture = {
	readonly settings: EraserSettings;
	live: LiveEraser;
};

function isUsable(point: Point): boolean {
	return Number.isFinite(point.x) && Number.isFinite(point.y);
}

export function createEraserController(
	options: EraserControllerOptions,
): EraserController {
	const { store, nextId } = options;
	let active: ActiveGesture | undefined;

	/** The store cancels a gesture when another edit starts; then this one is over too. */
	function current(): ActiveGesture | undefined {
		if (active !== undefined && !store.getSnapshot().gestureActive) {
			active = undefined;
		}
		return active;
	}

	function erase(gesture: ActiveGesture, path: readonly Point[]): void {
		const { mode, radius } = gesture.settings;
		const { document } = store.getSnapshot();
		const replacements = new Map<string, readonly DocumentElement[]>();
		for (const element of document.elements) {
			const result = eraseStroke(element, path, radius, mode, nextId);
			if (result !== undefined) replacements.set(element.id, result);
		}
		if (replacements.size > 0) {
			store.preview(replaceElementsCommand(document, replacements));
		}
	}

	function end(): boolean {
		const gesture = current();
		active = undefined;
		return gesture !== undefined && store.commitGesture();
	}

	return {
		begin(point, settings) {
			end();
			if (!isUsable(point) || !(settings.radius >= 0)) return;
			store.beginGesture();
			const gesture: ActiveGesture = {
				settings,
				live: { center: point, radius: settings.radius },
			};
			active = gesture;
			erase(gesture, [point]);
		},

		move(points) {
			const gesture = current();
			if (gesture === undefined) return;
			const path = [gesture.live.center, ...points.filter(isUsable)];
			const last = path.at(-1);
			if (path.length < 2 || last === undefined) return;
			gesture.live = { center: last, radius: gesture.settings.radius };
			erase(gesture, path);
		},

		end,

		cancel() {
			const gesture = current();
			active = undefined;
			return gesture !== undefined && store.cancelGesture();
		},

		getLive: () => current()?.live,
	};
}
