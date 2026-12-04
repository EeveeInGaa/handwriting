import type { Context2D } from './context';

/** A Canvas 2D stand-in that records drawing calls, for renderer tests. */
export type RecordingContext = Context2D & {
	readonly calls: string[];
	/** Number of `lineTo` calls plus dots, i.e. how many points were drawn. */
	pointsDrawn(): number;
};

export function createRecordingContext(): RecordingContext {
	const calls: string[] = [];
	const record =
		(name: string) =>
		(...args: unknown[]) => {
			calls.push(`${name}(${args.join(',')})`);
		};

	return {
		calls,
		pointsDrawn() {
			return calls.filter(
				(call) =>
					call.startsWith('moveTo') ||
					call.startsWith('lineTo') ||
					call.startsWith('arc'),
			).length;
		},
		arc: record('arc'),
		beginPath: record('beginPath'),
		clearRect: record('clearRect'),
		drawImage: record('drawImage'),
		fill: record('fill'),
		fillRect: record('fillRect'),
		lineTo: record('lineTo'),
		moveTo: record('moveTo'),
		setLineDash: (segments: number[]) => {
			calls.push(`setLineDash(${segments.join(',')})`);
		},
		setTransform: record('setTransform'),
		stroke: record('stroke'),
		fillStyle: '',
		strokeStyle: '',
		globalAlpha: 1,
		lineWidth: 1,
		lineCap: 'butt',
		lineJoin: 'miter',
	};
}
