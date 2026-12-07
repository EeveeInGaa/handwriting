import { describe, expect, it } from 'vitest';
import { addElementsCommand } from '../commands';
import { createEditorStore } from '../editor-store';
import {
	documentWith,
	fixedClock,
	STYLE,
	sequentialIds,
	stroke,
} from '../fixtures';
import { LIMITS } from '../limits';
import type { InkSample, Stroke } from '../model';
import { CANVAS_SIZE } from '../model';
import { selectionBounds } from '../select';
import { MIN_SELECTION_SIZE, selectionFrame } from '../selection-transform';
import type { SelectionGestureSettings } from './selection-controller';
import { createSelectionController } from './selection-controller';

/** A horizontal stroke from x = 100 to x = 200, a sample every 10 units. */
function horizontal(id: string, y: number): Stroke {
	const samples: InkSample[] = [];
	for (let i = 0; i <= 10; i++) {
		samples.push({ x: 100 + i * 10, y, time: i * 8, pressure: 0.5 });
	}
	return { type: 'stroke', id, samples, style: STYLE };
}

const LASSO: SelectionGestureSettings = {
	shape: 'lasso',
	hitRadius: 8,
	dragThreshold: 4,
	frame: { gap: 6, stem: 24, rotateSide: 'top' },
	handleRadius: 12,
	snapRadius: 8,
};
const RECTANGLE: SelectionGestureSettings = { ...LASSO, shape: 'rectangle' };

function setup() {
	const store = createEditorStore({
		clock: fixedClock(5000),
		document: documentWith(horizontal('top', 100), horizontal('bottom', 200)),
	});
	const selection = createSelectionController({
		store,
		nextId: sequentialIds('copy'),
	});
	const selected = () => [...selection.getSnapshot().ids];
	const ids = () =>
		store.getSnapshot().document.elements.map((each) => each.id);
	const firstSample = (id: string) =>
		store.getSnapshot().document.elements.find((each) => each.id === id)
			?.samples[0];
	return { store, selection, selected, ids, firstSample };
}

