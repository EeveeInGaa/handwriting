import { useSyncExternalStore } from 'react';
import type { Announcer } from '../announcer';

type LiveRegionProps = {
	readonly announcer: Announcer;
};

/**
 * The one place where changes of the page are announced to screen readers: a
 * polite status region that is in the page from the start, because only
 * changes inside an existing region are read. It has no visible content.
 */
export function LiveRegion({ announcer }: LiveRegionProps) {
	const { message } = useSyncExternalStore(
		announcer.subscribe,
		announcer.getSnapshot,
	);
	return (
		<div role="status" className="sr-only">
			{message}
		</div>
	);
}
