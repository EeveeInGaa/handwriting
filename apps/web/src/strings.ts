/**
 * Every text the UI shows, in one place, so wording stays consistent and the
 * app is ready for translation. The page title in `index.html` repeats `appName`
 * because it is needed before any script runs.
 */
export const strings = {
	appName: 'Handwriting',
	canvasLabel: 'Drawing canvas',
	canvasActions: 'Canvas actions',
	undo: 'Undo',
	redo: 'Redo',
	clear: 'Clear canvas',
	cleared: 'Cleared',
	undoClear: 'Undo clear',
	clearedAnnouncement: 'Canvas cleared',
	penSettings: 'Pen settings',
	color: 'Color',
	width: 'Width',
	opacity: 'Opacity',
	smoothing: 'Smoothing',
	penOnly: 'Draw with pen only',
	writingHand: 'Writing hand',
	handNames: { left: 'Left', right: 'Right' },
	penOnlyHint: 'Fingers no longer draw, so a resting hand leaves no marks.',
	/** Names of the preset colors, keyed like `PEN_COLOR_IDS`. */
	colorNames: {
		graphite: 'Graphite',
		red: 'Red',
		orange: 'Orange',
		yellow: 'Yellow',
		green: 'Green',
		cyan: 'Cyan',
		blue: 'Blue',
		violet: 'Violet',
	},
	/** Names of the width presets, keyed by width in document units. */
	widthNames: {
		2: 'Extra fine',
		4: 'Fine',
		8: 'Medium',
		14: 'Bold',
		24: 'Extra bold',
	},
	/** Names of the smoothing presets. */
	smoothingNames: {
		off: 'Off',
		light: 'Light',
		medium: 'Medium',
		strong: 'Strong',
	},
	opacityName: (opacity: number): string => `${Math.round(opacity * 100)}%`,
	/** Key names shown in tooltips, per platform. */
	shortcutLabels: {
		apple: { undo: '⌘Z', redo: '⇧⌘Z' },
		other: { undo: 'Ctrl+Z', redo: 'Ctrl+Shift+Z' },
	},
} as const;
