import type { EditorStore, PenController } from '@handwriting/core';
import { DrawingSurface } from './components/drawing-surface';
import { strings } from './strings';

type AppProps = {
	readonly store: EditorStore;
	readonly pen: PenController;
};

/** The app shell: one square sheet of paper, centered and scaled to fit the window. */
export function App({ store, pen }: AppProps) {
	return (
		<main className="canvas-frame h-dvh w-dvw bg-surface p-4">
			<h1 className="sr-only">{strings.appName}</h1>
			<DrawingSurface store={store} pen={pen} />
		</main>
	);
}
