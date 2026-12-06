import { Gauge } from 'lucide-react';
import type { Hand } from '../preferences';
import { strings } from '../strings';

type InfoButtonProps = {
	readonly open: boolean;
	readonly onToggle: () => void;
	/** The id of the panel this button shows, set while it is open. */
	readonly panelId: string;
	/** The writing hand: the button sits in the bottom corner on its side, beside the canvas actions. */
	readonly hand: Hand;
};

/**
 * The small button that shows or hides the info panel. It stays out of the
 * toolbars: a quiet corner of the page, where the writing hand rarely rests.
 */
export function InfoButton({ open, onToggle, panelId, hand }: InfoButtonProps) {
	return (
		<button
			type="button"
			aria-label={strings.info}
			aria-pressed={open}
			aria-controls={open ? panelId : undefined}
			aria-keyshortcuts={strings.infoKey}
			title={`${strings.info} (${strings.infoKey})`}
			onClick={onToggle}
			className={`fixed bottom-4 ${hand === 'left' ? 'left-4' : 'right-4'} grid size-10 touch-manipulation place-items-center rounded-full text-ink outline-ink hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 aria-pressed:bg-paper aria-pressed:shadow-sm aria-pressed:ring-1 aria-pressed:ring-edge`}
		>
			<Gauge aria-hidden="true" size={20} strokeWidth={1.75} />
		</button>
	);
}
