import type { ReactNode } from 'react';
import type { Hand } from '../preferences';
import { CompactContext } from './compact-context';

type DockedPanelProps = {
	readonly id: string;
	readonly label: string;
	/** The writing hand: the panel sits on the side of the paper, so it mirrors with the toolbar. */
	readonly hand: Hand;
	readonly onClose: () => void;
	readonly children: ReactNode;
};

/**
 * The options of the active tool: a slim column of fixed width that extends the toolbar
 * towards the paper and scrolls on its own when it is taller than the window.
 * It is a plain element, not a popover: it does not dismiss on a tap
 * elsewhere, never takes the pointer events of the paper and stays open while
 * drawing, so a color can change between strokes. It follows the active
 * tool (the app renders that tool's options as its children) and sits behind
 * the tool buttons in the DOM, so the tab order runs tools, options, paper.
 * Escape closes it while the focus is inside. It can take the focus itself
 * (`tabIndex`), which is how it receives it from the action bar of a selection
 * and keeps it when the tool, and with it the content, changes.
 */
export function DockedPanel({
	id,
	label,
	hand,
	onClose,
	children,
}: DockedPanelProps) {
	return (
		<fieldset
			id={id}
			aria-label={label}
			tabIndex={-1}
			onKeyDown={(event) => {
				if (event.key !== 'Escape') return;
				// Cancelled, so the shortcut for Escape (deselect) stays out of it.
				event.preventDefault();
				onClose();
			}}
			className={`max-h-[50dvh] w-24 min-w-0 overflow-y-auto overflow-x-hidden overscroll-contain [scrollbar-gutter:stable] [scrollbar-width:thin] border-edge px-2 py-3 text-ink outline-none ${hand === 'left' ? 'rounded-l-3xl border-r' : 'rounded-r-3xl border-l'}`}
		>
			<CompactContext value={true}>
				<div className="flex flex-col gap-2">{children}</div>
			</CompactContext>
		</fieldset>
	);
}

/** One part of a panel. A quiet line separates it from the part above. */
export function PanelSection({ children }: { readonly children: ReactNode }) {
	return (
		<div className="not-first:border-edge not-first:border-t not-first:pt-2">
			{children}
		</div>
	);
}
