import { describe, expect, it } from 'vitest';
import type { KeyInput, ShortcutAction } from './input/shortcuts';
import { shortcutFor } from './input/shortcuts';
import { shortcutGroups } from './shortcut-list';
import { strings } from './strings';

const MODIFIERS = ['⌘', 'Ctrl', '⇧', 'Shift'];
const KEY_NAMES: Readonly<Record<string, string>> = { Esc: 'Escape', '−': '-' };

/** Presses the keys of a combo the way a browser reports them. */
function press(
	combo: readonly string[],
	apple: boolean,
): ShortcutAction | undefined {
	const part = combo.find((candidate) => !MODIFIERS.includes(candidate)) ?? '';
	const key = KEY_NAMES[part] ?? part;
	const shiftKey = combo.includes('Shift') || combo.includes('⇧');
	const input: KeyInput = {
		key:
			key.length > 1 ? key : shiftKey ? key.toUpperCase() : key.toLowerCase(),
		code: /^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : '',
		metaKey: apple && combo.includes('⌘'),
		ctrlKey: !apple && combo.includes('Ctrl'),
		shiftKey,
		altKey: false,
	};
	return shortcutFor(input, apple);
}

const NAME_TO_ACTION: Readonly<Record<string, ShortcutAction>> = {
	[strings.shortcutNames.pen]: 'pen',
	[strings.shortcutNames.eraser]: 'eraser',
	[strings.shortcutNames.select]: 'select',
	[strings.shortcutNames.undo]: 'undo',
	[strings.shortcutNames.redo]: 'redo',
	[strings.shortcutNames.selectAll]: 'selectAll',
	[strings.shortcutNames.deselect]: 'deselect',
	[strings.shortcutNames.duplicate]: 'duplicate',
	[strings.shortcutNames.copy]: 'copy',
	[strings.shortcutNames.cut]: 'cut',
	[strings.shortcutNames.paste]: 'paste',
	[strings.shortcutNames.deleteSelection]: 'deleteSelection',
	[strings.shortcutNames.zoomIn]: 'zoomIn',
	[strings.shortcutNames.zoomOut]: 'zoomOut',
	[strings.shortcutNames.fit]: 'fit',
	[strings.shortcutNames.info]: 'info',
	[strings.shortcutNames.shortcuts]: 'shortcuts',
};

describe('shortcutGroups', () => {
	for (const apple of [true, false]) {
		it(`lists only keys that trigger the named action (${apple ? 'Apple' : 'other'})`, () => {
			for (const group of shortcutGroups(apple)) {
				for (const { name, combos } of group.entries) {
					const expected = NAME_TO_ACTION[name];
					expect(expected, name).toBeDefined();
					for (const combo of combos) {
						expect(press(combo, apple), `${name}: ${combo.join('+')}`).toBe(
							expected,
						);
					}
				}
			}
		});
	}

	it('lists every action that has a shortcut exactly once', () => {
		const listed = shortcutGroups(false)
			.flatMap((group) => group.entries)
			.map((entry) => NAME_TO_ACTION[entry.name]);
		expect(new Set(listed).size).toBe(listed.length);
		expect(listed).toHaveLength(Object.keys(NAME_TO_ACTION).length);
	});

	it('uses the platform modifier', () => {
		const undo = (apple: boolean) =>
			shortcutGroups(apple)[1]?.entries.find(
				(entry) => entry.name === strings.shortcutNames.undo,
			)?.combos;
		expect(undo(true)).toEqual([['⌘', 'Z']]);
		expect(undo(false)).toEqual([['Ctrl', 'Z']]);
	});
});
