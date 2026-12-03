import type { EditorSnapshot, EditorStore } from '@handwriting/core';
import { useSyncExternalStore } from 'react';

/**
 * Reads one slice of the editor state and re-renders only when that slice
 * changes. The selector must return a primitive (or an object that is already
 * part of the snapshot), because React compares results with `Object.is`; a
 * new object on every call would re-render forever.
 */
export function useEditorState<T>(
	store: EditorStore,
	select: (snapshot: EditorSnapshot) => T,
): T {
	return useSyncExternalStore(store.subscribe, () =>
		select(store.getSnapshot()),
	);
}
