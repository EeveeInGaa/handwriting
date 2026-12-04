import type { InkSample, Point } from '@handwriting/core';
import { CANVAS_SIZE } from '@handwriting/core';
import { createArbiter, pointerKindOf } from './arbitration';
import type { FingerTapDetector } from './finger-taps';
import type { InkTool } from './ink-tools';
import type { ScreenToDocument } from './normalize';
import { screenToDocument, toInkSample } from './normalize';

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
};

/** Where a pen or mouse hovers, and the zoom to size its tip with. */
export type PointerHover = {
	readonly point: Point;
	readonly unitsPerPixel: number;
};

/**
 * Turns pointer events on `element` into calls of the active ink tool.
 * It is the only code that reads pointer events. Returns a function that
 * detaches it.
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
	const { element, tool, onChange, taps, onPenStroke, blocked, onHover } =
		options;
	const arbiter = createArbiter({ penOnly: options.penOnly });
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

	/** Shows the hover tip at the event, or hides it when the event is outside. */
	function hover(event: PointerEvent): void {
		const rect = screenToDocument(element.getBoundingClientRect());
		const { x, y } = toInkSample(event, rect);
		const inside = x >= 0 && y >= 0 && x <= CANVAS_SIZE && y <= CANVAS_SIZE;
		onHover(
			inside
				? { point: { x, y }, unitsPerPixel: rect.unitsPerPixel }
				: undefined,
		);
	}

	function onDown(event: PointerEvent): void {
		// The gesture shows itself: the ink or the eraser outline.
		onHover(undefined);
		if (blocked()) return;
		const kind = pointerKindOf(event.pointerType);
		// Every contact is captured, so its moves and lift keep coming here
		// even when it leaves the surface.
		element.setPointerCapture(event.pointerId);

		// A second finger never inks. If it can still start a tap, the young
		// stroke of the first finger is dropped, so the tap leaves no dot behind.
		if (kind === 'touch' && taps.fingers() > 1) {
			if (taps.multiFingerTapPossible() && arbiter.abandonTouch()) {
				active?.cancel();
				active = undefined;
				onChange();
			}
			return;
		}

		const decision = arbiter.down(event.pointerId, kind, event.button);
		if (decision === 'ignore') return;
		// A touch that was inking when the pen landed was most likely the palm.
		if (decision === 'replace') active?.cancel();

		event.preventDefault();
		transform = screenToDocument(element.getBoundingClientRect());
		active = tool();
		active.begin(toInkSample(event, transform), transform.unitsPerPixel);
		onChange();
	}

	function onMove(event: PointerEvent): void {
		if (!arbiter.owns(event.pointerId)) {
			if (event.pointerType !== 'touch' && event.buttons === 0 && !active) {
				hover(event);
			}
			return;
		}
		active?.move(samplesOf(event), predictedOf(event));
		onChange();
	}

	function finish(event: PointerEvent, keep: boolean): void {
		if (!arbiter.release(event.pointerId)) return;
		if (keep) active?.end();
		else active?.cancel();
		active = undefined;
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
		onHover(undefined);
	}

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

	return () => {
		element.removeEventListener('pointerdown', onDown);
		element.removeEventListener('pointermove', onMove);
		element.removeEventListener('pointerup', onUp);
		element.removeEventListener('pointercancel', onCancel);
		element.removeEventListener('lostpointercapture', onLostCapture);
		element.removeEventListener('pointerleave', onLeave);
	};
}
