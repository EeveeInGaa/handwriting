import { useSyncExternalStore } from 'react';
import type { PageFullNotice as PageFullNoticeStore } from '../page-full-notice';
import type { Hand } from '../preferences';
import { strings } from '../strings';

type PageFullNoticeProps = {
	readonly notice: PageFullNoticeStore;
	/** The writing hand; the notice appears in the bottom corner of the other one. */
	readonly hand: Hand;
};

/**
 * Says that pasting or duplicating added nothing because the page is full, in
 * the same place as the "Cleared" hint. Screen readers hear it from the app's
 * live region, not from here.
 */
export function PageFullNotice({ notice, hand }: PageFullNoticeProps) {
	const visible = useSyncExternalStore(notice.subscribe, notice.getSnapshot);

	return (
		<>
			{visible && (
				<div
					className={`fixed bottom-4 ${hand === 'left' ? 'right-4' : 'left-4'} whitespace-nowrap rounded-full bg-ink px-4 py-2 text-paper text-sm shadow-md`}
				>
					{strings.pageFull}
				</div>
			)}
		</>
	);
}
