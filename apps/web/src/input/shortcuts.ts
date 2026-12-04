import type { Tool } from '../preferences';

export type ShortcutAction = 'undo' | 'redo' | Tool;

/** Single letters that pick a tool, without any modifier. */
const TOOL_KEYS: Readonly<Record<string, Tool>> = { p: 'pen', e: 'eraser' };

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
 * where Ctrl+Y is the usual redo key. Only the platform's own modifier counts,
 * and Alt never does. P and E without any modifier pick the pen and the eraser.
 */
export function shortcutFor(
	input: KeyInput,
	apple: boolean,
): ShortcutAction | undefined {
	const letter = letterOf(input);
	if (
		!input.metaKey &&
		!input.ctrlKey &&
		!input.altKey &&
		!input.shiftKey &&
		letter !== undefined
	) {
		return TOOL_KEYS[letter];
	}

	const modifier = apple
		? input.metaKey && !input.ctrlKey
		: input.ctrlKey && !input.metaKey;
	if (!modifier || input.altKey) return undefined;

	if (letter === 'z') return input.shiftKey ? 'redo' : 'undo';
	if (letter === 'y' && !apple && !input.shiftKey) return 'redo';
	return undefined;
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
): () => void {
	function onKeyDown(event: KeyboardEvent): void {
		if (event.defaultPrevented || event.isComposing) return;
		if (event.target instanceof Element && isTextEntry(event.target)) return;
		const action = shortcutFor(event, apple);
		if (action === undefined) return;
		// Handled even while drawing, when the action itself does nothing, so
		// the browser never runs its own undo.
		event.preventDefault();
		run(action);
	}

	target.addEventListener('keydown', onKeyDown);
	return () => target.removeEventListener('keydown', onKeyDown);
}
