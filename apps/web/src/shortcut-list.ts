import { strings } from './strings';

/** One way to trigger an action: the keys to press together, each shown as a key cap. */
export type KeyCombo = readonly string[];

export type ShortcutEntry = {
	readonly name: string;
	/** Alternatives, for example Ctrl+Shift+Z and Ctrl+Y. */
	readonly combos: readonly KeyCombo[];
};

export type ShortcutGroup = {
	readonly title: string;
	readonly entries: readonly ShortcutEntry[];
};

/**
 * Every shortcut of the app, as the panel lists it. Written out here, next to
 * `shortcutFor`, because a list built from the key table could not say which
 * words belong to which key; the test compares both, so they cannot drift apart.
 */
export function shortcutGroups(apple: boolean): readonly ShortcutGroup[] {
	const mod = apple ? '⌘' : 'Ctrl';
	const shift = apple ? '⇧' : 'Shift';
	const names = strings.shortcutNames;
	const keys = strings.toolKeys;
	const entry = (name: string, ...combos: KeyCombo[]): ShortcutEntry => ({
		name,
		combos,
	});

	return [
		{
			title: strings.shortcutGroupTools,
			entries: [
				entry(names.pen, [keys.pen]),
				entry(names.eraser, [keys.eraser]),
				entry(names.select, [keys.select]),
			],
		},
		{
			title: strings.shortcutGroupEdit,
			entries: [
				entry(names.undo, [mod, 'Z']),
				apple
					? entry(names.redo, [shift, mod, 'Z'])
					: entry(names.redo, [mod, shift, 'Z'], [mod, 'Y']),
				entry(names.selectAll, [mod, 'A']),
				entry(names.deselect, ['Esc']),
				entry(names.duplicate, [mod, 'D']),
				entry(names.copy, [mod, 'C']),
				entry(names.cut, [mod, 'X']),
				entry(names.paste, [mod, 'V']),
				entry(names.deleteSelection, ['Delete'], ['Backspace']),
			],
		},
		{
			title: strings.shortcutGroupView,
			entries: [
				entry(names.zoomIn, [mod, '+']),
				entry(names.zoomOut, [mod, '−']),
				entry(names.fit, [mod, '0']),
				entry(names.info, [strings.infoKey]),
				entry(names.shortcuts, [strings.shortcutsKey]),
			],
		},
	];
}

/** The gestures that need no keyboard, as plain sentences. */
export function touchHints(): readonly string[] {
	const names = strings.touchNames;
	return [names.undo, names.redo, names.pinch, names.wheel, names.scroll];
}
