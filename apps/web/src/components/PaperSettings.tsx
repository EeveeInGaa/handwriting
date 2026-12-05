import type { EditorStore, PaperPattern } from '@handwriting/core';
import { PAPER_PATTERNS } from '@handwriting/core';
import type { LucideIcon } from 'lucide-react';
import {
	AlignJustify,
	Grid3x3,
	Grip,
	NotebookText,
	Square,
} from 'lucide-react';
import { useId, useState } from 'react';
import type { EditorActions } from '../editor-actions';
import { useEditorState } from '../hooks/use-editor-state';
import type { PaperPalette } from '../paper-presets';
import { paperColor, paperColorToken } from '../paper-presets';
import type { Hand } from '../preferences';
import { strings } from '../strings';
import { PresetGroup } from './PresetGroup';
import { actionsPanelClass } from './tool-panel';

type PaperSettingsProps = {
	readonly store: EditorStore;
	readonly actions: EditorActions;
	readonly palette: PaperPalette;
	/** The panel opens from the column of the canvas actions, on the side of the writing hand. */
	readonly hand: Hand;
};

const PATTERN_ICONS: Record<PaperPattern, LucideIcon> = {
	blank: Square,
	lines: AlignJustify,
	squares: Grid3x3,
	dots: Grip,
};

/**
 * The paper button and its panel: pattern and color of the page. The paper
 * belongs to the document, so every change is one undo step.
 */
export function PaperSettings({
	store,
	actions,
	palette,
	hand,
}: PaperSettingsProps) {
	const paper = useEditorState(store, (state) => state.document.paper);
	const [open, setOpen] = useState(false);
	const panelId = useId();
	const shown = paperColor(paper, palette);

	return (
		<>
			<button
				type="button"
				aria-label={strings.paperSettings}
				aria-expanded={open}
				popoverTarget={panelId}
				title={strings.paperSettings}
				className="grid size-10 touch-manipulation place-items-center rounded-full text-ink outline-ink hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2"
			>
				<NotebookText aria-hidden="true" size={20} strokeWidth={1.75} />
			</button>

			<div
				id={panelId}
				popover="auto"
				role="dialog"
				aria-label={strings.paperSettings}
				onToggle={(event) => setOpen(event.newState === 'open')}
				className={actionsPanelClass(hand)}
			>
				<div className="flex flex-col gap-4">
					<PresetGroup
						legend={strings.paperPattern}
						name="paper-pattern"
						columns={4}
						value={paper.pattern}
						onChange={(pattern) => actions.setPaper({ ...paper, pattern })}
						options={PAPER_PATTERNS.map((pattern) => {
							const Icon = PATTERN_ICONS[pattern];
							return {
								value: pattern,
								label: strings.paperPatternNames[pattern],
								preview: <Icon size={20} strokeWidth={1.75} />,
							};
						})}
					/>
					<PresetGroup
						legend={strings.paperColor}
						name="paper-color"
						value={palette.find((entry) => entry.color === shown)?.id}
						onChange={(id) => {
							const entry = palette.find((candidate) => candidate.id === id);
							if (entry !== undefined) {
								actions.setPaper({ ...paper, color: entry.color });
							}
						}}
						options={palette.map(({ id }) => ({
							value: id,
							label: strings.paperColorNames[id],
							preview: (
								<span
									className="size-6 rounded-full ring-1 ring-edge"
									style={{ backgroundColor: `var(${paperColorToken(id)})` }}
								/>
							),
						}))}
					/>
				</div>
			</div>
		</>
	);
}
