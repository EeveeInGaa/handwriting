import './theme.css';
import { createEditorStore, createPenController } from '@handwriting/core';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { createClearedHint } from './cleared-hint';
import { createEditorActions } from './editor-actions';
import { isApplePlatform } from './input/shortcuts';

/**
 * Random UUID v4. `crypto.randomUUID` exists only in secure contexts, so a page
 * opened over plain http (a tablet testing the dev server in the local network)
 * builds the same format from `crypto.getRandomValues`.
 */
function nextId(): string {
	if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
	const hex = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
		byte.toString(16).padStart(2, '0'),
	).join('');
	const variant = ((Number.parseInt(hex.charAt(16), 16) & 0x3) | 0x8).toString(
		16,
	);
	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

const store = createEditorStore({ clock: { now: () => Date.now() } });
const pen = createPenController({ store, nextId });
const hint = createClearedHint({
	store,
	timers: {
		setTimeout: (callback, delay) => window.setTimeout(callback, delay),
		clearTimeout: (handle) => window.clearTimeout(handle),
	},
});
const actions = createEditorActions({ store, pen, onCleared: hint.show });
const apple = isApplePlatform(navigator.platform);

const container = document.getElementById('root');
if (container === null) {
	throw new Error('The page has no #root element to render into.');
}

createRoot(container).render(
	<StrictMode>
		<App store={store} pen={pen} actions={actions} hint={hint} apple={apple} />
	</StrictMode>,
);