describe('selection controller', () => {
	it('a tap selects the stroke under it and a tap on empty paper deselects', () => {
		const { selection, selected } = setup();

		selection.begin({ x: 150, y: 104 }, LASSO);
		selection.move([{ x: 151, y: 105 }]);
		selection.end();
		expect(selected()).toEqual(['top']);

		selection.begin({ x: 600, y: 600 }, LASSO);
		selection.end();
		expect(selected()).toEqual([]);
	});

	it('a lasso selects the strokes it encloses', () => {
		const { selection, selected } = setup();

		selection.begin({ x: 50, y: 150 }, LASSO);
		selection.move([
			{ x: 250, y: 150 },
			{ x: 250, y: 250 },
		]);
		selection.move([{ x: 50, y: 250 }]);
		expect(selection.getLive()).toMatchObject({ kind: 'lasso' });
		selection.end();

		expect(selected()).toEqual(['bottom']);
		expect(selection.getLive()).toBeUndefined();
	});

	it('a rectangle selects the strokes it encloses', () => {
		const { selection, selected } = setup();

		selection.begin({ x: 50, y: 50 }, RECTANGLE);
		selection.move([{ x: 250, y: 250 }]);
		expect(selection.getLive()).toEqual({
			kind: 'rectangle',
			from: { x: 50, y: 50 },
			to: { x: 250, y: 250 },
		});
		selection.end();

		expect(selected()).toEqual(['top', 'bottom']);
	});

	it('dragging the selection moves it as one undo step and keeps it selected', () => {
		const { store, selection, selected, firstSample } = setup();
		selection.selectAll();
		const before = store.getSnapshot().document;

		selection.begin({ x: 150, y: 100 }, LASSO);
		selection.move([{ x: 160, y: 130 }]);
		expect(selection.getLive()).toEqual({
			kind: 'move',
			offset: { x: 10, y: 30 },
		});
		// The document changes only when the selection is dropped.
		expect(store.getSnapshot().document).toBe(before);
		expect(selection.end()).toBe(true);

		expect(firstSample('top')).toMatchObject({ x: 110, y: 130 });
		expect(firstSample('bottom')).toMatchObject({ x: 110, y: 230 });
		expect(selected()).toEqual(['top', 'bottom']);

		store.undo();
		expect(store.getSnapshot().document.elements).toEqual(before.elements);
		expect(selected()).toEqual(['top', 'bottom']);
		expect(store.getSnapshot().canUndo).toBe(false);
	});

	it('a moving selection snaps an edge to the grid the paper shows', () => {
		const { store, selection } = setup();
		const offsetOn = (pattern: 'squares' | 'lines' | 'blank') => {
			store.setPaper({ pattern });
			selection.selectAll();
			selection.begin({ x: 150, y: 100 }, LASSO);
			// Centerline edges move to x 95 / 195 and y 130 / 230.
			selection.move([{ x: 145, y: 130 }]);
			const live = selection.getLive();
			selection.cancel();
			return live?.kind === 'move' ? live.offset : undefined;
		};

		expect(offsetOn('squares')).toEqual({ x: -4, y: 28 });
		expect(offsetOn('lines')).toEqual({ x: -5, y: 28 });
		expect(offsetOn('blank')).toEqual({ x: -5, y: 30 });
	});

	it('a drag that starts beside the selection selects instead of moving', () => {
		const { selection, selected } = setup();
		selection.begin({ x: 150, y: 100 }, LASSO);
		selection.end();

		selection.begin({ x: 50, y: 150 }, RECTANGLE);
		selection.move([{ x: 250, y: 250 }]);
		selection.end();

		expect(selected()).toEqual(['bottom']);
	});

	it('moving stops at the edge of the canvas', () => {
		const { selection, firstSample } = setup();
		selection.selectAll();

		selection.begin({ x: 150, y: 150 }, LASSO);
		selection.move([{ x: -500, y: 150 }]);
		selection.end();

		expect(firstSample('top')?.x).toBe(0);
	});

	it('a tap on the selection without moving changes nothing in the document', () => {
		const { store, selection, selected } = setup();
		selection.selectAll();

		selection.begin({ x: 150, y: 200 }, LASSO);
		selection.move([{ x: 152, y: 201 }]);
		expect(selection.end()).toBe(false);

		expect(store.getSnapshot().canUndo).toBe(false);
		expect(selected()).toEqual(['bottom']);
	});

	it('cancel keeps the selection and the document as they were', () => {
		const { store, selection, selected } = setup();
		selection.selectAll();
		const before = store.getSnapshot().document;

		selection.begin({ x: 150, y: 100 }, LASSO);
		selection.move([{ x: 300, y: 300 }]);
		selection.cancel();

		expect(store.getSnapshot().document).toBe(before);
		expect(selected()).toEqual(['top', 'bottom']);
		expect(selection.isActive()).toBe(false);
	});

	it('deleting removes the selection as one undo step', () => {
		const { store, selection, selected } = setup();
		selection.begin({ x: 150, y: 100 }, LASSO);
		selection.end();

		expect(selection.deleteSelected()).toBe(true);

		expect(
			store.getSnapshot().document.elements.map((each) => each.id),
		).toEqual(['bottom']);
		expect(selected()).toEqual([]);
		store.undo();
		expect(store.getSnapshot().document.elements).toHaveLength(2);
		expect(selection.deleteSelected()).toBe(false);
	});

	it('ids leave the selection when their strokes leave the document', () => {
		const { store, selection, selected } = setup();
		selection.selectAll();
		let notified = 0;
		selection.subscribe(() => notified++);

		store.clear();

		expect(selected()).toEqual([]);
		expect(notified).toBe(1);
	});

	it('select all and deselect report whether they changed anything', () => {
		const { selection } = setup();
		expect(selection.deselect()).toBe(false);
		expect(selection.selectAll()).toBe(true);
		expect(selection.selectAll()).toBe(false);
		expect(selection.deselect()).toBe(true);
	});

	it('is active from the first contact, even before it counts as a drag', () => {
		const { selection } = setup();
		selection.begin({ x: 600, y: 600 }, LASSO);
		expect(selection.isActive()).toBe(true);
		expect(selection.getLive()).toBeUndefined();
		selection.end();
		expect(selection.isActive()).toBe(false);
	});
});

