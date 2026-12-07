import { addElementsCommand } from '../commands';
import { hasRoomFor } from '../document-stats';
import type { EditorStore } from '../editor-store';
import type { IdGenerator } from '../environment';
import { boundsContainPoint, expandBounds } from '../geometry/bounds';
import { simplifiedIndices } from '../geometry/simplify';
import type { Bounds, Point } from '../geometry/types';
import type { LineEnd, StraightLine } from '../line-edit';
import {
	dragLineEnd,
	lineEditCommand,
	lineEndAt,
	lineSnapTargets,
	straightLineOf,
} from '../line-edit';
import type { Stroke } from '../model';
import {
	clampOffset,
	deleteCommand,
	moveCommand,
	rectanglePolygon,
	selectedStrokes,
	selectionBounds,
	selectionExtent,
	strokeAt,
	strokesInside,
} from '../select';
import type { MirrorAxis, StyleChange } from '../selection-edits';
import { copyStrokes, mirrorCommand, restyleCommand } from '../selection-edits';
import type {
	FrameLayout,
	SelectionHandle,
	SelectionTransform,
} from '../selection-transform';
import {
	handleAt,
	keepsOnCanvas,
	rotateTransform,
	scaleAnchor,
	scaleFactor,
	scaleTransform,
	snapAngle,
	strokesHull,
	transformCommand,
} from '../selection-transform';
import type { GridSnap, SnapTargets } from '../snap';
import { centerlineBounds, gridSnapOf, snapOffset } from '../snap';

/** How a drag outside the selection selects: along a free path or with a rectangle. */
export type SelectionShape = 'lasso' | 'rectangle';

export type SelectionGestureSettings = {
	readonly shape: SelectionShape;
	/**
	 * How far from the ink a tap still hits a stroke, in document units. The
	 * host converts a distance in screen points with the current zoom.
	 */
	readonly hitRadius: number;
	/**
	 * How far the pointer must move before a gesture counts as a drag, in
	 * document units. Anything shorter is a tap, so a tap that wobbles slightly
	 * neither moves the selection nor draws a tiny lasso.
	 */
	readonly dragThreshold: number;
	/** Where the frame and its handles sit, in document units. */
	readonly frame: FrameLayout;
	/** How far from a handle a contact still grabs it, in document units. */
	readonly handleRadius: number;
	/**
	 * How close an edge of a moving selection snaps to the grid, and an end of
	 * a straight line to the grid or a stroke end, in document units.
	 */
	readonly snapRadius: number;
};

/** What the live layer draws for a selection gesture in progress. */
export type LiveSelection =
	| { readonly kind: 'lasso'; readonly points: readonly Point[] }
	| { readonly kind: 'rectangle'; readonly from: Point; readonly to: Point }
	/** The selection follows the pointer; the document changes when it is dropped. */
	| { readonly kind: 'move'; readonly offset: Point }
	/** The selection rotates or scales with a handle; the document changes when it is let go. */
	| {
			readonly kind: 'transform';
			readonly handle: SelectionHandle;
			readonly transform: SelectionTransform;
	  }
	/**
	 * One end of a single selected straight line follows the pointer. `stroke`
	 * is the line as it will be committed; `snap` is where the end snapped to.
	 */
	| {
			readonly kind: 'line-end';
			readonly end: LineEnd;
			readonly stroke: Stroke;
			readonly snap: Point | undefined;
	  };

export type SelectionSnapshot = {
	/** Ids of the selected strokes. Every id exists in the current document. */
	readonly ids: ReadonlySet<string>;
	/** Whether the in-app clipboard holds strokes to paste. */
	readonly canPaste: boolean;
};

export type SelectionControllerOptions = {
	readonly store: EditorStore;
	/** Ids for duplicated and pasted strokes. */
	readonly nextId: IdGenerator;
	/** Called when copies were not added because the page cannot hold them. */
	readonly onPageFull?: () => void;
};

/**
 * Selects strokes, moves, rotates, scales, deletes, copies, restyles and
 * mirrors them.
 *
 * A single selected straight line has no frame: a handle at each end moves
 * that end, snapping like an end while drawing a line, as one history entry.
 *
 * A gesture that starts on a handle of the frame and drags rotates the
 * selection (the handle on the stem) or scales it (a corner); one that starts
 * inside the bounds of the selection and drags moves it; any other drag
 * selects with a lasso or a rectangle; a tap selects the stroke under it, or
 * nothing. Rotating and scaling, like moving, change the document only when
 * the handle is let go. While a move is in progress the document stays
 * as it is and the live layer shows the selection at its offset. Dropping it
 * changes the document with one command, so a move is one history entry and
 * the frames in between create no strokes.
 *
 * The selection is not part of the document or the history. It is a set of
 * ids: a moved stroke keeps its id, so it stays selected, and an id whose
 * stroke disappears (by undo, redo or clear) leaves the selection.
 *
 * The clipboard lives here too, inside the app: copying keeps the stroke
 * objects, which never change, so a later edit of the originals does not
 * change what is pasted. Every edit is one history entry; duplicated and
 * pasted copies become the selection, so they can be dragged away at once.
 * Copies that would exceed the limits of a page are not added at all.
 */
