import { describe, expect, it } from 'vitest';
import type { KeyInput } from './shortcuts';
import { isApplePlatform, isTextEntry, shortcutFor } from './shortcuts';

function keys(key: string, modifiers: Partial<KeyInput> = {}): KeyInput {
	return {
		key,
		code: `Key${key.toUpperCase()}`,
		metaKey: false,
		ctrlKey: false,
		shiftKey: false,
		altKey: false,
		...modifiers,
	};
}

describe('shortcutFor', () => {
	it('uses ⌘Z and ⇧⌘Z on Apple platforms', () => {
		expect(shortcutFor(keys('z', { metaKey: true }), true)).toBe('undo');
		expect(
			shortcutFor(keys('Z', { metaKey: true, shiftKey: true }), true),
		).toBe('redo');
	});

	it('uses Ctrl+Z, Ctrl+Shift+Z and Ctrl+Y elsewhere', () => {
		expect(shortcutFor(keys('z', { ctrlKey: true }), false)).toBe('undo');
		expect(
			shortcutFor(keys('Z', { ctrlKey: true, shiftKey: true }), false),
		).toBe('redo');
		expect(shortcutFor(keys('y', { ctrlKey: true }), false)).toBe('redo');
	});

	it("ignores the other platform's modifier", () => {
		expect(shortcutFor(keys('z', { ctrlKey: true }), true)).toBeUndefined();
		expect(shortcutFor(keys('z', { metaKey: true }), false)).toBeUndefined();
		expect(shortcutFor(keys('y', { metaKey: true }), true)).toBeUndefined();
	});

	it('ignores plain keys and combinations with Alt or both modifiers', () => {
		expect(shortcutFor(keys('z'), true)).toBeUndefined();
		expect(
			shortcutFor(keys('z', { metaKey: true, altKey: true }), true),
		).toBeUndefined();
		expect(
			shortcutFor(keys('z', { metaKey: true, ctrlKey: true }), true),
		).toBeUndefined();
		expect(shortcutFor(keys('q', { metaKey: true }), true)).toBeUndefined();
	});

	it('follows the layout: Z on a German keyboard sits where Y is in the US', () => {
		const german = { ...keys('z', { metaKey: true }), code: 'KeyY' };

		expect(shortcutFor(german, true)).toBe('undo');
	});

	it('falls back to the physical key on layouts without Latin letters', () => {
		const cyrillic = { ...keys('я', { ctrlKey: true }), code: 'KeyZ' };

		expect(shortcutFor(cyrillic, false)).toBe('undo');
	});

	it('picks the pen with P, the eraser with E and the selection with S, on every platform', () => {
		for (const apple of [true, false]) {
			expect(shortcutFor(keys('p'), apple)).toBe('pen');
			expect(shortcutFor(keys('E'), apple)).toBe('eraser');
			expect(shortcutFor(keys('s'), apple)).toBe('select');
		}
	});

	it('toggles the info panel with I, but not together with a modifier', () => {
		expect(shortcutFor(keys('i'), true)).toBe('info');
		expect(shortcutFor(keys('i'), false)).toBe('info');
		expect(shortcutFor(keys('i', { metaKey: true }), true)).toBeUndefined();
		expect(shortcutFor(keys('i', { ctrlKey: true }), false)).toBeUndefined();
	});

	it('selects all with ⌘A on Apple platforms and Ctrl+A elsewhere', () => {
		expect(shortcutFor(keys('a', { metaKey: true }), true)).toBe('selectAll');
		expect(shortcutFor(keys('a', { ctrlKey: true }), false)).toBe('selectAll');
		expect(shortcutFor(keys('a', { ctrlKey: true }), true)).toBeUndefined();
		expect(
			shortcutFor(keys('a', { metaKey: true, shiftKey: true }), true),
		).toBeUndefined();
	});

	it('copies, cuts, pastes and duplicates with ⌘ or Ctrl, never with Shift', () => {
		expect(shortcutFor(keys('c', { metaKey: true }), true)).toBe('copy');
		expect(shortcutFor(keys('x', { ctrlKey: true }), false)).toBe('cut');
		expect(shortcutFor(keys('v', { metaKey: true }), true)).toBe('paste');
		expect(shortcutFor(keys('d', { ctrlKey: true }), false)).toBe('duplicate');
		expect(
			shortcutFor(keys('v', { metaKey: true, shiftKey: true }), true),
		).toBeUndefined();
		expect(shortcutFor(keys('c'), true)).toBeUndefined();
	});

	it('deselects with Escape and deletes the selection with Delete or Backspace', () => {
		const plain = (key: string) => ({ ...keys(key), code: key });
		expect(shortcutFor(plain('Escape'), true)).toBe('deselect');
		expect(shortcutFor(plain('Delete'), false)).toBe('deleteSelection');
		expect(shortcutFor(plain('Backspace'), true)).toBe('deleteSelection');
		expect(
			shortcutFor({ ...plain('Backspace'), metaKey: true }, true),
		).toBeUndefined();
	});

	it('zooms with ⌘+ and ⌘− and fits with ⌘0, with or without Shift', () => {
		expect(shortcutFor(keys('=', { code: 'Equal', metaKey: true }), true)).toBe(
			'zoomIn',
		);
		// On a German layout + is its own key; on a US layout it needs Shift.
		expect(
			shortcutFor(keys('+', { code: 'BracketRight', ctrlKey: true }), false),
		).toBe('zoomIn');
		expect(
			shortcutFor(
				keys('+', { code: 'Equal', metaKey: true, shiftKey: true }),
				true,
			),
		).toBe('zoomIn');
		expect(shortcutFor(keys('-', { code: 'Minus', metaKey: true }), true)).toBe(
			'zoomOut',
		);
		expect(
			shortcutFor(keys('0', { code: 'Digit0', ctrlKey: true }), false),
		).toBe('fit');
		expect(shortcutFor(keys('0', { code: 'Digit0' }), true)).toBeUndefined();
	});

	it('leaves P and E with any modifier to the browser', () => {
		for (const modifier of ['metaKey', 'ctrlKey', 'altKey', 'shiftKey']) {
			expect(
				shortcutFor(keys('e', { [modifier]: true }), true),
			).toBeUndefined();
			expect(
				shortcutFor(keys('p', { [modifier]: true }), false),
			).toBeUndefined();
		}
	});
});

