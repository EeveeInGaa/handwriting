import type { Palette } from '../pen-presets';
import type { PreferencesStore } from '../preferences-store';
import { strings } from '../strings';
import { EraserSettings } from './EraserSettings';
import { PenSettings } from './PenSettings';
import { SelectionSettings } from './SelectionSettings';

type ToolsProps = {
	readonly preferences: PreferencesStore;
	readonly palette: Palette;
};

/** The tools, stacked beside the canvas on the side of the free hand. */
export function Tools({ preferences, palette }: ToolsProps) {
	return (
		<fieldset
			aria-label={strings.tools}
			className="flex flex-col gap-1 rounded-full bg-paper p-1 shadow-sm ring-1 ring-edge"
		>
			<PenSettings preferences={preferences} palette={palette} />
			<EraserSettings preferences={preferences} />
			<SelectionSettings preferences={preferences} />
		</fieldset>
	);
}
