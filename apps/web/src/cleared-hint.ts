import type { EditorStore, InkDocument } from '@handwriting/core';

/** Timer functions, injected so tests run without real time. */
export type Timers = {
	setTimeout(callback: () => void, delay: number): number;
	clearTimeout(handle: number): void;
};

/** How long the hint stays, in milliseconds. */
export const CLEARED_HINT_DURATION = 5000;

/**
 * The short "Cleared · Undo" hint after clearing the canvas, as an external
 * store for `useSyncExternalStore`. The snapshot is whether it is visible.
 *
 * Its Undo must only ever undo the clear. The hint therefore disappears as soon
 * as the document changes in any other way: a new stroke, or undo by shortcut.
 */
export type ClearedHint = {
	getSnapshot(): boolean;
	subscribe(listener: () => void): () => void;
	/** Shows the hint for the document as it is right after a clear. */
	show(): void;
	hide(): void;
	/** Stops the countdown while the pointer is over the hint or it has focus. */
	pause(): void;
	/** Restarts the full countdown once nothing holds the hint any more. */
	resume(): void;
};

export type ClearedHintOptions = {
	readonly store: EditorStore;
	readonly timers: Timers;
	readonly duration?: number;
};

export function createClearedHint(options: ClearedHintOptions): ClearedHint {
	const { store, timers } = options;
	const duration = options.duration ?? CLEARED_HINT_DURATION;
	const listeners = new Set<() => void>();
	let visible = false;
	let clearedDocument: InkDocument | undefined;
	let timer: number | undefined;
	// Hover and focus can hold the hint at the same time.
	let holds = 0;

	function setVisible(next: boolean): void {
		if (visible === next) return;
		visible = next;
		for (const listener of [...listeners]) listener();
	}

	function stopTimer(): void {
		if (timer === undefined) return;
		timers.clearTimeout(timer);
		timer = undefined;
	}

	function startTimer(): void {
		stopTimer();
		timer = timers.setTimeout(hide, duration);
	}

	function hide(): void {
		stopTimer();
		clearedDocument = undefined;
		// A hidden hint receives no leave or blur events that would release it.
		holds = 0;
		setVisible(false);
	}

	// The hint lives as long as the app, so it never unsubscribes.
	store.subscribe(() => {
		if (visible && store.getSnapshot().document !== clearedDocument) hide();
	});

	return {
		getSnapshot: () => visible,

		subscribe(listener) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},

		show() {
			clearedDocument = store.getSnapshot().document;
			holds = 0;
			startTimer();
			setVisible(true);
		},

		hide,

		pause() {
			if (!visible) return;
			holds += 1;
			stopTimer();
		},

		resume() {
			if (!visible || holds === 0) return;
			holds -= 1;
			if (holds === 0) startTimer();
		},
	};
}
