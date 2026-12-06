import type { EditorStore } from '@handwriting/core';
import { documentStats } from '@handwriting/core';
import { useSyncExternalStore } from 'react';
import type { DocumentSize } from '../document-size';
import { useEditorState } from '../hooks/use-editor-state';
import {
	formatBytes,
	formatFixed,
	formatMilliseconds,
	formatRadians,
	formatRate,
	formatTilt,
	formatTimestamp,
} from '../info-format';
import type { PerfMeter } from '../perf-meter';
import type { Hand } from '../preferences';
import { strings } from '../strings';

type InfoPanelProps = {
	readonly id: string;
	readonly store: EditorStore;
	readonly meter: PerfMeter;
	readonly size: DocumentSize;
	/** The writing hand: the panel sits in the top corner on its side, outside the toolbars. */
	readonly hand: Hand;
};

function Group({
	title,
	children,
}: {
	readonly title: string;
	readonly children: React.ReactNode;
}) {
	return (
		<section className="flex flex-col gap-0.5">
			<h2 className="font-semibold text-ink">{title}</h2>
			<dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
				{children}
			</dl>
		</section>
	);
}

function Row({
	label,
	value,
	hint,
}: {
	readonly label: string;
	readonly value: string;
	readonly hint?: string;
}) {
	return (
		<>
			<dt title={hint}>{label}</dt>
			<dd className="text-right tabular-nums">{value}</dd>
		</>
	);
}

/**
 * Numbers about the page and about drawing. It lies over a corner of the paper
 * without taking any pointer event, so drawing goes on underneath it, and it is
 * only in the page while it is open: closed, nothing here subscribes to or
 * measures anything. Values refresh a few times per second, never per frame,
 * and are not announced, because a live region that changes five times a second
 * would only be noise.
 */
export function InfoPanel({ id, store, meter, size, hand }: InfoPanelProps) {
	const document = useEditorState(store, (state) => state.document);
	const { strokes, samples } = documentStats(document);
	const perf = useSyncExternalStore(meter.subscribe, meter.getSnapshot);
	const bytes = useSyncExternalStore(size.subscribe, size.getSnapshot);
	const live = perf.live;

	return (
		<aside
			id={id}
			aria-label={strings.info}
			className={`pointer-events-none absolute top-2 ${hand === 'left' ? 'left-2' : 'right-2'} z-10 flex w-52 flex-col gap-3 rounded-2xl bg-paper/90 p-3 text-ink text-xs shadow-md ring-1 ring-edge`}
		>
			<Group title={strings.infoDocument}>
				<Row label={strings.infoStrokes} value={String(strokes)} />
				<Row label={strings.infoSamples} value={String(samples)} />
				<Row label={strings.infoSize} value={formatBytes(bytes)} />
				<Row
					label={strings.infoOpened}
					value={formatTimestamp(document.createdAt)}
				/>
				<Row
					label={strings.infoEdited}
					value={formatTimestamp(document.updatedAt)}
				/>
			</Group>
			<Group title={strings.infoPerformance}>
				<Row label={strings.infoFrameRate} value={formatRate(perf.fps)} />
				<Row
					label={strings.infoLatency}
					hint={strings.infoLatencyHint}
					value={`${formatMilliseconds(perf.latencyMedian)} · ${formatMilliseconds(perf.latencyMax)}`}
				/>
			</Group>
			<Group title={strings.infoPen}>
				<Row label={strings.infoPressure} value={formatFixed(live?.pressure)} />
				<Row
					label={strings.infoTilt}
					value={formatTilt(live?.tiltX, live?.tiltY)}
				/>
				<Row label={strings.infoAzimuth} value={formatRadians(live?.azimuth)} />
				<Row
					label={strings.infoAltitude}
					value={formatRadians(live?.altitude)}
				/>
			</Group>
		</aside>
	);
}
