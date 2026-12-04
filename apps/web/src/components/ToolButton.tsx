import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

type ToolButtonProps = {
	readonly label: string;
	readonly icon: LucideIcon;
	/** The key that picks the tool, shown in the tooltip. */
	readonly shortcut: string;
	readonly active: boolean;
	/** The settings panel of the tool. The active tool's button opens it. */
	readonly panelId: string;
	readonly panelOpen: boolean;
	readonly onSelect: () => void;
	/** A small picture of the current settings, for example the pen color. */
	readonly badge?: ReactNode;
};

/**
 * A tool in the toolbar. Pressing an inactive tool picks it; pressing the
 * active tool opens its settings panel, as in drawing apps on tablets. Only the
 * active button points at its panel (`popovertarget`), so the browser opens
 * and closes the panel itself, with light dismiss and Escape.
 */
export function ToolButton({
	label,
	icon: Icon,
	shortcut,
	active,
	panelId,
	panelOpen,
	onSelect,
	badge,
}: ToolButtonProps) {
	return (
		<button
			type="button"
			aria-label={label}
			aria-pressed={active}
			aria-expanded={active ? panelOpen : undefined}
			aria-keyshortcuts={shortcut}
			popoverTarget={active ? panelId : undefined}
			onClick={active ? undefined : onSelect}
			title={`${label} (${shortcut})`}
			className="relative grid size-10 touch-manipulation place-items-center rounded-full text-ink outline-ink not-aria-pressed:hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 aria-pressed:bg-ink aria-pressed:text-paper"
		>
			<Icon aria-hidden="true" size={20} strokeWidth={1.75} />
			{badge}
		</button>
	);
}
