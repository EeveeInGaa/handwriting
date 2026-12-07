import './theme.css';
import type { Timers } from '@handwriting/core';
import {
	createEditorStore,
	createEraserController,
	createPenController,
	createSelectionController,
	createViewStore,
} from '@handwriting/core';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { createAnnouncer } from './announcer';
import { createClearedHint } from './cleared-hint';
import { createDocumentSize } from './document-size';
import { createEditorActions } from './editor-actions';
import { createFingerTapDetector } from './input/finger-taps';
import { isApplePlatform } from './input/shortcuts';
import { createPageFullNotice } from './page-full-notice';
import { readPaperPalette } from './paper-presets';
import { readPalette } from './pen-presets';
import { createPerfMeter } from './perf-meter';
import { loadPreferences, savePreferences } from './preferences';
import { createPreferencesStore } from './preferences-store';
import { createViewActions } from './view-actions';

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

/** Even reading `localStorage` throws when the browser blocks storage. */
function browserStorage(): Storage | undefined {
	try {
		return window.localStorage;
	} catch {
		return undefined;
	}
}

function readToken(name: string): string {
	return getComputedStyle(document.documentElement).getPropertyValue(name);
}

const timers: Timers = {
	setTimeout: (callback, delay) => window.setTimeout(callback, delay),
	clearTimeout: (handle) => window.clearTimeout(handle),
};
const store = createEditorStore({ clock: { now: () => Date.now() } });
const pen = createPenController({ store, nextId, timers });
const eraser = createEraserController({ store, nextId });
const pageFull = createPageFullNotice({ store, timers });
const selection = createSelectionController({
	store,
	nextId,
	onPageFull: pageFull.show,
});
/** Whether a stroke, an erasing movement or a selection gesture is in progress. */
const busy = (): boolean =>
	pen.getLive() !== undefined ||
	eraser.getLive() !== undefined ||
	selection.isActive();
const meter = createPerfMeter({
	clock: { now: () => performance.now() },
	timers,
});
const documentSize = createDocumentSize({ store, timers });
const hint = createClearedHint({ store, timers });
const palette = readPalette(readToken);
const paperPalette = readPaperPalette(readToken);
const storage = browserStorage();
const preferences = createPreferencesStore({
	initial: loadPreferences(storage, palette),
	save: (current) => savePreferences(storage, current),
	busy,
	timers,
});
// The view starts fitted on every visit; it is not part of the document.
const view = createViewStore();
const announcer = createAnnouncer({
	store,
	selection,
	preferences,
	view,
	pageFull,
	timers,
});
const actions = createEditorActions({
	store,
	selection,
	busy,
	onCleared: hint.show,
	because: announcer.because,
});

// The selection belongs to the selection tool: picking another tool drops it,
// so its frame never shows next to a pen tip.
preferences.subscribe(() => {
	if (preferences.getSnapshot().tool !== 'select') selection.deselect();
});
const viewActions = createViewActions({ view, busy });
const apple = isApplePlatform(navigator.platform);
const taps = createFingerTapDetector();

const container = document.getElementById('root');
if (container === null) {
	throw new Error('The page has no #root element to render into.');
}

createRoot(container).render(
	<StrictMode>
		<App
			store={store}
			pen={pen}
			eraser={eraser}
			selection={selection}
			actions={actions}
			view={view}
			viewActions={viewActions}
			hint={hint}
			pageFull={pageFull}
			announcer={announcer}
			taps={taps}
			preferences={preferences}
			palette={palette}
			paperPalette={paperPalette}
			meter={meter}
			documentSize={documentSize}
			apple={apple}
		/>
	</StrictMode>,
);