describe('editing a selection', () => {
	it('duplicate adds offset copies under new ids as one undo step and selects them', () => {
		const { store, selection, selected, ids, firstSample } = setup();
		selection.selectAll();

		expect(selection.duplicate()).toBe(true);

		expect(ids()).toEqual(['top', 'bottom', 'copy-1', 'copy-2']);
		expect(selected()).toEqual(['copy-1', 'copy-2']);
		expect(firstSample('copy-1')).toMatchObject({ x: 116, y: 116 });
		expect(selection.getSnapshot().canPaste).toBe(false);
		store.undo();
		expect(ids()).toEqual(['top', 'bottom']);
		expect(selected()).toEqual([]);
	});

	it('paste cascades: each paste sits offset from the one before', () => {
		const { selection, selected, ids, firstSample } = setup();
		expect(selection.paste()).toBe(false);
		selection.begin({ x: 150, y: 100 }, LASSO);
		selection.end();

		expect(selection.copy()).toBe(true);
		expect(selection.getSnapshot().canPaste).toBe(true);
		expect(selection.paste()).toBe(true);
		expect(selection.paste()).toBe(true);

		expect(ids()).toEqual(['top', 'bottom', 'copy-1', 'copy-2']);
		expect(selected()).toEqual(['copy-2']);
		expect(firstSample('copy-1')).toMatchObject({ x: 116, y: 116 });
		expect(firstSample('copy-2')).toMatchObject({ x: 132, y: 132 });
	});

	it('paste keeps what was copied, even after the original changed', () => {
		const { selection, firstSample } = setup();
		selection.begin({ x: 150, y: 100 }, LASSO);
		selection.end();
		selection.copy();
		selection.mirror('vertical');
		selection.restyle({ color: '#ff0000' });

		selection.paste();

		expect(firstSample('copy-1')).toMatchObject({ x: 116, y: 116 });
	});

	it('cut copies and deletes, and the strokes can be pasted back', () => {
		const { store, selection, ids } = setup();
		selection.begin({ x: 150, y: 100 }, LASSO);
		selection.end();

		expect(selection.cut()).toBe(true);
		expect(ids()).toEqual(['bottom']);
		expect(selection.paste()).toBe(true);
		expect(ids()).toEqual(['bottom', 'copy-1']);
		store.undo();
		store.undo();
		expect(ids()).toEqual(['top', 'bottom']);
	});

	it('nothing selected: copy, cut, duplicate, restyle and mirror do nothing', () => {
		const { store, selection } = setup();
		expect(selection.copy()).toBe(false);
		expect(selection.cut()).toBe(false);
		expect(selection.duplicate()).toBe(false);
		expect(selection.restyle({ width: 9 })).toBe(false);
		expect(selection.mirror('horizontal')).toBe(false);
		expect(store.getSnapshot().canUndo).toBe(false);
	});

	it('restyle and mirror are one undo step each and keep the selection', () => {
		const { store, selection, selected } = setup();
		selection.selectAll();

		expect(selection.restyle({ width: 9 })).toBe(true);
		expect(selection.restyle({ width: 9 })).toBe(false);
		expect(selection.mirror('horizontal')).toBe(true);

		expect(selected()).toEqual(['top', 'bottom']);
		store.undo();
		store.undo();
		expect(
			store.getSnapshot().document.elements.map((each) => each.style.width),
		).toEqual([STYLE.width, STYLE.width]);
		expect(store.getSnapshot().canUndo).toBe(false);
	});

	describe('handles', () => {
		/** Both strokes selected: ink from about (98, 98) to (202, 202). */
		function selectedSetup() {
			const context = setup();
			context.selection.selectAll();
			const bounds = () =>
				selectionBounds(
					context.store.getSnapshot().document,
					context.selection.getSnapshot().ids,
				);
			return { ...context, bounds };
		}

		it('dragging a corner scales the selection around the opposite corner, as one undo step', () => {
			const { store, selection, bounds } = selectedSetup();
			const before = bounds();

			selection.begin({ x: 208, y: 208 }, LASSO);
			selection.move([{ x: 306, y: 306 }]);
			expect(selection.getLive()).toMatchObject({
				kind: 'transform',
				handle: 'se',
			});
			expect(store.getSnapshot().document.elements[0]?.style.width).toBe(
				STYLE.width,
			);
			expect(selection.end()).toBe(true);

			const after = bounds();
			expect(after?.minX).toBeCloseTo(before?.minX ?? 0);
			expect(after?.minY).toBeCloseTo(before?.minY ?? 0);
			expect(after?.maxX).toBeGreaterThan(290);
			const width = store.getSnapshot().document.elements[0]?.style.width;
			expect(width).toBeGreaterThan(STYLE.width * 1.8);

			store.undo();
			expect(bounds()).toEqual(before);
			expect(store.getSnapshot().canUndo).toBe(false);
		});

		it('scaling down ink that reaches over the edge keeps every sample on the canvas', () => {
			// A wide stroke ending on the right edge: its ink reaches past it.
			const { store, selection } = setup();
			store.clear();
			store.execute(
				addElementsCommand(store.getSnapshot().document, [
					{
						type: 'stroke',
						id: 'edge',
						style: { ...STYLE, width: 24 },
						samples: [
							{ x: 900, y: 300, time: 0, pressure: 0.5 },
							{ x: 960, y: 400, time: 8, pressure: 0.5 },
							{ x: CANVAS_SIZE, y: 320, time: 16, pressure: 0.5 },
						],
					},
				]),
			);
			selection.selectAll();
			const bounds = selectionBounds(
				store.getSnapshot().document,
				selection.getSnapshot().ids,
			);
			if (!bounds) throw new Error('fixture');
			const { nw } = selectionFrame(bounds, LASSO.frame).handles;

			selection.begin(nw, LASSO);
			selection.move([{ x: (nw.x + bounds.maxX) / 2, y: 350 }]);
			expect(selection.end()).toBe(true);

			for (const sample of store.getSnapshot().document.elements[0]?.samples ??
				[]) {
				expect(sample.x).toBeLessThanOrEqual(CANVAS_SIZE + 1e-9);
			}
		});

		it('scaling stops where the selection would leave the canvas', () => {
			const { store, selection } = selectedSetup();
			selection.begin({ x: 208, y: 208 }, LASSO);
			selection.move([{ x: 5000, y: 5000 }]);
			selection.end();
			for (const element of store.getSnapshot().document.elements) {
				for (const sample of element.samples) {
					expect(sample.x).toBeLessThanOrEqual(CANVAS_SIZE + 1e-9);
					expect(sample.y).toBeLessThanOrEqual(CANVAS_SIZE + 1e-9);
				}
			}
		});

		it('scaling down stops at the smallest selection size', () => {
			const { selection, bounds } = selectedSetup();
			selection.begin({ x: 208, y: 208 }, LASSO);
			selection.move([{ x: 0, y: 0 }]);
			selection.end();
			const after = bounds();
			const longer = Math.max(
				(after?.maxX ?? 0) - (after?.minX ?? 0),
				(after?.maxY ?? 0) - (after?.minY ?? 0),
			);
			expect(longer).toBeGreaterThanOrEqual(MIN_SELECTION_SIZE - 1e-9);
		});

		it('dragging the handle on the stem rotates the selection around its middle', () => {
			const { store, selection, firstSample } = selectedSetup();
			// The stem is above the frame; dragging to the right of the middle is a quarter turn.
			selection.begin({ x: 150, y: 68 }, LASSO);
			selection.move([{ x: 240, y: 150 }]);
			selection.end();

			// The top stroke ran left to right at y = 100; now it runs top to bottom at x = 200.
			const first = firstSample('top');
			expect(first?.x).toBeCloseTo(200);
			expect(first?.y).toBeCloseTo(100);
			expect(store.getSnapshot().document.elements[0]?.style.width).toBe(
				STYLE.width,
			);
		});

		it('a rotation close to a quarter turn snaps onto it', () => {
			const { selection, firstSample } = selectedSetup();
			const angle = (87 * Math.PI) / 180 - Math.PI / 2;
			selection.begin({ x: 150, y: 68 }, LASSO);
			selection.move([
				{ x: 150 + 90 * Math.cos(angle), y: 150 + 90 * Math.sin(angle) },
			]);
			selection.end();
			expect(firstSample('top')?.x).toBeCloseTo(200);
		});

		it('a tap on a handle keeps the selection and the document', () => {
			const { store, selection, selected } = selectedSetup();
			selection.begin({ x: 150, y: 68 }, LASSO);
			expect(selection.end()).toBe(false);
			expect(selected()).toEqual(['top', 'bottom']);
			expect(store.getSnapshot().canUndo).toBe(false);
		});

		it('cancelling a rotation leaves the document as it was', () => {
			const { store, selection } = selectedSetup();
			const document = store.getSnapshot().document;
			selection.begin({ x: 150, y: 68 }, LASSO);
			selection.move([{ x: 240, y: 150 }]);
			selection.cancel();
			expect(store.getSnapshot().document).toBe(document);
			expect(selection.getLive()).toBeUndefined();
		});
	});
});

