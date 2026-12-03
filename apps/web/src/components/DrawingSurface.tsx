import type { EditorStore, HexColor, PenController } from '@handwriting/core';
import { useEffect, useRef } from 'react';
import type { LayerView } from '../canvas/layer-view';
import { layerView } from '../canvas/layer-view';
import { createLiveLayer } from '../canvas/live-layer';
import type { StaticLayerColors } from '../canvas/static-layer';
import { drawStaticLayer } from '../canvas/static-layer';
import type { EditorActions } from '../editor-actions';
import { attachPointerAdapter } from '../input/pointer-adapter';
import { defaultPenStyle, toHexColor } from '../pen-style';
import { strings } from '../strings';

type DrawingSurfaceProps = {
	readonly store: EditorStore;
	readonly pen: PenController;
	/** Finger taps on the paper undo and redo. */
	readonly actions: EditorActions;
};

function readToken(name: string): string {
	return getComputedStyle(document.documentElement)
		.getPropertyValue(name)
		.trim();
}

function readInkColor(): HexColor {
	const color = toHexColor(readToken('--color-ink'));
	if (color === undefined) {
		throw new Error('The --color-ink token must be a #rrggbb color.');
	}
	return color;
}

function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
	const context = canvas.getContext('2d');
	if (context === null) throw new Error('Canvas 2D is not available.');
	return context;
}

type SurfaceElements = {
	readonly surface: HTMLDivElement;
	readonly staticCanvas: HTMLCanvasElement;
	readonly live: HTMLDivElement;
	readonly inkCanvas: HTMLCanvasElement;
	readonly tailCanvas: HTMLCanvasElement;
};

/**
 * Connects the canvases to the store and the pen. Everything here runs outside
 * React rendering: pointer events, frames and store changes draw directly, so
 * drawing never re-renders a component. Returns a function that disconnects.
 */
function mountSurface(
	elements: SurfaceElements,
	store: EditorStore,
	pen: PenController,
	actions: EditorActions,
): () => void {
	const { surface, staticCanvas, live, inkCanvas, tailCanvas } = elements;
	const colors: StaticLayerColors = { paper: readToken('--color-paper') };
	const style = defaultPenStyle(readInkColor());
	const staticContext = context2d(staticCanvas);
	const liveLayer = createLiveLayer(
		context2d(inkCanvas),
		context2d(tailCanvas),
	);
	let view: LayerView = layerView(0, 1);
	let drawnDocument = store.getSnapshot().document;

	function drawStatic(): void {
		drawnDocument = store.getSnapshot().document;
		drawStaticLayer(staticContext, view, drawnDocument, colors);
	}

	function drawLive(): void {
		const stroke = pen.getLive();
		if (stroke !== undefined) live.style.opacity = String(stroke.style.opacity);
		liveLayer.draw(stroke);
	}

	let frame = 0;
	function scheduleFrame(): void {
		if (frame !== 0) return;
		frame = requestAnimationFrame(() => {
			frame = 0;
			drawLive();
		});
	}

	function resize(): void {
		view = layerView(
			surface.getBoundingClientRect().width,
			window.devicePixelRatio,
		);
		for (const canvas of [staticCanvas, inkCanvas, tailCanvas]) {
			canvas.width = view.size;
			canvas.height = view.size;
		}
		liveLayer.setView(view);
		drawStatic();
		drawLive();
	}

	// Moving the window to a screen with another pixel density changes the
	// ratio without changing the size, so the size observer would miss it.
	let ratioQuery: MediaQueryList | undefined;
	function watchPixelRatio(): void {
		ratioQuery?.removeEventListener('change', onRatioChange);
		ratioQuery = window.matchMedia(
			`(resolution: ${window.devicePixelRatio}dppx)`,
		);
		ratioQuery.addEventListener('change', onRatioChange);
	}
	function onRatioChange(): void {
		resize();
		watchPixelRatio();
	}

	// A commit redraws the static layer and clears the live layer in the same
	// task, so no frame shows the stroke twice or not at all.
	const unsubscribe = store.subscribe(() => {
		if (store.getSnapshot().document !== drawnDocument) drawStatic();
		drawLive();
	});
	// The observer also reports the first size, which draws the first frame.
	const observer = new ResizeObserver(resize);
	observer.observe(surface);
	watchPixelRatio();
	const detach = attachPointerAdapter({
		element: surface,
		pen,
		style: () => style,
		onChange: scheduleFrame,
		onFingerTap: (tap) => actions[tap](),
	});

	return () => {
		detach();
		pen.cancel();
		unsubscribe();
		observer.disconnect();
		ratioQuery?.removeEventListener('change', onRatioChange);
		cancelAnimationFrame(frame);
	};
}

/**
 * The square sheet of paper that can be drawn on. Three stacked canvases: the
 * static layer (paper and committed strokes) and the two canvases of the live
 * layer.
 */
export function DrawingSurface({ store, pen, actions }: DrawingSurfaceProps) {
	const surfaceRef = useRef<HTMLDivElement>(null);
	const staticRef = useRef<HTMLCanvasElement>(null);
	const liveRef = useRef<HTMLDivElement>(null);
	const inkRef = useRef<HTMLCanvasElement>(null);
	const tailRef = useRef<HTMLCanvasElement>(null);

	useEffect(() => {
		const surface = surfaceRef.current;
		const staticCanvas = staticRef.current;
		const live = liveRef.current;
		const inkCanvas = inkRef.current;
		const tailCanvas = tailRef.current;
		if (!surface || !staticCanvas || !live || !inkCanvas || !tailCanvas) {
			return;
		}
		return mountSurface(
			{ surface, staticCanvas, live, inkCanvas, tailCanvas },
			store,
			pen,
			actions,
		);
	}, [store, pen, actions]);

	return (
		<div
			ref={surfaceRef}
			role="img"
			aria-label={strings.canvasLabel}
			className="canvas-square ink-surface relative bg-paper shadow-md ring-1 ring-edge"
		>
			<canvas
				ref={staticRef}
				className="pointer-events-none absolute inset-0 size-full"
			/>
			<div ref={liveRef} className="pointer-events-none absolute inset-0">
				<canvas ref={inkRef} className="absolute inset-0 size-full" />
				<canvas ref={tailRef} className="absolute inset-0 size-full" />
			</div>
		</div>
	);
}