export type SelectionController = {
	getSnapshot(): SelectionSnapshot;
	/** Calls the listener after every change of the selection or the gesture. */
	subscribe(listener: () => void): () => void;
	/** Starts a gesture. An active gesture is ended first. */
	begin(point: Point, settings: SelectionGestureSettings): void;
	move(points: readonly Point[]): void;
	/** Ends the gesture. Returns whether the document changed (by a move). */
	end(): boolean;
	/** Drops the gesture without changing the selection or the document. */
	cancel(): void;
	/** The gesture in progress as the live layer draws it, or `undefined`. */
	getLive(): LiveSelection | undefined;
	/** Whether a gesture is in progress, including a tap that has not lifted yet. */
	isActive(): boolean;
	selectAll(): boolean;
	deselect(): boolean;
	/** Deletes the selected strokes as one history entry. */
	deleteSelected(): boolean;
	/** Puts the selected strokes on the clipboard. Returns whether there were any. */
	copy(): boolean;
	/** Copies the selected strokes and deletes them. */
	cut(): boolean;
	/**
	 * Adds copies of the clipboard, offset from where they were copied, and
	 * selects them. The clipboard then holds the copies, so pasting again
	 * places the next copies offset once more instead of on top.
	 */
	paste(): boolean;
	/** Adds offset copies of the selection and selects them. */
	duplicate(): boolean;
	/** Changes color, width or opacity of the selection. Smoothing stays. */
	restyle(change: StyleChange): boolean;
	/** Mirrors the selection in place. */
	mirror(axis: MirrorAxis): boolean;
};

/** Lasso points closer than this to the outline kept around them add nothing to the test. */
const LASSO_TOLERANCE = 0.5;

type Gesture = {
	readonly start: Point;
	readonly settings: SelectionGestureSettings;
	/** Whether the gesture started inside the selection, so a drag moves it. */
	readonly onSelection: boolean;
	/** The handle the gesture grabbed, so a drag rotates or scales the selection. */
	readonly handle: SelectionHandle | undefined;
	/** Bounds of the selected ink when the gesture started. */
	readonly bounds: Bounds | undefined;
	/** What must stay on the canvas while rotating or scaling, computed once when the drag starts. */
	hull: readonly Point[] | undefined;
	live: LiveSelection | undefined;
	/** The lasso so far. It only grows, so the live layer gets the same array each time. */
	readonly lasso: Point[];
	/** What must stay on the canvas while moving, computed once when the drag starts. */
	extent: Bounds | undefined;
	/** The edges that snap to the grid while moving: bounds of the centerlines, computed with `extent`. */
	snapBounds: Bounds | undefined;
	/** The grid of the page, read with `extent`. */
	grid: GridSnap;
	/** The single selected straight line, whose ends are handles instead of a frame. */
	readonly line: StraightLine | undefined;
	/** The end of the line the gesture grabbed. */
	readonly lineEnd: LineEnd | undefined;
	/** What the dragged end snaps to, collected when the drag starts. */
	lineTargets: SnapTargets | undefined;
};

function isUsable(point: Point): boolean {
	return Number.isFinite(point.x) && Number.isFinite(point.y);
}

function sameIds(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
	if (a.size !== b.size) return false;
	for (const id of a) if (!b.has(id)) return false;
	return true;
}