describe('editing a straight line', () => {
	function lineSetup() {
		const line: Stroke = {
			type: 'stroke',
			id: 'line',
			samples: [
				{ x: 100, y: 400, time: 0, pressure: 0.5 },
				{ x: 300, y: 400, time: 30, pressure: 0.5 },
			],
			style: { ...STYLE, smoothing: 0 },
		};
		const store = createEditorStore({
			clock: fixedClock(5000),
			document: documentWith(horizontal('other', 100), line),
		});
		const selection = createSelectionController({
			store,
			nextId: sequentialIds('copy'),
		});
		selection.begin({ x: 200, y: 400 }, LASSO);
		selection.end();
		const samples = () =>
			store.getSnapshot().document.elements.find((each) => each.id === 'line')
				?.samples;
		return { store, selection, samples };
	}

	it('dragging an end moves only that end, as one undo step with the same id', () => {
		const { store, selection, samples } = lineSetup();
		expect([...selection.getSnapshot().ids]).toEqual(['line']);

		selection.begin({ x: 302, y: 398 }, LASSO);
		selection.move([{ x: 330, y: 500 }]);
		expect(selection.getLive()).toMatchObject({ kind: 'line-end', end: 'end' });
		// The document changes only on release.
		expect(samples()?.[1]).toMatchObject({ x: 300, y: 400 });
		expect(selection.end()).toBe(true);

		expect(samples()?.[0]).toMatchObject({ x: 100, y: 400 });
		expect(samples()?.[1]).toMatchObject({ x: 328, y: 502 });
		expect([...selection.getSnapshot().ids]).toEqual(['line']);
		store.undo();
		expect(samples()?.[1]).toMatchObject({ x: 300, y: 400 });
	});

	it('an end snaps to the end of another stroke and shows where', () => {
		const { selection, samples } = lineSetup();

		selection.begin({ x: 100, y: 400 }, LASSO);
		selection.move([{ x: 104, y: 105 }]);
		expect(selection.getLive()).toMatchObject({
			kind: 'line-end',
			end: 'start',
			snap: { x: 100, y: 100 },
		});
		selection.end();
		expect(samples()?.[0]).toMatchObject({ x: 100, y: 100 });
	});

	it('a drag on the middle of the line still moves it, and a tap on an end keeps the selection', () => {
		const { selection } = lineSetup();

		selection.begin({ x: 300, y: 400 }, LASSO);
		selection.end();
		expect([...selection.getSnapshot().ids]).toEqual(['line']);

		selection.begin({ x: 200, y: 400 }, LASSO);
		selection.move([{ x: 200, y: 450 }]);
		expect(selection.getLive()).toMatchObject({ kind: 'move' });
		selection.cancel();
	});
});

