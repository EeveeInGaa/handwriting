import { strings } from './strings';

/** The app shell: one square sheet of paper, centered and scaled to fit the window. */
export function App() {
	return (
		<main className="canvas-frame h-dvh w-dvw bg-surface p-4">
			<h1 className="sr-only">{strings.appName}</h1>
			<div className="canvas-square bg-paper shadow-md ring-1 ring-edge" />
		</main>
	);
}
