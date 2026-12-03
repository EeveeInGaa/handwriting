import type { EditorStore, PenController } from '@handwriting/core';
import { useEffect } from 'react';
import type { ClearedHint } from './cleared-hint';
import { CanvasActions } from './components/CanvasActions';
import { DrawingSurface } from './components/DrawingSurface';
import type { EditorActions } from './editor-actions';
import { attachShortcuts } from './input/shortcuts';
import { strings } from './strings';

type AppProps = {
	readonly store: EditorStore;
	readonly pen: PenController;
	readonly actions: EditorActions;
	readonly hint: ClearedHint;
	/** Whether the platform uses ⌘ for shortcuts. */
	readonly apple: boolean;
};

/**
 * The app shell: one square sheet of paper, centered and scaled to fit the
 * window, between two side columns of equal width. Canvas actions sit on the
 * right; the tools will fill the left column.
 */
export function App({ store, pen, actions, hint, apple }: AppProps) {
	useEffect(() => attachShortcuts(window, actions, apple), [actions, apple]);

	return (
		<main className="flex h-dvh w-dvw bg-surface">
			<h1 className="sr-only">{strings.appName}</h1>
			<div className="w-16 shrink-0" />
			<div className="canvas-frame min-w-0 flex-1 py-4">
				<DrawingSurface store={store} pen={pen} actions={actions} />
			</div>
			<div className="grid w-16 shrink-0 place-items-center">
				<CanvasActions
					store={store}
					actions={actions}
					hint={hint}
					apple={apple}
				/>
			</div>
		</main>
	);
}
