import { Keyboard } from 'lucide-react';
import { Fragment, useId, useState, useSyncExternalStore } from 'react';
import type { Hand } from '../preferences';
import type { PreferencesStore } from '../preferences-store';
import { shortcutGroups, touchHints } from '../shortcut-list';
import { strings } from '../strings';
import { shortcutsPanelClass } from './tool-panel';

type ShortcutsPanelProps = {
	readonly preferences: PreferencesStore;
	/** Whether the platform uses ⌘ for shortcuts. */
	readonly apple: boolean;
	/** The writing hand: the button sits in the bottom corner on its side, above the info button. */
	readonly hand: Hand;
	/** The panel is a native popover; the app opens it from the `?` key through this id. */
	readonly panelId: string;
};

/**
 * The button for the list of shortcuts and the list itself, a native popover
 * like the settings panels: Escape or a tap outside closes it, and it takes
 * no pointer event from the paper while it is closed. The switch for the
 * single-key shortcuts sits here too, next to the keys it affects.
 */
export function ShortcutsPanel({
	preferences,
	apple,
	hand,
	panelId,
}: ShortcutsPanelProps) {
	const singleKeys = useSyncExternalStore(
		preferences.subscribe,
		() => preferences.getSnapshot().singleKeys,
	);
	const [open, setOpen] = useState(false);
	const hintId = useId();

	return (
		<>
			<button
				type="button"
				aria-label={strings.shortcuts}
				aria-expanded={open}
				aria-keyshortcuts={strings.shortcutsKey}
				popoverTarget={panelId}
				title={`${strings.shortcuts} (${strings.shortcutsKey})`}
				className={`fixed bottom-16 ${hand === 'left' ? 'left-4' : 'right-4'} grid size-10 touch-manipulation place-items-center rounded-full text-ink outline-ink hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 aria-expanded:bg-paper aria-expanded:shadow-sm aria-expanded:ring-1 aria-expanded:ring-edge`}
			>
				<Keyboard aria-hidden="true" size={20} strokeWidth={1.75} />
			</button>

			<div
				id={panelId}
				popover="auto"
				role="dialog"
				aria-label={strings.shortcuts}
				onToggle={(event) => setOpen(event.newState === 'open')}
				className={shortcutsPanelClass(hand)}
			>
				<div className="flex flex-col gap-3">
					{shortcutGroups(apple).map((group) => (
						<section key={group.title}>
							<h2 className="mb-1.5 font-semibold text-sm">{group.title}</h2>
							<dl className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 text-sm">
								{group.entries.map((entry) => (
									<Fragment key={entry.name}>
										<dt>{entry.name}</dt>
										<dd className="flex flex-wrap justify-end gap-x-2 gap-y-1">
											{entry.combos.map((combo) => (
												<span key={combo.join('+')} className="flex gap-0.5">
													{combo.map((key) => (
														<kbd
															key={key}
															className="min-w-6 rounded-md bg-surface px-1.5 py-0.5 text-center font-sans text-xs ring-1 ring-edge"
														>
															{key}
														</kbd>
													))}
												</span>
											))}
										</dd>
									</Fragment>
								))}
							</dl>
						</section>
					))}
					<section>
						<h2 className="mb-1.5 font-semibold text-sm">
							{strings.shortcutGroupTouch}
						</h2>
						<ul className="flex flex-col gap-1 text-sm">
							{touchHints().map((hint) => (
								<li key={hint}>{hint}</li>
							))}
						</ul>
					</section>
					<div>
						<label className="flex cursor-pointer items-center justify-between gap-3 font-semibold text-sm">
							{strings.singleKeys}
							<input
								type="checkbox"
								role="switch"
								checked={singleKeys}
								aria-checked={singleKeys}
								onChange={(event) =>
									preferences.setSingleKeys(event.target.checked)
								}
								aria-describedby={hintId}
								className="size-5 shrink-0 cursor-pointer accent-ink"
							/>
						</label>
						<p id={hintId} className="mt-1 text-ink/70 text-xs">
							{strings.singleKeysHint}
						</p>
					</div>
				</div>
			</div>
		</>
	);
}
