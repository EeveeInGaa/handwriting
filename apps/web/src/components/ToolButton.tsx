import type { LucideIcon } from 'lucide-react';
import type { ReactNode, Ref } from 'react';

type ToolButtonProps = {
	readonly label: string;
	readonly icon: LucideIcon;
	/** The key that picks the tool, shown in the tooltip. */
	readonly shortcut: string;
	readonly active: boolean;
	/** The panel of the tool, which only the active tool's button controls. */
	readonly panelId: string;
	/** Whether the panel of this tool is showing. */
	readonly panelOpen: boolean;
	readonly onPress: () => void;
	/** A small picture of the current settings, for example the pen color. */
	readonly badge?: ReactNode;
	readonly ref?: Ref<HTMLButtonElement>;
};

/**
 * A tool in the toolbar. Pressing an inactive tool picks it; pressing the
 * active tool shows or hides its panel, as in drawing apps on tablets. Only the
 * active button reports the panel (`aria-expanded`), and `aria-controls`
 * points at it while it is there.
 */
export function ToolButton({
	label,
	icon: Icon,
	shortcut,
	active,
	panelId,
	panelOpen,
	onPress,
	badge,
	ref,
}: ToolButtonProps) {
	return (
		<button
			ref={ref}
			type="button"
			aria-label={label}
			aria-pressed={active}
			aria-expanded={active ? panelOpen : undefined}
			aria-controls={panelOpen ? panelId : undefined}
			aria-keyshortcuts={shortcut}
			onClick={onPress}
			title={`${label} (${shortcut})`}
			className="relative grid size-10 touch-manipulation place-items-center rounded-full text-ink outline-ink not-aria-pressed:hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 aria-pressed:bg-ink aria-pressed:text-paper"
		>
			<Icon aria-hidden="true" size={20} strokeWidth={1.75} />
			{badge}
		</button>
	);
}