export function createSelectionController(
	options: SelectionControllerOptions,
): SelectionController {
	const { store, nextId, onPageFull } = options;
	let snapshot: SelectionSnapshot = { ids: new Set(), canPaste: false };
	let clipboard: readonly Stroke[] = [];
	let gesture: Gesture | undefined;
	const listeners = new Set<() => void>();

	function notify(): void {
		for (const listener of [...listeners]) listener();
	}

	function setIds(ids: ReadonlySet<string>): boolean {
		if (sameIds(ids, snapshot.ids)) return false;
		snapshot = { ...snapshot, ids };
		return true;
	}

	function setClipboard(strokes: readonly Stroke[]): void {
		clipboard = strokes;
		const canPaste = strokes.length > 0;
		if (canPaste !== snapshot.canPaste) snapshot = { ...snapshot, canPaste };
	}

	function deleteSelected(): boolean {
		const { document } = store.getSnapshot();
		// The store notifies `prune`, which empties the selection.
		return store.execute(deleteCommand(document, snapshot.ids));
	}

	function copy(): boolean {
		const strokes = selectedStrokes(store.getSnapshot().document, snapshot.ids);
		if (strokes.length === 0) return false;
		const before = snapshot;
		setClipboard(strokes);
		if (snapshot !== before) notify();
		return true;
	}

	/** Whether copies of these strokes fit on the page; reports it when they do not. */
	function fits(strokes: readonly Stroke[]): boolean {
		if (hasRoomFor(store.getSnapshot().document, strokes)) return true;
		onPageFull?.();
		return false;
	}

	/** Adds the copies on top of the document as one history entry and selects them. */
	function addCopies(copies: readonly Stroke[]): boolean {
		const { document } = store.getSnapshot();
		if (!store.execute(addElementsCommand(document, copies))) return false;
		setIds(new Set(copies.map((copy) => copy.id)));
		notify();
		return true;
	}

	/** Ids of strokes that left the document leave the selection too. */
	function prune(): void {
		// Runs after every store change, also after each stroke and erasing
		// frame, so without a selection it must not walk the document.
		if (snapshot.ids.size === 0) return;
		const { elements } = store.getSnapshot().document;
		const existing = new Set(elements.map((element) => element.id));
		const kept = new Set([...snapshot.ids].filter((id) => existing.has(id)));
		if (setIds(kept)) notify();
	}
	// The store and this controller live as long as the editor; no unsubscribe needed.
	store.subscribe(prune);

	function finish(target: Gesture): boolean {
		const { document } = store.getSnapshot();
		const live = target.live;
		if (live === undefined) {
			// A tap on a handle keeps the selection as it is.
			if (target.handle !== undefined || target.lineEnd !== undefined) {
				return false;
			}
			const hit = strokeAt(document, target.start, target.settings.hitRadius);
			setIds(new Set(hit === undefined ? [] : [hit.id]));
			return false;
		}
		if (live.kind === 'move') {
			return store.execute(moveCommand(document, snapshot.ids, live.offset));
		}
		if (live.kind === 'transform') {
			return store.execute(
				transformCommand(document, snapshot.ids, live.transform),
			);
		}
		if (live.kind === 'line-end') {
			return store.execute(lineEditCommand(document, live.stroke));
		}
		const polygon =
			live.kind === 'rectangle'
				? rectanglePolygon(live.from, live.to)
				: simplifiedIndices(live.points, LASSO_TOLERANCE).flatMap((index) => {
						const point = live.points[index];
						return point === undefined ? [] : [point];
					});
		setIds(new Set(strokesInside(document, polygon)));
		return false;
	}

	function end(): boolean {
		const current = gesture;
		if (current === undefined) return false;
		gesture = undefined;
		const changed = finish(current);
		notify();
		return changed;
	}

	/**
	 * Rotation follows the pointer around the middle of the selection and
	 * snaps onto quarter turns; it stops at the last angle that keeps the
	 * selection on the canvas. Scaling keeps the opposite corner in place.
	 */
	function transformed(
		current: Gesture,
		handle: SelectionHandle,
		bounds: Bounds,
		point: Point,
	): LiveSelection {
		if (current.hull === undefined) {
			current.hull = strokesHull(
				selectedStrokes(store.getSnapshot().document, snapshot.ids),
			);
		}
		const hull = current.hull;
		const { start } = current;
		if (handle === 'rotate') {
			const pivot = {
				x: (bounds.minX + bounds.maxX) / 2,
				y: (bounds.minY + bounds.maxY) / 2,
			};
			const turn =
				Math.atan2(point.y - pivot.y, point.x - pivot.x) -
				Math.atan2(start.y - pivot.y, start.x - pivot.x);
			// Into (−π, π], so the angle does not jump where atan2 wraps around.
			const angle = snapAngle(
				turn - 2 * Math.PI * Math.round(turn / (2 * Math.PI)),
			);
			const transform = rotateTransform(pivot, angle);
			if (keepsOnCanvas(transform.matrix, hull)) {
				return { kind: 'transform', handle, transform };
			}
			return (
				current.live ?? {
					kind: 'transform',
					handle,
					transform: rotateTransform(pivot, 0),
				}
			);
		}
		const anchor = scaleAnchor(bounds, handle);
		const factor = scaleFactor(anchor, start, point, bounds, hull);
		return {
			kind: 'transform',
			handle,
			transform: scaleTransform(anchor, factor),
		};
	}

	function dragged(current: Gesture, point: Point): LiveSelection {
		const { start, settings } = current;
		if (current.line !== undefined && current.lineEnd !== undefined) {
			if (current.lineTargets === undefined) {
				current.lineTargets = lineSnapTargets(
					store.getSnapshot().document,
					current.line,
				);
			}
			// The end keeps its distance to where it was grabbed, so it does not jump to the pointer.
			const grabbed =
				current.lineEnd === 'start' ? current.line.start : current.line.end;
			const dragged = dragLineEnd(
				current.line,
				current.lineEnd,
				{
					x: point.x + grabbed.x - start.x,
					y: point.y + grabbed.y - start.y,
				},
				current.lineTargets,
				settings.snapRadius,
			);
			return { kind: 'line-end', end: current.lineEnd, ...dragged };
		}
		if (current.handle !== undefined && current.bounds !== undefined) {
			return transformed(current, current.handle, current.bounds, point);
		}
		if (current.onSelection) {
			if (current.live === undefined) {
				const { document } = store.getSnapshot();
				current.extent = selectionExtent(document, snapshot.ids);
				current.snapBounds = centerlineBounds(
					selectedStrokes(document, snapshot.ids),
				);
				current.grid = gridSnapOf(document.paper.pattern);
			}
			// Snapped first, then kept on the canvas: the edge wins over the grid.
			const snapped = snapOffset(
				current.snapBounds,
				{ x: point.x - start.x, y: point.y - start.y },
				current.grid,
				settings.snapRadius,
			);
			return { kind: 'move', offset: clampOffset(current.extent, snapped) };
		}
		if (settings.shape === 'rectangle') {
			return { kind: 'rectangle', from: start, to: point };
		}
		current.lasso.push(point);
		return { kind: 'lasso', points: current.lasso };
	}

	return {
		getSnapshot: () => snapshot,

		subscribe(listener) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},

		begin(point, settings) {
			end();
			if (!isUsable(point)) return;
			const { document } = store.getSnapshot();
			const bounds = selectionBounds(document, snapshot.ids);
			const line = straightLineOf(document, snapshot.ids);
			const lineEnd =
				line === undefined
					? undefined
					: lineEndAt(line, point, settings.handleRadius);
			// A straight line shows its ends instead of the frame and its handles.
			const handle =
				bounds === undefined || line !== undefined
					? undefined
					: handleAt(bounds, settings.frame, point, settings.handleRadius);
			const onSelection =
				handle === undefined &&
				lineEnd === undefined &&
				bounds !== undefined &&
				boundsContainPoint(expandBounds(bounds, settings.hitRadius), point);
			gesture = {
				start: point,
				settings,
				onSelection,
				handle,
				bounds,
				hull: undefined,
				live: undefined,
				lasso: [point],
				extent: undefined,
				snapBounds: undefined,
				grid: 'none',
				line,
				lineEnd,
				lineTargets: undefined,
			};
			notify();
		},

		move(points) {
			const current = gesture;
			if (current === undefined) return;
			let changed = false;
			for (const point of points) {
				if (!isUsable(point)) continue;
				if (current.live === undefined) {
					const distance = Math.hypot(
						point.x - current.start.x,
						point.y - current.start.y,
					);
					if (distance <= current.settings.dragThreshold) continue;
				}
				current.live = dragged(current, point);
				changed = true;
			}
			if (changed) notify();
		},

		end,

		cancel() {
			if (gesture === undefined) return;
			gesture = undefined;
			notify();
		},

		getLive: () => gesture?.live,

		isActive: () => gesture !== undefined,

		selectAll() {
			const { elements } = store.getSnapshot().document;
			const changed = setIds(new Set(elements.map((element) => element.id)));
			if (changed) notify();
			return changed;
		},

		deselect() {
			const changed = setIds(new Set());
			if (changed) notify();
			return changed;
		},

		deleteSelected,
		copy,

		cut() {
			return copy() && deleteSelected();
		},

		paste() {
			if (clipboard.length === 0 || !fits(clipboard)) return false;
			const copies = copyStrokes(clipboard, nextId);
			setClipboard(copies);
			return addCopies(copies);
		},

		duplicate() {
			const strokes = selectedStrokes(
				store.getSnapshot().document,
				snapshot.ids,
			);
			if (strokes.length === 0 || !fits(strokes)) return false;
			return addCopies(copyStrokes(strokes, nextId));
		},

		restyle(change) {
			const { document } = store.getSnapshot();
			return store.execute(restyleCommand(document, snapshot.ids, change));
		},

		mirror(axis) {
			const { document } = store.getSnapshot();
			return store.execute(mirrorCommand(document, snapshot.ids, axis));
		},
	};
}
