import type { EditorStore, Timers } from '@handwriting/core';
import { serializeDocument } from '@handwriting/core';

export type DocumentSize = {
	/** Switches measuring on or off. Off, it holds no subscription and no timer. */
	setEnabled(enabled: boolean): void;
	subscribe(listener: () => void): () => void;
	/** Length in bytes of the document as compact JSON, or `undefined` while unknown. */
	getSnapshot(): number | undefined;
};

/** Waits for the document to rest, so a burst of edits is measured once. */
const SETTLE_MS = 300;

/**
 * The size of the serialized document. Writing it validates and serializes the
 * whole document, which is far more than a frame may spend, so it runs only
 * while measuring is on, after the document has been still for a moment, and
 * never while a gesture is in progress (its previews would make it run per frame).
 */
export function createDocumentSize({
	store,
	timers,
}: {
	readonly store: EditorStore;
	readonly timers: Timers;
}): DocumentSize {
	const listeners = new Set<() => void>();
	let size: number | undefined;
	let unsubscribe: (() => void) | undefined;
	let timer: number | undefined;

	function measure(): void {
		timer = undefined;
		const result = serializeDocument(store.getSnapshot().document);
		const next = result.ok ? result.json.length : undefined;
		if (next === size) return;
		size = next;
		for (const listener of listeners) listener();
	}

	function schedule(): void {
		if (timer !== undefined) timers.clearTimeout(timer);
		timer = timers.setTimeout(measure, SETTLE_MS);
	}

	return {
		setEnabled(enabled) {
			if (enabled === (unsubscribe !== undefined)) return;
			if (enabled) {
				measure();
				let seen = store.getSnapshot().document;
				unsubscribe = store.subscribe(() => {
					const snapshot = store.getSnapshot();
					if (snapshot.gestureActive || snapshot.document === seen) return;
					seen = snapshot.document;
					schedule();
				});
				return;
			}
			unsubscribe?.();
			unsubscribe = undefined;
			if (timer !== undefined) timers.clearTimeout(timer);
			timer = undefined;
			size = undefined;
			for (const listener of listeners) listener();
		},
		subscribe(listener) {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		getSnapshot: () => size,
	};
}
