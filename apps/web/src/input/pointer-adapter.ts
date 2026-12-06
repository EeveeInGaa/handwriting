import type { InkSample, Point, ViewStore } from '@handwriting/core';
import { CANVAS_SIZE } from '@handwriting/core';
import { createArbiter, pointerKindOf } from './arbitration';
import type { FingerTapDetector } from './finger-taps';
import { FINGER_TAP } from './finger-taps';
import type { InkTool } from './ink-tools';
import type { NavigationStep } from './navigation';
import { createTouchNavigation, navigate, wheelStep } from './navigation';
import type { ScreenToDocument } from './normalize';
import { screenToDocument, toDocumentPoint, toInkSample } from './normalize';

export type PointerAdapterOptions = {
	/** The element that shows the canvas and receives the pointer events. */
	readonly element: HTMLElement;
	/** The tool for the next gesture, read when a gesture begins. */
	readonly tool: () => InkTool;
	/** Called after every change to the gesture in progress, so the host can schedule a frame. */
	readonly onChange: () => void;
	/**
	 * The app-wide finger tap detector. It sees every contact before the
	 * adapter does; the adapter only asks it how many fingers are down.
	 */
	readonly taps: FingerTapDetector;
	/** Whether touch is kept from inking. Read for every new contact. */
	readonly penOnly: () => boolean;
	/**
	 * The part of the canvas the paper shows. Fingers that do not ink, the
	 * wheel and trackpad pinches zoom and pan it.
	 */
	readonly view: ViewStore;
	/** Called after every gesture made with a pen has ended. */
	readonly onPenStroke: () => void;
	/**
	 * Whether new contacts are ignored, for example while a panel is open: the
	 * contact that dismisses the panel then draws nothing.
	 */
	readonly blocked: () => boolean;
	/**
	 * Called when a pen or mouse hovers over the element without touching it,
	 * and with `undefined` when it stops hovering there. Touch never hovers.
	 */
	readonly onHover: (hover: PointerHover | undefined) => void;
	/**
	 * Called with the timestamp and the newest sample of every event of the
	 * gesture in progress, and `onInputEnd` when it ends. For measuring only;
	 * two plain arguments, so an event allocates nothing for it.
	 */
	readonly onInput?: (timeStamp: number, sample: InkSample) => void;
	readonly onInputEnd?: () => void;
};

/** Where a pen or mouse hovers, and the zoom to size its tip with. */
export type PointerHover = {
	readonly point: Point;
	readonly unitsPerPixel: number;
};

/**
 * Safari's trackpad pinch on macOS, which arrives as gesture events instead
 * of wheel events. Not in the DOM types, so only the fields that are read.
 */
type SafariGesture = Event & {
	readonly scale: number;
	readonly clientX?: number;
	readonly clientY?: number;
};

/**
 * Turns pointer events on `element` into calls of the active ink tool, and
 * fingers that do not ink, the wheel and trackpad pinches into zooming and
 * panning. It is the only code that reads pointer events. Returns a function
 * that detaches it.
 *
 * The view never changes during a gesture of a tool, so its transform stays
 * valid from the first sample to the last. A pen or mouse that lands ends
 * the navigation of the fingers: pen beats touch.
 *
 * The canvas rectangle is read once when a stroke begins, not per inking
 * event. Hovering reads it per event: nothing changes the layout while the
 * pointer hovers, so the read finds it clean and stays cheap.
 * Coalesced events deliver every sample the device reported since the last
 * event; predicted events only extend the live line. Both are optional
 * features, so the adapter falls back to the event itself.
 */
