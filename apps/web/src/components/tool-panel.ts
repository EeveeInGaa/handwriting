import type { Hand } from '../preferences';

/**
 * Classes of a tool settings panel. It opens beside the tools, towards the
 * paper, on the side of the free hand. There is no display utility: it would
 * override the hidden state of the popover.
 */
export function toolPanelClass(hand: Hand): string {
	return `inset-auto top-1/2 ${hand === 'left' ? 'right-18' : 'left-18'} m-0 max-h-dvh w-60 -translate-y-1/2 overflow-y-auto rounded-2xl bg-paper p-4 text-ink shadow-md ring-1 ring-edge`;
}
