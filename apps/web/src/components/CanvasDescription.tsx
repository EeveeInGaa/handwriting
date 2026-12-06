import { useSyncExternalStore } from 'react';
import type { Announcer } from '../announcer';
import type { PreferencesStore } from '../preferences-store';
import { strings } from '../strings';

type CanvasDescriptionProps = {
	readonly id: string;
	readonly announcer: Announcer;
	readonly preferences: PreferencesStore;
};

/**
 * What a screen reader says after the name of the canvas: how many strokes the
 * page holds, the active tool and how to work with it. It is hidden text that
 * the canvas points to with `aria-describedby`. The stroke count is the one of
 * the committed page, so it never changes while a stroke is being drawn.
 */
export function CanvasDescription({
	id,
	announcer,
	preferences,
}: CanvasDescriptionProps) {
	const { strokes } = useSyncExternalStore(
		announcer.subscribe,
		announcer.getSnapshot,
	);
	const tool = useSyncExternalStore(
		preferences.subscribe,
		() => preferences.getSnapshot().tool,
	);
	return (
		<p id={id} className="sr-only">
			{strings.canvasDescription(strokes, strings.toolNames[tool])}
		</p>
	);
}
