/**
 * Whether the tool panel is open after a press on a tool button. Pressing the
 * active tool toggles its panel; pressing another tool only picks that tool,
 * so a panel that is open follows to it and a closed one stays closed.
 */
export function openAfterPress(open: boolean, active: boolean): boolean {
	return active ? !open : open;
}
