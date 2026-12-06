import type { StrokeStyle } from '@handwriting/core';
import type { EraserPreferences } from './eraser-presets';
import { DEFAULT_ERASER, ERASER_MODES, ERASER_SIZES } from './eraser-presets';
import type { Palette } from './pen-presets';
import {
	defaultPenStyle,
	OPACITY_PRESETS,
	SMOOTHING_PRESETS,
	WIDTH_PRESETS,
} from './pen-presets';
import type { SelectionPreferences } from './selection-presets';
import { DEFAULT_SELECTION, SELECTION_SHAPES } from './selection-presets';

/**
 * Whether touch may ink. `auto` lets touch ink until the first pen stroke and
 * then becomes `on`; `on` and `off` are the user's own choice and stay.
 */
export const PEN_ONLY_MODES = ['auto', 'on', 'off'] as const;
export type PenOnlyMode = (typeof PEN_ONLY_MODES)[number];

/**
 * Whether the pen-only switch is worth showing. A page cannot tell whether a
 * pen is paired, only whether one has touched it: until then (`auto`) the
 * switch would have no effect, so devices without a pen never see it.
 */
export function showsPenOnlySwitch(mode: PenOnlyMode): boolean {
	return mode !== 'auto';
}

/**
 * The hand that holds the pen. Tools and panels sit on the side of the other,
 * free hand, so the writing hand never covers them.
 */
export const HANDS = ['right', 'left'] as const;
export type Hand = (typeof HANDS)[number];

/** The tools that act on the canvas. */
export const TOOLS = ['pen', 'eraser', 'select'] as const;
export type Tool = (typeof TOOLS)[number];

/** The tool preferences. Everything but the active tool is kept between visits. */
export type Preferences = {
	/**
	 * The active tool. It is not stored: the app always opens with the pen, so
	 * a visitor never starts by erasing without noticing.
	 */
	readonly tool: Tool;
	/** Style of the next stroke. */
	readonly pen: StrokeStyle;
	readonly eraser: EraserPreferences;
	readonly selection: SelectionPreferences;
	readonly penOnly: PenOnlyMode;
	readonly hand: Hand;
	/**
	 * Whether single keys (P, E, S, I, ?) act as shortcuts. They can be turned
	 * off, so speech input and a resting hand on the keyboard never switch the
	 * tool by accident (WCAG 2.1.4). Shortcuts with ⌘ or Ctrl and the named
	 * keys (Escape, Delete) stay.
	 */
	readonly singleKeys: boolean;
};

export const PREFERENCES_KEY = 'handwriting:preferences';
export const PREFERENCES_VERSION = 1;
/** Stored preferences take about 150 characters; anything far longer is not ours. */
export const MAX_PREFERENCES_LENGTH = 4096;

/** The part of the Web Storage API the preferences use. */
export type PreferencesStorage = Pick<Storage, 'getItem' | 'setItem'>;

export function defaultPreferences(palette: Palette): Preferences {
	return {
		tool: 'pen',
		pen: defaultPenStyle(palette),
		eraser: DEFAULT_ERASER,
		selection: DEFAULT_SELECTION,
		penOnly: 'auto',
		hand: 'right',
		singleKeys: true,
	};
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The value if it is one of the allowed ones, otherwise the fallback. */
function oneOf<T>(value: unknown, allowed: readonly T[], fallback: T): T {
	return (allowed as readonly unknown[]).includes(value)
		? (value as T)
		: fallback;
}

/**
 * Reads stored preferences. It never throws: missing, unreadable, oversized or
 * foreign data gives the defaults. Within a readable record each field is
 * checked on its own and only values the panel offers are accepted, so one bad
 * field falls back alone and the rest is kept. A color that is no longer in
 * the palette falls back too.
 */
export function parsePreferences(
	text: string | null,
	palette: Palette,
): Preferences {
	const defaults = defaultPreferences(palette);
	if (text === null || text.length > MAX_PREFERENCES_LENGTH) return defaults;

	let data: unknown;
	try {
		data = JSON.parse(text);
	} catch {
		return defaults;
	}
	if (!isRecord(data) || data.version !== PREFERENCES_VERSION) return defaults;

	const pen = isRecord(data.pen) ? data.pen : {};
	const eraser = isRecord(data.eraser) ? data.eraser : {};
	const selection = isRecord(data.selection) ? data.selection : {};
	return {
		tool: defaults.tool,
		pen: {
			color: oneOf(
				pen.color,
				palette.map((entry) => entry.color),
				defaults.pen.color,
			),
			width: oneOf(pen.width, WIDTH_PRESETS, defaults.pen.width),
			opacity: oneOf(pen.opacity, OPACITY_PRESETS, defaults.pen.opacity),
			smoothing: oneOf(
				pen.smoothing,
				Object.values(SMOOTHING_PRESETS),
				defaults.pen.smoothing,
			),
		},
		eraser: {
			mode: oneOf(eraser.mode, ERASER_MODES, defaults.eraser.mode),
			size: oneOf(eraser.size, ERASER_SIZES, defaults.eraser.size),
		},
		selection: {
			shape: oneOf(selection.shape, SELECTION_SHAPES, defaults.selection.shape),
		},
		penOnly: oneOf(data.penOnly, PEN_ONLY_MODES, defaults.penOnly),
		hand: oneOf(data.hand, HANDS, defaults.hand),
		singleKeys: oneOf(data.singleKeys, [true, false], defaults.singleKeys),
	};
}

export function serializePreferences(preferences: Preferences): string {
	const { color, width, opacity, smoothing } = preferences.pen;
	return JSON.stringify({
		version: PREFERENCES_VERSION,
		pen: { color, width, opacity, smoothing },
		eraser: { mode: preferences.eraser.mode, size: preferences.eraser.size },
		selection: { shape: preferences.selection.shape },
		penOnly: preferences.penOnly,
		hand: preferences.hand,
		singleKeys: preferences.singleKeys,
	});
}

/**
 * Loads the preferences, or the defaults when there is no storage or it fails
 * (storage can be switched off, or throw in a private window).
 */
export function loadPreferences(
	storage: PreferencesStorage | undefined,
	palette: Palette,
): Preferences {
	let text: string | null = null;
	try {
		text = storage?.getItem(PREFERENCES_KEY) ?? null;
	} catch {
		// Unreadable storage behaves like empty storage.
	}
	return parsePreferences(text, palette);
}

/**
 * Stores the preferences. Returns whether that worked; without storage the
 * app keeps working with the preferences in memory.
 */
export function savePreferences(
	storage: PreferencesStorage | undefined,
	preferences: Preferences,
): boolean {
	if (storage === undefined) return false;
	try {
		storage.setItem(PREFERENCES_KEY, serializePreferences(preferences));
		return true;
	} catch {
		return false;
	}
}
