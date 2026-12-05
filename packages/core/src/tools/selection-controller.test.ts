import { describe, expect, it } from 'vitest';
import { createEditorStore } from '../editor-store';
import { documentWith, fixedClock, STYLE, sequentialIds } from '../fixtures';
import type { InkSample, Stroke } from '../model';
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
});
