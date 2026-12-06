import type { Tool } from '../preferences';

export type ShortcutAction =
	| 'undo'
	| 'redo'
	| 'selectAll'
	| 'deselect'
	| 'deleteSelection'
	| 'copy'
	| 'cut'
	| 'paste'
	| 'duplicate'
	| 'zoomIn'
	| 'zoomOut'
	| 'fit'
	| 'info'
	| 'shortcuts'
	| Tool;

/** Single letters that pick a tool or toggle the info panel, without any modifier. */
const PLAIN_KEYS: Readonly<Record<string, ShortcutAction>> = {
	p: 'pen',
	e: 'eraser',
	s: 'select',
	i: 'info',
};

/** `?` needs Shift on most layouts, so it is matched by the character it types. */
const HELP_KEY = '?';

/** Letters that act on the selection together with ⌘ or Ctrl, without Shift. */
const CLIPBOARD_KEYS: Readonly<Record<string, ShortcutAction>> = {
	a: 'selectAll',
	c: 'copy',
	x: 'cut',
	v: 'paste',
	d: 'duplicate',
};

/** Keys without a modifier that act on the selection. */
const SELECTION_KEYS: Readonly<Record<string, ShortcutAction>> = {
	Escape: 'deselect',
	Delete: 'deleteSelection',
	Backspace: 'deleteSelection',
};

/**
 * Keys that zoom together with ⌘ or Ctrl, by the character they type and,
 * for layouts that put it elsewhere, by the physical key. Shift is allowed:
 * on many layouts + needs it.
 */
const ZOOM_KEYS: Readonly<Record<string, ShortcutAction>> = {
	'=': 'zoomIn',
	'+': 'zoomIn',
	'-': 'zoomOut',
	'0': 'fit',
};
const ZOOM_CODES: Readonly<Record<string, ShortcutAction>> = {
	Equal: 'zoomIn',
	NumpadAdd: 'zoomIn',
	Minus: 'zoomOut',
	NumpadSubtract: 'zoomOut',
	Digit0: 'fit',
	Numpad0: 'fit',
};

/** The fields of a `KeyboardEvent` that decide a shortcut. */
export type KeyInput = {
	readonly key: string;
	readonly code: string;
	readonly metaKey: boolean;
	readonly ctrlKey: boolean;
	readonly shiftKey: boolean;
	readonly altKey: boolean;
};

/** Macs, iPads and iPhones use ⌘ for shortcuts; every other platform uses Ctrl. */
export function isApplePlatform(platform: string): boolean {
	return /Mac|iPhone|iPad|iPod/.test(platform);
}

/**
 * The letter a key types. `key` follows the keyboard layout, so Z is found on a
 * German layout too. Layouts without Latin letters fall back to the physical key.
 */
function letterOf(input: KeyInput): string | undefined {
	const key = input.key.toLowerCase();
	if (/^[a-z]$/.test(key)) return key;
	return /^Key[A-Z]$/.test(input.code)
		? input.code.slice(3).toLowerCase()
		: undefined;
}

/**
 * ⌘Z / ⇧⌘Z on Apple platforms. Ctrl+Z, Ctrl+Shift+Z and Ctrl+Y elsewhere,
 * where Ctrl+Y is the usual redo key. ⌘A / Ctrl+A selects everything; C, X,
 * V and D with the same modifier copy, cut, paste and duplicate. Only
 * the platform's own modifier counts, and Alt never does. P, E and S without
 * any modifier pick the pen, the eraser and the selection tool, I toggles
 * the info panel and ? the list of shortcuts; with `singleKeys` off these
 * single keys do nothing. Escape
 * deselects, Delete and Backspace delete the selection. ⌘+ / ⌘− zoom in and
 * out, ⌘0 fits the page (Ctrl elsewhere), in place of the browser's zoom.
 */
export function shortcutFor(
	input: KeyInput,
	apple: boolean,
	singleKeys = true,
): ShortcutAction | undefined {
	const letter = letterOf(input);
	if (!input.metaKey && !input.ctrlKey && !input.altKey) {
		if (input.key === HELP_KEY) return singleKeys ? 'shortcuts' : undefined;
		if (!input.shiftKey) {
			const action = SELECTION_KEYS[input.key];
			if (action !== undefined) return action;
			return letter === undefined || !singleKeys
				? undefined
				: PLAIN_KEYS[letter];
		}
	}

	const modifier = apple
		? input.metaKey && !input.ctrlKey
		: input.ctrlKey && !input.metaKey;
	if (!modifier || input.altKey) return undefined;

	const zoom = ZOOM_KEYS[input.key] ?? ZOOM_CODES[input.code];
	if (zoom !== undefined) return zoom;

	if (letter === 'z') return input.shiftKey ? 'redo' : 'undo';
	if (input.shiftKey || letter === undefined) return undefined;
	if (letter === 'y' && !apple) return 'redo';
	return CLIPBOARD_KEYS[letter];
}

const TEXT_INPUT_TYPES = new Set([
	'text',
	'search',
	'email',
	'url',
	'tel',
	'password',
	'number',
]);

/** The fields of an event target that tell whether it accepts typed text. */
export type KeyTarget = {
	readonly tagName?: string;
	readonly type?: string;
	readonly isContentEditable?: boolean;
};

/** Text fields keep their own undo, so the canvas shortcuts stay out of them. */
export function isTextEntry(target: KeyTarget | null): boolean {
	if (target === null) return false;
	if (target.isContentEditable === true) return true;
	switch (target.tagName) {
		case 'TEXTAREA':
		case 'SELECT':
			return true;
		case 'INPUT':
			return TEXT_INPUT_TYPES.has(target.type ?? 'text');
		default:
			return false;
	}
}

/**
 * Listens for the shortcuts on `target` and passes each one to `run`. A held
 * key repeats the action, as in native apps. Returns a function that stops
 * listening.
 */
export function attachShortcuts(
	target: Window,
	run: (action: ShortcutAction) => void,
	apple: boolean,
	/** Whether single keys count at the moment of the key press. */
	singleKeys: () => boolean = () => true,
): () => void {
	function onKeyDown(event: KeyboardEvent): void {
		if (event.defaultPrevented || event.isComposing) return;
		if (event.target instanceof Element && isTextEntry(event.target)) return;
		const action = shortcutFor(event, apple, singleKeys());
		if (action === undefined) return;
		// Escape closes an open panel first; the browser does that only when
		// the event is not cancelled, and the selection stays.
		if (
			action === 'deselect' &&
			target.document.querySelector(':popover-open') !== null
		) {
			return;
		}
		// Handled even while drawing, when the action itself does nothing, so
		// the browser never runs its own undo.
		event.preventDefault();
		run(action);
	}

	target.addEventListener('keydown', onKeyDown);
	return () => target.removeEventListener('keydown', onKeyDown);
}
