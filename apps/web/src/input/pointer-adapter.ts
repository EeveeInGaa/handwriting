import type { InkSample, PenController, StrokeStyle } from '@handwriting/core';
import type { PointerKind } from './arbitration';
import { createArbiter } from './arbitration';
import type { FingerTap } from './finger-taps';
import { createFingerTapDetector } from './finger-taps';
import type { ScreenToDocument } from './normalize';
import { screenToDocument, toInkSample } from './normalize';

export type PointerAdapterOptions = {
	/** The element that shows the canvas and receives the pointer events. */
	readonly element: HTMLElement;
	readonly pen: PenController;
	/** Style for the next stroke, read when a stroke begins. */
	readonly style: () => StrokeStyle;
	/** Called after every change to the stroke in progress, so the host can schedule a frame. */
	readonly onChange: () => void;
	/** Called when a tap with two or three fingers ends. */
	readonly onFingerTap: (tap: FingerTap) => void;
};

function kindOf(event: PointerEvent): PointerKind {
	return event.pointerType === 'pen' || event.pointerType === 'touch'
		? event.pointerType
		: 'mouse';
}

/**
 * Turns pointer events on `element` into pen controller calls and finger taps.
 * It is the only code that reads pointer events. Returns a function that
 * detaches it.
 *
 * The canvas rectangle is read once when a stroke begins, not per event.
 * Coalesced events deliver every sample the device reported since the last
 * event; predicted events only extend the live line. Both are optional
 * features, so the adapter falls back to the event itself.
 */
export function attachPointerAdapter(
	options: PointerAdapterOptions,
): () => void {
	const { element, pen, style, onChange, onFingerTap } = options;
	const arbiter = createArbiter();
	const taps = createFingerTapDetector();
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

	function onDown(event: PointerEvent): void {
		const kind = kindOf(event);
		taps.down(
			event.pointerId,
			kind,
			event.clientX,
			event.clientY,
			event.timeStamp,
		);
		// Every contact is captured, so its lift reaches the tap detector even
		// when it ends outside the surface.
		element.setPointerCapture(event.pointerId);

		// A second finger never inks. If it can still start a tap, the young
		// stroke of the first finger is dropped, so the tap leaves no dot behind.
		if (kind === 'touch' && taps.fingers() > 1) {
			if (taps.multiFingerTapPossible() && arbiter.abandonTouch()) {
				pen.cancel();
				onChange();
			}
			return;
		}

		const decision = arbiter.down(event.pointerId, kind, event.button);
		if (decision === 'ignore') return;
		// A touch that was inking when the pen landed was most likely the palm.
		if (decision === 'replace') pen.cancel();

		event.preventDefault();
		transform = screenToDocument(element.getBoundingClientRect());
		pen.begin(toInkSample(event, transform), style());
		onChange();
	}

	function onMove(event: PointerEvent): void {
		taps.move(event.pointerId, event.clientX, event.clientY);
		if (!arbiter.owns(event.pointerId)) return;
		pen.move(samplesOf(event), predictedOf(event));
		onChange();
	}

	function finish(event: PointerEvent, keep: boolean): void {
		if (!arbiter.release(event.pointerId)) return;
		if (keep) pen.end();
		else pen.cancel();
		onChange();
	}

	function onUp(event: PointerEvent): void {
		const tap = taps.up(event.pointerId, event.timeStamp);
		finish(event, true);
		if (tap !== undefined) onFingerTap(tap);
	}

	function onCancel(event: PointerEvent): void {
		taps.cancel(event.pointerId);
		// The browser cancels touches it reclassifies as a palm, so a cancelled
		// touch stroke is dropped. A cancelled pen or mouse stroke keeps its ink.
		finish(event, event.pointerType !== 'touch');
	}

	// Capture also ends after every regular lift; then both calls do nothing.
	// Without a lift (the window lost focus), the ink is kept but no tap counts.
	function onLostCapture(event: PointerEvent): void {
		taps.cancel(event.pointerId);
		finish(event, true);
	}

	element.addEventListener('pointerdown', onDown);
	element.addEventListener('pointermove', onMove);
	element.addEventListener('pointerup', onUp);
	element.addEventListener('pointercancel', onCancel);
	element.addEventListener('lostpointercapture', onLostCapture);

	return () => {
		element.removeEventListener('pointerdown', onDown);
		element.removeEventListener('pointermove', onMove);
		element.removeEventListener('pointerup', onUp);
		element.removeEventListener('pointercancel', onCancel);
		element.removeEventListener('lostpointercapture', onLostCapture);
	};
}
