import type { Bounds, Point } from './geometry/types';
import { CANVAS_SIZE } from './model';

/**
 * Which part of the canvas the paper shows. At zoom 1 it shows the whole
 * canvas; at zoom 2 a quarter of it, twice as large. `x` and `y` are the
 * document point in the top left corner. The view is not part of the
 * document: it is neither stored nor undone.
 */
export type CanvasView = {
	readonly zoom: number;
	readonly x: number;
	readonly y: number;
};

/** The whole canvas, scaled to fit the paper. */
export const FIT_VIEW: CanvasView = { zoom: 1, x: 0, y: 0 };

/**
 * The view never shows less than the whole paper filled with canvas, so the
 * smallest zoom is the one that fits.
 */
export const MIN_ZOOM = 1;
/** At the largest zoom the paper shows 128 × 128 units, enough for fine handwriting. */
export const MAX_ZOOM = 8;

function clamp(value: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, value));
}

/**
 * Keeps the zoom between fit and the largest zoom, and the view on the
 * canvas, so the paper never shows anything beyond its edge.
 */
export function clampView(view: CanvasView): CanvasView {
	const zoom = clamp(
		Number.isFinite(view.zoom) ? view.zoom : MIN_ZOOM,
		MIN_ZOOM,
		MAX_ZOOM,
	);
	const room = CANVAS_SIZE - CANVAS_SIZE / zoom;
	return {
		zoom,
		x: clamp(Number.isFinite(view.x) ? view.x : 0, 0, room),
		y: clamp(Number.isFinite(view.y) ? view.y : 0, 0, room),
	};
}

/** The part of the canvas the view shows, in document units. */
export function visibleBounds(view: CanvasView): Bounds {
	const side = CANVAS_SIZE / view.zoom;
	return {
		minX: view.x,
		minY: view.y,
		maxX: view.x + side,
		maxY: view.y + side,
	};
}

/**
 * Zooms by `factor` and keeps `focus` (a document point, for example under
 * the fingers or the cursor) where it is on the paper, as far as the edges
 * of the canvas allow.
 */
export function zoomAround(
	view: CanvasView,
	focus: Point,
	factor: number,
): CanvasView {
	const zoom = clamp(view.zoom * factor, MIN_ZOOM, MAX_ZOOM);
	const keep = view.zoom / zoom;
	return clampView({
		zoom,
		x: focus.x - (focus.x - view.x) * keep,
		y: focus.y - (focus.y - view.y) * keep,
	});
}

/**
 * Moves the content by `delta` document units: a positive `x` moves it to
 * the right, so the view shows more of the left.
 */
export function panBy(view: CanvasView, delta: Point): CanvasView {
	return clampView({ ...view, x: view.x - delta.x, y: view.y - delta.y });
}

/** Whether the view shows the whole canvas. */
export function isFit(view: CanvasView): boolean {
	return view.zoom === FIT_VIEW.zoom && view.x === 0 && view.y === 0;
}

/**
 * Holds the current view. Read with `subscribe` and `getSnapshot`, like the
 * editor store; a new view is always a new object, an unchanged one is not.
 */
export type ViewStore = {
	getSnapshot(): CanvasView;
	/** Sets the view, clamped to the canvas. Notifies only when it changed. */
	set(view: CanvasView): void;
	/** Calls the listener after every change. Returns a function that unsubscribes. */
	subscribe(listener: () => void): () => void;
};

export function createViewStore(initial: CanvasView = FIT_VIEW): ViewStore {
	let current = clampView(initial);
	const listeners = new Set<() => void>();

	return {
		getSnapshot: () => current,
		set(view) {
			const next = clampView(view);
			if (
				next.zoom === current.zoom &&
				next.x === current.x &&
				next.y === current.y
			) {
				return;
			}
			current = next;
			// A copy, so listeners may subscribe or unsubscribe while being notified.
			for (const listener of [...listeners]) listener();
		},
		subscribe(listener) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
	};
}