export function attachPointerAdapter(
	options: PointerAdapterOptions,
): () => void {
	const {
		element,
		tool,
		onChange,
		taps,
		onPenStroke,
		blocked,
		onHover,
		onInput,
		onInputEnd,
		view,
	} = options;
	const arbiter = createArbiter({ penOnly: options.penOnly });
	// With pen-only on, fingers never ink, so a single finger is free to pan.
	const navigation = createTouchNavigation({
		slop: FINGER_TAP.slop,
		panWithOneFinger: options.penOnly,
		mayStart: () => !taps.multiFingerTapPossible(),
	});
	/** The paper's rectangle, read when the first navigating finger lands. */
	let navigationRect: DOMRect | undefined;
	/** The finger that inks and where it is, so it can join a pinch when its stroke is dropped. */
	let inkingTouch: { readonly id: number; point: Point } | undefined;
	/** Where a pen or mouse hovers, so its tip follows the content when the view changes. */
	let hoverPoint: Point | undefined;
	/** Scale of a Safari trackpad pinch in progress, which reports it from its start. */
	let gestureScale: number | undefined;
	/** The tool of the gesture in progress; a new gesture reads the tool again. */
	let active: InkTool | undefined;
	let transform: ScreenToDocument = screenToDocument({
		left: 0,
		top: 0,
		width: 0,
	});

	function samplesOf(event: PointerEvent): InkSample[] {
		const coalesced =
			typeof event.getCoalescedEvents === 'function'
				? event.getCoalescedEvents()
				: [];
		const events = coalesced.length > 0 ? coalesced : [event];
		return events.map((each) => toInkSample(each, transform));
	}

	function predictedOf(event: PointerEvent): InkSample[] {
		if (typeof event.getPredictedEvents !== 'function') return [];
		return event
			.getPredictedEvents()
			.map((each) => toInkSample(each, transform));
	}

	/** Shows the hover tip at a viewport point, or hides it when the point is outside. */
	function hoverAt(client: Point): void {
		const rect = element.getBoundingClientRect();
		const transform = screenToDocument(rect, view.getSnapshot());
		const inside =
			client.x >= rect.left &&
			client.y >= rect.top &&
			client.x <= rect.right &&
			client.y <= rect.bottom;
		const { x, y } = toDocumentPoint(client, transform);
		hoverPoint = inside ? client : undefined;
		onHover(
			inside && x >= 0 && y >= 0 && x <= CANVAS_SIZE && y <= CANVAS_SIZE
				? { point: { x, y }, unitsPerPixel: transform.unitsPerPixel }
				: undefined,
		);
	}

	function hover(event: PointerEvent): void {
		hoverAt({ x: event.clientX, y: event.clientY });
	}

	function stopHover(): void {
		hoverPoint = undefined;
		onHover(undefined);
	}

	/** Applies a step of zooming and panning, measured on the paper's rectangle `rect`. */
	function step(next: NavigationStep, rect: DOMRect): void {
		const current = view.getSnapshot();
		view.set(navigate(current, screenToDocument(rect, current), next));
	}

	/** Lets a finger that does not ink zoom and pan. */
	function follow(pointerId: number, point: Point): void {
		if (navigation.count() === 0) {
			navigationRect = element.getBoundingClientRect();
		}
		navigation.down(pointerId, point);
	}

	function onDown(event: PointerEvent): void {
		// The gesture shows itself: the ink or the eraser outline.
		stopHover();
		if (blocked()) return;
		const kind = pointerKindOf(event.pointerType);
		const point = { x: event.clientX, y: event.clientY };
		// Every contact is captured, so its moves and lift keep coming here
		// even when it leaves the surface.
		element.setPointerCapture(event.pointerId);

		if (kind === 'touch') {
			// A finger that joins navigating fingers navigates too; it never inks.
			if (navigation.count() > 0) {
				follow(event.pointerId, point);
				return;
			}
			// A second finger never inks. If it can still start a tap, the young
			// stroke of the first finger is dropped, so the tap leaves no dot
			// behind, and both fingers may pinch.
			if (taps.fingers() > 1) {
				if (taps.multiFingerTapPossible() && arbiter.abandonTouch()) {
					active?.cancel();
					active = undefined;
					if (inkingTouch !== undefined) {
						follow(inkingTouch.id, inkingTouch.point);
					}
					inkingTouch = undefined;
					follow(event.pointerId, point);
					onChange();
				}
				return;
			}
		}

		const decision = arbiter.down(event.pointerId, kind, event.button);
		if (decision === 'ignore') {
			// A finger that may not ink (pen-only) navigates, unless a tool is in use.
			if (kind === 'touch' && active === undefined) {
				follow(event.pointerId, point);
			}
			return;
		}
		// Pen beats touch: fingers stop navigating, and a touch that was inking
		// when the pen landed was most likely the palm.
		navigation.reset();
		if (decision === 'replace') active?.cancel();
		inkingTouch = kind === 'touch' ? { id: event.pointerId, point } : undefined;

		event.preventDefault();
		transform = screenToDocument(
			element.getBoundingClientRect(),
			view.getSnapshot(),
		);
		active = tool();
		active.begin(toInkSample(event, transform), transform.unitsPerPixel);
		onChange();
	}

	function onMove(event: PointerEvent): void {
		if (navigation.has(event.pointerId)) {
			const next = navigation.move(event.pointerId, {
				x: event.clientX,
				y: event.clientY,
			});
			if (next !== undefined && navigationRect !== undefined) {
				step(next, navigationRect);
			}
			return;
		}
		if (inkingTouch?.id === event.pointerId) {
			inkingTouch.point = { x: event.clientX, y: event.clientY };
		}
		if (!arbiter.owns(event.pointerId)) {
			if (event.pointerType !== 'touch' && event.buttons === 0 && !active) {
				hover(event);
			}
			return;
		}
		const samples = samplesOf(event);
		active?.move(samples, predictedOf(event));
		const newest = samples.at(-1);
		if (newest !== undefined) {
			onInput?.(event.timeStamp, newest);
		}
		onChange();
	}

	function finish(event: PointerEvent, keep: boolean): void {
		navigation.up(event.pointerId);
		if (!arbiter.release(event.pointerId)) return;
		inkingTouch = undefined;
		if (keep) active?.end();
		else active?.cancel();
		active = undefined;
		onInputEnd?.();
		onChange();
		if (event.pointerType === 'pen') onPenStroke();
	}

	// The tap detector sees the lift afterwards, on the window, so a tap that
	// ends here undoes only after the stroke has ended.
	function onUp(event: PointerEvent): void {
		finish(event, true);
		// A pen or mouse that stays still after the lift still shows where it is.
		if (event.pointerType !== 'touch') hover(event);
	}

	function onCancel(event: PointerEvent): void {
		// The browser cancels touches it reclassifies as a palm, so a cancelled
		// touch gesture is undone. A cancelled pen or mouse gesture is kept.
		finish(event, event.pointerType !== 'touch');
	}

	// Capture also ends after every regular lift; then both calls do nothing.
	// Without a lift (the window lost focus), the ink is kept but no tap counts.
	function onLeave(): void {
		stopHover();
	}

	// The page itself never scrolls or zooms: every wheel over the paper is
	// handled here, even when it changes nothing.
	function onWheel(event: WheelEvent): void {
		event.preventDefault();
		if (active !== undefined || navigation.count() > 0) return;
		// Safari reports its trackpad pinch as gesture events; a wheel with
		// Ctrl meanwhile would zoom twice.
		if (gestureScale !== undefined && (event.ctrlKey || event.metaKey)) return;
		step(wheelStep(event), element.getBoundingClientRect());
	}

	function onGestureStart(event: Event): void {
		event.preventDefault();
		gestureScale = 1;
	}

	function onGestureChange(event: Event): void {
		event.preventDefault();
		const gesture = event as SafariGesture;
		const previous = gestureScale ?? 1;
		gestureScale = gesture.scale;
		// On a touch screen the fingers arrive as pointer events and navigate there.
		if (active !== undefined || taps.fingers() > 0 || previous <= 0) return;
		const rect = element.getBoundingClientRect();
		step(
			{
				focus: {
					x: gesture.clientX ?? rect.left + rect.width / 2,
					y: gesture.clientY ?? rect.top + rect.height / 2,
				},
				scale: gesture.scale / previous,
				shift: { x: 0, y: 0 },
			},
			rect,
		);
	}

	function onGestureEnd(event: Event): void {
		event.preventDefault();
		gestureScale = undefined;
	}

	// The content moves under a hovering pen or mouse, so its tip moves with it.
	const unsubscribeView = view.subscribe(() => {
		if (hoverPoint !== undefined && active === undefined) hoverAt(hoverPoint);
	});

	function onLostCapture(event: PointerEvent): void {
		taps.cancel(event.pointerId);
		finish(event, true);
	}

	element.addEventListener('pointerdown', onDown);
	element.addEventListener('pointermove', onMove);
	element.addEventListener('pointerup', onUp);
	element.addEventListener('pointercancel', onCancel);
	element.addEventListener('lostpointercapture', onLostCapture);
	element.addEventListener('pointerleave', onLeave);
	element.addEventListener('wheel', onWheel, { passive: false });
	element.addEventListener('gesturestart', onGestureStart);
	element.addEventListener('gesturechange', onGestureChange);
	element.addEventListener('gestureend', onGestureEnd);

	return () => {
		unsubscribeView();
		element.removeEventListener('wheel', onWheel);
		element.removeEventListener('gesturestart', onGestureStart);
		element.removeEventListener('gesturechange', onGestureChange);
		element.removeEventListener('gestureend', onGestureEnd);
		element.removeEventListener('pointerdown', onDown);
		element.removeEventListener('pointermove', onMove);
		element.removeEventListener('pointerup', onUp);
		element.removeEventListener('pointercancel', onCancel);
		element.removeEventListener('lostpointercapture', onLostCapture);
		element.removeEventListener('pointerleave', onLeave);
	};
}
