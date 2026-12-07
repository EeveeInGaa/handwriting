/**
 * Every text the UI shows, in one place, so wording stays consistent and the
 * app is ready for translation. The page title in `index.html` repeats `appName`
 * because it is needed before any script runs.
 */
export const strings = {
	appName: 'Handwriting',
	canvasLabel: 'Drawing canvas',
	/** Read after the canvas name: what is on it and how to work with it. */
	canvasDescription: (strokes: number, tool: string): string =>
		`${strokes === 0 ? 'Empty page.' : `${strokes} ${strokes === 1 ? 'stroke' : 'strokes'}.`} ${tool} tool active. Use a pen, a finger or the mouse on it. Tools and edits work with the keyboard; press question mark for the list of shortcuts.`,
	/** Announced after a change of the page; `total` is the number of strokes afterwards. */
	strokesTotal: (total: number): string =>
		total === 0
			? 'page empty'
			: `${total} ${total === 1 ? 'stroke' : 'strokes'} on the page`,
	strokesAdded: (count: number): string =>
		count === 1 ? 'Stroke added' : `${count} strokes added`,
	strokesRemoved: (count: number): string =>
		count === 1 ? 'Stroke removed' : `${count} strokes removed`,
	erased: 'Erased',
	edited: 'Edited',
	paperChanged: 'Paper changed',
	undone: 'Undone',
	redone: 'Redone',
	selectionCleared: 'Selection cleared',
	toolSelected: (name: string): string => `${name} tool`,
	zoomAnnouncement: (zoom: number): string =>
		zoom === 1 ? 'Whole page shown' : `Zoom ${Math.round(zoom * 100)}%`,
	singleKeysOn: 'Single-key shortcuts on',
	singleKeysOff: 'Single-key shortcuts off',
	canvasActions: 'Canvas actions',
	undo: 'Undo',
	redo: 'Redo',
	clear: 'Clear canvas',
	cleared: 'Cleared',
	undoClear: 'Undo clear',
	clearedAnnouncement: 'Canvas cleared',
	pageFull: 'Page full, nothing was added',
	fitPage: 'Fit page',
	info: 'Info',
	infoKey: 'I',
	infoDocument: 'Page',
	infoStrokes: 'Strokes',
	infoSamples: 'Samples',
	infoSize: 'Size',
	infoOpened: 'Opened',
	infoEdited: 'Last edit',
	infoPerformance: 'Performance',
	infoFrameRate: 'Frame rate',
	infoLatency: 'Input to frame',
	infoLatencyHint:
		'Median and maximum time from a pointer event to the end of the frame that draws it. The display adds more.',
	infoPen: 'Pen',
	infoPressure: 'Pressure',
	infoTilt: 'Tilt x · y',
	infoAzimuth: 'Azimuth',
	infoAltitude: 'Altitude',
	shortcuts: 'Keyboard shortcuts',
	shortcutsKey: '?',
	singleKeys: 'Single-key shortcuts',
	singleKeysHint:
		'P, E, S, I and ? work without a modifier key. Turn them off if speech input or a resting hand triggers them by accident.',
	shortcutGroupTools: 'Tools',
	shortcutGroupEdit: 'Edit',
	shortcutGroupView: 'View',
	shortcutGroupTouch: 'Touch and mouse',
	shortcutNames: {
		pen: 'Pen',
		eraser: 'Eraser',
		select: 'Select',
		undo: 'Undo',
		redo: 'Redo',
		selectAll: 'Select all',
		deselect: 'Deselect',
		deleteSelection: 'Delete selection',
		duplicate: 'Duplicate',
		copy: 'Copy',
		cut: 'Cut',
		paste: 'Paste',
		zoomIn: 'Zoom in',
		zoomOut: 'Zoom out',
		fit: 'Fit page',
		info: 'Info panel',
		shortcuts: 'This list',
	},
	touchNames: {
		undo: 'Undo: tap with two fingers',
		redo: 'Redo: tap with three fingers',
		pinch: 'Zoom: pinch with two fingers',
		wheel: 'Zoom: scroll while holding ⌘ or Ctrl',
		scroll: 'Pan: scroll',
	},
	tools: 'Tools',
	/** Names of the tools, keyed like `TOOLS`. */
	toolNames: { pen: 'Pen', eraser: 'Eraser', select: 'Select' },
	/** The keys that pick a tool; the same on every platform. */
	toolKeys: { pen: 'P', eraser: 'E', select: 'S' },
	/** The name of the panel with the options of each tool. */
	toolOptions: {
		pen: 'Pen settings',
		eraser: 'Eraser settings',
		select: 'Selection settings',
	},
	selectionShape: 'Shape',
	/** Names of the selection shapes, keyed like `SELECTION_SHAPES`. */
	selectionShapeNames: { lasso: 'Lasso', rectangle: 'Rectangle' },
	deleteSelection: 'Delete selection',
	deleteKey: 'Delete',
	selectionActions: 'Edit selection',
	selectionBar: 'Selection actions',
	paperSettings: 'Paper',
	paperPattern: 'Pattern',
	/** Names of the paper patterns, keyed like `PAPER_PATTERNS`. */
	paperPatternNames: {
		blank: 'Blank',
		lines: 'Lines',
		squares: 'Squares',
		dots: 'Dots',
	},
	paperColor: 'Paper color',
	/** Names of the paper colors, keyed like `PAPER_COLOR_IDS`. */
	paperColorNames: {
		ivory: 'Ivory',
		white: 'White',
		cream: 'Cream',
		gray: 'Gray',
		blue: 'Blue',
	},
	moreSelectionActions: 'More selection actions',
	duplicate: 'Duplicate',
	copy: 'Copy',
	cut: 'Cut',
	paste: 'Paste',
	mirrorHorizontal: 'Flip horizontally',
	mirrorVertical: 'Flip vertically',
	/** A style legend while the selected strokes differ in that property. */
	mixedLegend: (legend: string): string => `${legend} · Mixed`,
	/** Announced whenever the number of selected strokes changes. */
	selectedAnnouncement: (count: number): string =>
		count === 0
			? ''
			: `${count} ${count === 1 ? 'stroke' : 'strokes'} selected`,
	eraserMode: 'Mode',
	/** Names of the eraser modes, keyed like `ERASER_MODES`. */
	eraserModeNames: { whole: 'Whole', partial: 'Partial' },
	eraserSize: 'Size',
	/** Names of the eraser sizes, keyed by diameter in screen points. */
	eraserSizeNames: { 8: 'Small', 16: 'Medium', 32: 'Large', 64: 'Extra large' },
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
		apple: {
			undo: '⌘Z',
			redo: '⇧⌘Z',
			duplicate: '⌘D',
			copy: '⌘C',
			cut: '⌘X',
			paste: '⌘V',
			fit: '⌘0',
		},
		other: {
			undo: 'Ctrl+Z',
			redo: 'Ctrl+Shift+Z',
			duplicate: 'Ctrl+D',
			copy: 'Ctrl+C',
			cut: 'Ctrl+X',
			paste: 'Ctrl+V',
			fit: 'Ctrl+0',
		},
	},
} as const;
