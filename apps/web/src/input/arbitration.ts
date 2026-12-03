export type PointerKind = 'mouse' | 'pen' | 'touch';

/** Maps `PointerEvent.pointerType`; anything unknown behaves like a mouse. */
export function pointerKindOf(pointerType: string): PointerKind {
	return pointerType === 'pen' || pointerType === 'touch'
		? pointerType
		: 'mouse';
}

/**
 * What to do with a new contact: start a stroke, end the active touch stroke
 * and start a new one for the pen that replaces it, or leave it alone.
 */
export type ContactDecision = 'begin' | 'replace' | 'ignore';

/**
 * Decides which pointer may ink. Exactly one pointer inks at a time. A pen
 * replaces an active touch, because a touch that is already down while a pen
 * lands is most likely the palm. While pen-only is on, touch never inks. Any
 * other extra contact is ignored and never disturbs the active stroke.
 */
export type Arbiter = {
	/** `button` follows `PointerEvent.button`: only 0 (main button, pen tip, finger) inks. */
	down(pointerId: number, kind: PointerKind, button: number): ContactDecision;
	/** Whether the given pointer is the one that inks. */
	owns(pointerId: number): boolean;
	/** Releases the active pointer. Returns false for any other pointer. */
	release(pointerId: number): boolean;
	/**
	 * Gives up an active touch stroke whose finger turned out to start a tap
	 * with several fingers. The finger stays down but no longer inks. Pen and
	 * mouse strokes are never given up. Returns whether a touch was given up.
	 */
	abandonTouch(): boolean;
};

export type ArbiterOptions = {
	/** Whether touch is kept from inking. Read for every new contact. */
	readonly penOnly?: () => boolean;
};

export function createArbiter(options: ArbiterOptions = {}): Arbiter {
	const penOnly = options.penOnly ?? (() => false);
	let active: { readonly id: number; readonly kind: PointerKind } | undefined;

	return {
		down(pointerId, kind, button) {
			if (button !== 0) return 'ignore';
			if (kind === 'touch' && penOnly()) return 'ignore';
			if (active === undefined) {
				active = { id: pointerId, kind };
				return 'begin';
			}
			if (active.kind === 'touch' && kind === 'pen') {
				active = { id: pointerId, kind };
				return 'replace';
			}
			return 'ignore';
		},

		owns(pointerId) {
			return active?.id === pointerId;
		},

		release(pointerId) {
			if (active?.id !== pointerId) return false;
			active = undefined;
			return true;
		},

		abandonTouch() {
			if (active?.kind !== 'touch') return false;
			active = undefined;
			return true;
		},
	};
}
