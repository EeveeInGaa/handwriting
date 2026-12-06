import type { Ref } from 'react';
import type { PreferencesStore } from '../preferences-store';

/** What the button of a tool needs from the toolbar. */
export type ToolButtonsProps = {
	readonly preferences: PreferencesStore;
	/** The one panel that all tools share. */
	readonly panelId: string;
	/** Whether the panel is showing. Only the active tool's button reports it. */
	readonly panelOpen: boolean;
	readonly onPress: () => void;
	readonly buttonRef: Ref<HTMLButtonElement>;
};
