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
	/** Key names shown in tooltips, per platform. */
	shortcutLabels: {
		apple: { undo: '⌘Z', redo: '⇧⌘Z' },
		other: { undo: 'Ctrl+Z', redo: 'Ctrl+Shift+Z' },
	},
} as const;
