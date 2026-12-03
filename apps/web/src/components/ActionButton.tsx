import type { LucideIcon } from 'lucide-react';
import type { Ref } from 'react';

type ActionButtonProps = {
	readonly label: string;
	readonly icon: LucideIcon;
	readonly onPress: () => void;
	readonly disabled?: boolean;
	/** Key names shown in the tooltip, for example `⌘Z`. */
	readonly shortcutLabel?: string;
	/** The same shortcut for assistive technology, for example `Meta+Z`. */
	readonly keyShortcuts?: string;
	readonly ref?: Ref<HTMLButtonElement>;
};

/**
 * A round icon button with an accessible name. Disabled buttons use
 * `aria-disabled` instead of `disabled`, so they stay focusable: pressing Undo
 * until the history is empty keeps the focus on the button instead of dropping
 * it to the page.
 */
export function ActionButton({
	label,
	icon: Icon,
	onPress,
	disabled = false,
	shortcutLabel,
	keyShortcuts,
	ref,
}: ActionButtonProps) {
	return (
		<button
			ref={ref}
			type="button"
			aria-label={label}
			aria-disabled={disabled}
			aria-keyshortcuts={keyShortcuts}
			title={
				shortcutLabel === undefined ? label : `${label} (${shortcutLabel})`
			}
			onClick={() => {
				if (!disabled) onPress();
			}}
			className="grid size-10 touch-manipulation place-items-center rounded-full text-ink outline-ink not-aria-disabled:hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 aria-disabled:cursor-default aria-disabled:opacity-35"
		>
			<Icon aria-hidden="true" size={20} strokeWidth={1.75} />
		</button>
	);
}
