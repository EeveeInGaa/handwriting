import type { Hand } from '../preferences';

/**
 * Classes of a settings panel beside a column of buttons on one side of the
 * window, opening towards the paper. There is no display utility: it would
 * override the hidden state of the popover.
 */
function sidePanelClass(column: 'left' | 'right'): string {
	return `inset-auto top-1/2 ${column === 'left' ? 'left-18' : 'right-18'} m-0 max-h-dvh w-60 -translate-y-1/2 overflow-y-auto rounded-2xl bg-paper p-4 text-ink shadow-md ring-1 ring-edge`;
}

/** A tool panel: the tools sit on the side of the free hand. */
export function toolPanelClass(hand: Hand): string {
	return sidePanelClass(hand === 'left' ? 'right' : 'left');
}

/** A panel of the canvas actions, which sit on the side of the writing hand. */
export function actionsPanelClass(hand: Hand): string {
	return sidePanelClass(hand === 'left' ? 'left' : 'right');
}
