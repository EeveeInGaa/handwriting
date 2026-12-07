import type { EditorStore, InkDocument, Timers } from '@handwriting/core';

/** How long the notice stays, in milliseconds. */
export const PAGE_FULL_DURATION = 5000;

/**
 * The short "page full" notice after copies did not fit, as an external store
 * for `useSyncExternalStore`. The snapshot is whether it is visible. Listeners
 * also hear of a repeated refusal, so it can be announced again.
 */
export type PageFullNotice = {
	getSnapshot(): boolean;
	subscribe(listener: () => void): () => void;
	show(): void;
};

export type PageFullNoticeOptions = {
	readonly store: EditorStore;
	readonly timers: Timers;
	readonly duration?: number;
};

export function createPageFullNotice(
	options: PageFullNoticeOptions,
): PageFullNotice {
	const { store, timers } = options;
	const duration = options.duration ?? PAGE_FULL_DURATION;
	const listeners = new Set<() => void>();
	let shownFor: InkDocument | undefined;
	let timer: number | undefined;

	function notify(): void {
		for (const listener of [...listeners]) listener();
	}

	function hide(): void {
		if (timer !== undefined) timers.clearTimeout(timer);
		timer = undefined;
		if (shownFor === undefined) return;
		shownFor = undefined;
		notify();
	}

	// The notice lives as long as the app, so it never unsubscribes. A changed
	// page may have room again.
	store.subscribe(() => {
		if (store.getSnapshot().document !== shownFor) hide();
	});

	return {
		getSnapshot: () => shownFor !== undefined,

		subscribe(listener) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},

		show() {
			if (timer !== undefined) timers.clearTimeout(timer);
			timer = timers.setTimeout(hide, duration);
			shownFor = store.getSnapshot().document;
			notify();
		},
	};
}