describe('a full page', () => {
	function pageOf(...elements: Stroke[]) {
		const store = createEditorStore({
			clock: fixedClock(5000),
			document: documentWith(...elements),
		});
		let refused = 0;
		const selection = createSelectionController({
			store,
			nextId: sequentialIds('copy'),
			onPageFull: () => refused++,
		});
		const count = () => store.getSnapshot().document.elements.length;
		return { store, selection, count, refused: () => refused };
	}

	const crowd = Array.from({ length: LIMITS.maxElements - 1 }, (_, i) =>
		stroke(`s${i}`, 1),
	);

	it('takes copies up to the stroke limit and refuses the next one', () => {
		const { selection, count, refused } = pageOf(...crowd);
		selection.begin({ x: 0, y: 0 }, LASSO);
		selection.end();

		expect(selection.duplicate()).toBe(true);
		expect(count()).toBe(LIMITS.maxElements);
		expect(selection.duplicate()).toBe(false);
		expect(count()).toBe(LIMITS.maxElements);
		expect(refused()).toBe(1);
	});

	it('refuses copies that would exceed the sample limit, without an undo step', () => {
		const long = Array.from(
			{ length: LIMITS.maxTotalSamples / LIMITS.maxSamplesPerElement },
			(_, i) => stroke(`long${i}`, LIMITS.maxSamplesPerElement),
		);
		const { store, selection, refused } = pageOf(...long);
		selection.selectAll();

		expect(selection.duplicate()).toBe(false);
		expect(refused()).toBe(1);
		expect(store.getSnapshot().canUndo).toBe(false);
	});

	it('a refused paste keeps the clipboard, so a later paste lands where it should', () => {
		const { store, selection } = pageOf(...crowd, stroke('last', 1));
		selection.selectAll();
		selection.copy();
		expect(selection.paste()).toBe(false);

		store.clear();
		expect(selection.paste()).toBe(true);

		const [first] = store.getSnapshot().document.elements;
		expect(first?.samples[0]).toMatchObject({ x: 16, y: 16 });
	});
});