describe('isApplePlatform', () => {
	it('recognizes Macs, iPads and iPhones', () => {
		expect(isApplePlatform('MacIntel')).toBe(true);
		expect(isApplePlatform('iPad')).toBe(true);
		expect(isApplePlatform('iPhone')).toBe(true);
		expect(isApplePlatform('Win32')).toBe(false);
		expect(isApplePlatform('Linux x86_64')).toBe(false);
	});
});

describe('isTextEntry', () => {
	it('treats text fields and editable content as text entry', () => {
		expect(isTextEntry({ tagName: 'INPUT', type: 'text' })).toBe(true);
		expect(isTextEntry({ tagName: 'INPUT', type: 'search' })).toBe(true);
		expect(isTextEntry({ tagName: 'TEXTAREA' })).toBe(true);
		expect(isTextEntry({ tagName: 'SELECT' })).toBe(true);
		expect(isTextEntry({ tagName: 'DIV', isContentEditable: true })).toBe(true);
	});

	it('leaves buttons, checkboxes and the page itself to the shortcuts', () => {
		expect(isTextEntry({ tagName: 'BUTTON' })).toBe(false);
		expect(isTextEntry({ tagName: 'INPUT', type: 'checkbox' })).toBe(false);
		expect(isTextEntry({ tagName: 'BODY' })).toBe(false);
		expect(isTextEntry(null)).toBe(false);
	});
});

describe('single-key shortcuts', () => {
	it('picks tools and panels with plain keys, ? included', () => {
		expect(shortcutFor(keys('p'), false)).toBe('pen');
		expect(shortcutFor(keys('i'), false)).toBe('info');
		expect(
			shortcutFor({ ...keys('?'), code: 'Slash', shiftKey: true }, false),
		).toBe('shortcuts');
	});

	it('ignores them when switched off, and keeps the keys that are not characters', () => {
		for (const key of ['p', 'e', 's', 'i']) {
			expect(shortcutFor(keys(key), false, false)).toBeUndefined();
		}
		expect(
			shortcutFor(
				{ ...keys('?'), code: 'Slash', shiftKey: true },
				false,
				false,
			),
		).toBeUndefined();
		expect(shortcutFor(keys('Escape'), false, false)).toBe('deselect');
		expect(shortcutFor(keys('Delete'), false, false)).toBe('deleteSelection');
		expect(shortcutFor(keys('z', { ctrlKey: true }), false, false)).toBe(
			'undo',
		);
	});
});
