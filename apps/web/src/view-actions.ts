import type { ViewStore } from '@handwriting/core';
import { FIT_VIEW, visibleBounds, zoomAround } from '@handwriting/core';

/** Zoom per press of ⌘+ or ⌘−: from fit to the largest zoom in three steps. */
export const ZOOM_STEP = 2;

/** Zooming from the keyboard and fitting the page, for shortcuts and buttons. */
export type ViewActions = {
	/** Zooms in around the middle of what the paper shows. */
	zoomIn(): void;
	zoomOut(): void;
	/** Shows the whole canvas again. */
	fit(): void;
};

export type ViewActionsOptions = {
	readonly view: ViewStore;
	/**
	 * Whether a gesture is in progress. Its samples are mapped with the view of
	 * its start, so the view stays as it is until the gesture ends.
	 */
	readonly busy: () => boolean;
};

export function createViewActions(options: ViewActionsOptions): ViewActions {
	const { view, busy } = options;

	function zoomBy(factor: number): void {
		if (busy()) return;
		const current = view.getSnapshot();
		const { minX, minY, maxX, maxY } = visibleBounds(current);
		view.set(
			zoomAround(
				current,
				{ x: (minX + maxX) / 2, y: (minY + maxY) / 2 },
				factor,
			),
		);
	}

	return {
		zoomIn: () => zoomBy(ZOOM_STEP),
		zoomOut: () => zoomBy(1 / ZOOM_STEP),
		fit() {
			if (!busy()) view.set(FIT_VIEW);
		},
	};
}
