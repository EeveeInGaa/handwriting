import { useSyncExternalStore } from 'react';
import type { ClearedHint as ClearedHintStore } from '../cleared-hint';
import { strings } from '../strings';

type ClearedHintProps = {
	readonly hint: ClearedHintStore;
	readonly onUndo: () => void;
};

/**
 * "Cleared · Undo", shown in the bottom right corner of the window. While
 * the pointer rests on its Undo button or the button has focus, the hint stays.
 * The status region stays in the page all the time, because screen readers only
 * announce changes inside a live region that already exists.
 */
export function ClearedHint({ hint, onUndo }: ClearedHintProps) {
	const visible = useSyncExternalStore(hint.subscribe, hint.getSnapshot);

	return (
		<>
			<div role="status" className="sr-only">
				{visible ? strings.clearedAnnouncement : ''}
			</div>
			{visible && (
				<div className="fixed right-4 bottom-4 flex items-center gap-1 whitespace-nowrap rounded-full bg-ink py-1 pr-1 pl-4 text-paper text-sm shadow-md">
					<span>{strings.cleared}</span>
					<span aria-hidden="true">·</span>
					<button
						type="button"
						aria-label={strings.undoClear}
						onClick={onUndo}
						onPointerEnter={hint.pause}
						onPointerLeave={hint.resume}
						onFocus={hint.pause}
						onBlur={hint.resume}
						className="touch-manipulation rounded-full px-3 py-1.5 font-semibold outline-paper hover:underline focus-visible:outline-2"
					>
						{strings.undo}
					</button>
				</div>
			)}
		</>
	);
}
