import { describe, expect, it } from 'vitest';
import type { Palette } from './pen-presets';
import type { Preferences, PreferencesStorage } from './preferences';
import {
	defaultPreferences,
	loadPreferences,
	MAX_PREFERENCES_LENGTH,
	PREFERENCES_KEY,
	parsePreferences,
	savePreferences,
	serializePreferences,
	showsPenOnlySwitch,
} from './preferences';

const palette: Palette = [
	{ id: 'graphite', color: '#1f1f24' },
	{ id: 'red', color: '#d03119' },
];

const chosen: Preferences = {
	tool: 'pen',
	pen: { color: '#d03119', width: 14, opacity: 0.5, smoothing: 0.7 },
	eraser: { mode: 'partial', size: 64 },
	selection: { shape: 'rectangle' },
	penOnly: 'off',
	hand: 'left',
	singleKeys: false,
};

function memoryStorage(initial?: string): PreferencesStorage & {
	readonly items: Map<string, string>;
} {
	const items = new Map<string, string>();
	if (initial !== undefined) items.set(PREFERENCES_KEY, initial);
	return {
		items,
		getItem: (key) => items.get(key) ?? null,
		setItem: (key, value) => {
			items.set(key, value);
		},
	};
}

describe('parsePreferences', () => {
	it('reads back what was serialized', () => {
		expect(parsePreferences(serializePreferences(chosen), palette)).toEqual(
			chosen,
		);
	});

	it('gives the defaults for missing, corrupt, oversized or foreign data', () => {
		const defaults = defaultPreferences(palette);

		expect(parsePreferences(null, palette)).toEqual(defaults);
		expect(parsePreferences('{not json', palette)).toEqual(defaults);
		expect(parsePreferences('[]', palette)).toEqual(defaults);
		expect(parsePreferences('null', palette)).toEqual(defaults);
		expect(
			parsePreferences(JSON.stringify({ version: 2, penOnly: 'on' }), palette),
		).toEqual(defaults);
		expect(
			parsePreferences(' '.repeat(MAX_PREFERENCES_LENGTH + 1), palette),
		).toEqual(defaults);
	});

	it('replaces only the fields that are not offered values', () => {
		const text = JSON.stringify({
			version: 1,
			pen: { color: '#123456', width: 5, opacity: 0.5, smoothing: '0.4' },
			eraser: { mode: 'pixel', size: 32 },
			selection: { shape: 'circle' },
			penOnly: 'on',
			hand: 'both',
		});

		expect(parsePreferences(text, palette)).toEqual({
			tool: 'pen',
			pen: { color: '#1f1f24', width: 4, opacity: 0.5, smoothing: 0.2 },
			eraser: { mode: 'whole', size: 32 },
			selection: { shape: 'lasso' },
			penOnly: 'on',
			hand: 'right',
			singleKeys: true,
		});
	});

	it('keeps the pen-only choice when the pen record is missing', () => {
		const text = JSON.stringify({ version: 1, penOnly: 'off' });

		expect(parsePreferences(text, palette)).toEqual({
			...defaultPreferences(palette),
			penOnly: 'off',
		});
	});

	it('reads records written before the writing hand existed as right-handed', () => {
		const text = JSON.stringify({
			version: 1,
			pen: chosen.pen,
			eraser: chosen.eraser,
			selection: chosen.selection,
			penOnly: 'off',
		});

		expect(parsePreferences(text, palette)).toEqual({
			...chosen,
			hand: 'right',
			singleKeys: true,
		});
	});

	it('reads records written before the eraser existed with the default eraser', () => {
		const text = JSON.stringify({
			version: 1,
			pen: chosen.pen,
			selection: chosen.selection,
			penOnly: 'off',
			hand: 'left',
		});

		expect(parsePreferences(text, palette)).toEqual({
			...chosen,
			singleKeys: true,
			eraser: { mode: 'whole', size: 16 },
		});
	});

	it('reads records written before the selection tool existed with the lasso', () => {
		const text = JSON.stringify({
			version: 1,
			pen: chosen.pen,
			eraser: chosen.eraser,
			penOnly: 'off',
			hand: 'left',
		});

		expect(parsePreferences(text, palette)).toEqual({
			...chosen,
			singleKeys: true,
			selection: { shape: 'lasso' },
		});
	});

	it('never stores the active tool and always starts with the pen', () => {
		const text = serializePreferences({ ...chosen, tool: 'eraser' });

		expect(JSON.parse(text)).not.toHaveProperty('tool');
		expect(parsePreferences(text, palette).tool).toBe('pen');
	});

	it('drops unknown fields', () => {
		const text = JSON.stringify({
			version: 1,
			pen: { ...chosen.pen, extra: true },
			eraser: { ...chosen.eraser, extra: true },
			selection: { ...chosen.selection, extra: true },
			penOnly: 'off',
			hand: 'left',
			singleKeys: false,
			theme: 'dark',
		});

		expect(parsePreferences(text, palette)).toEqual(chosen);
	});

	it('keeps single-key shortcuts on unless the record turns them off', () => {
		const base = { version: 1, hand: 'left' };
		expect(parsePreferences(JSON.stringify(base), palette).singleKeys).toBe(
			true,
		);
		expect(
			parsePreferences(JSON.stringify({ ...base, singleKeys: 'no' }), palette)
				.singleKeys,
		).toBe(true);
		expect(
			parsePreferences(JSON.stringify({ ...base, singleKeys: false }), palette)
				.singleKeys,
		).toBe(false);
	});
});

describe('defaultPreferences', () => {
	it('starts with the pen, the default eraser, the lasso, pen-only on automatically and the right hand', () => {
		expect(defaultPreferences(palette)).toEqual({
			tool: 'pen',
			pen: { color: '#1f1f24', width: 4, opacity: 1, smoothing: 0.2 },
			eraser: { mode: 'whole', size: 16 },
			selection: { shape: 'lasso' },
			penOnly: 'auto',
			hand: 'right',
			singleKeys: true,
		});
	});
});

describe('loadPreferences and savePreferences', () => {
	it('stores the preferences under one versioned key', () => {
		const storage = memoryStorage();

		expect(savePreferences(storage, chosen)).toBe(true);
		const { tool: _notStored, ...stored } = chosen;
		expect(JSON.parse(storage.items.get(PREFERENCES_KEY) ?? '')).toEqual({
			version: 1,
			...stored,
		});
		expect(loadPreferences(storage, palette)).toEqual(chosen);
	});

	it('falls back to the defaults when the stored text is corrupt', () => {
		expect(loadPreferences(memoryStorage('{"version":1,'), palette)).toEqual(
			defaultPreferences(palette),
		);
	});

	it('keeps working without storage or when storage throws', () => {
		const failing: PreferencesStorage = {
			getItem: () => {
				throw new Error('storage is disabled');
			},
			setItem: () => {
				throw new Error('quota exceeded');
			},
		};

		expect(loadPreferences(undefined, palette)).toEqual(
			defaultPreferences(palette),
		);
		expect(loadPreferences(failing, palette)).toEqual(
			defaultPreferences(palette),
		);
		expect(savePreferences(undefined, chosen)).toBe(false);
		expect(savePreferences(failing, chosen)).toBe(false);
	});
});

describe('showsPenOnlySwitch', () => {
	it('hides the switch until a pen has been used, then keeps it visible', () => {
		expect(showsPenOnlySwitch('auto')).toBe(false);
		expect(showsPenOnlySwitch('on')).toBe(true);
		expect(showsPenOnlySwitch('off')).toBe(true);
	});
});
