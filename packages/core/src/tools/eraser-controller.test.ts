import { describe, expect, it } from 'vitest';
import { createEditorStore } from '../editor-store';
import { documentWith, fixedClock, STYLE, sequentialIds } from '../fixtures';
import type { InkSample, Stroke } from '../model';
import { createEraserController } from './eraser-controller';

/** A horizontal stroke from x = 100 to x = 300, a sample every 10 units. */
function horizontal(id: string, y: number): Stroke {
	const samples: InkSample[] = [];
	for (let i = 0; i <= 20; i++) {
		samples.push({ x: 100 + i * 10, y, time: i * 8, pressure: 0.5 });
	}
	return { type: 'stroke', id, samples, style: STYLE };
}

function setup() {
	const store = createEditorStore({
		clock: fixedClock(5000),
		document: documentWith(horizontal('top', 100), horizontal('bottom', 200)),
	});
	const eraser = createEraserController({
		store,
		nextId: sequentialIds('fragment'),
	});
	const ids = () =>
		store.getSnapshot().document.elements.map((each) => each.id);
	return { store, eraser, ids };
}

const WHOLE = { mode: 'whole', radius: 5 } as const;
const PARTIAL = { mode: 'partial', radius: 5 } as const;

describe('eraser controller', () => {
	it('whole mode removes every stroke along the path as one undo step', () => {
		const { store, eraser, ids } = setup();

		eraser.begin({ x: 200, y: 80 }, WHOLE);
		eraser.move([{ x: 200, y: 150 }]);
		expect(ids()).toEqual(['bottom']);
		eraser.move([{ x: 200, y: 220 }]);
		expect(eraser.end()).toBe(true);

		expect(ids()).toEqual([]);
		store.undo();
		expect(ids()).toEqual(['top', 'bottom']);
		expect(store.getSnapshot().canUndo).toBe(false);
	});

	it('shows the change while the eraser moves', () => {
		const { store, eraser } = setup();
		const before = store.getSnapshot().document;

		eraser.begin({ x: 200, y: 100 }, PARTIAL);

		expect(store.getSnapshot().document).not.toBe(before);
		expect(store.getSnapshot().gestureActive).toBe(true);
	});

	it('partial mode cuts and keeps the fragments in the stacking order', () => {
		const { eraser, ids } = setup();

		eraser.begin({ x: 200, y: 100 }, PARTIAL);
		eraser.end();

		expect(ids()).toEqual(['fragment-1', 'fragment-2', 'bottom']);
	});

	it('cuts fragments that were made earlier in the same gesture', () => {
		const { store, eraser, ids } = setup();

		eraser.begin({ x: 150, y: 100 }, PARTIAL);
		// Away from the line, along it, and back down onto the right fragment.
		eraser.move([{ x: 150, y: 60 }]);
		eraser.move([{ x: 250, y: 60 }]);
		eraser.move([{ x: 250, y: 100 }]);
		eraser.end();

		expect(ids()).toHaveLength(4);
		expect(ids().at(-1)).toBe('bottom');
		store.undo();
		expect(ids()).toEqual(['top', 'bottom']);
	});

	it('undo and redo bring back the same fragment objects', () => {
		const { store, eraser } = setup();
		eraser.begin({ x: 200, y: 100 }, PARTIAL);
		eraser.move([
			{ x: 210, y: 100 },
			{ x: 220, y: 100 },
		]);
		eraser.end();
		const erased = store.getSnapshot().document.elements;

		store.undo();
		store.redo();

		expect(store.getSnapshot().document.elements).toEqual(erased);
		store.getSnapshot().document.elements.forEach((element, index) => {
			expect(element).toBe(erased[index]);
		});
	});

	it('cancel restores the document exactly and leaves no history', () => {
		const { store, eraser } = setup();
		const before = store.getSnapshot().document;

		eraser.begin({ x: 200, y: 100 }, PARTIAL);
		eraser.move([{ x: 200, y: 200 }]);
		expect(eraser.cancel()).toBe(true);

		expect(store.getSnapshot().document).toBe(before);
		expect(store.getSnapshot().canUndo).toBe(false);
		expect(eraser.getLive()).toBeUndefined();
	});

	it('a gesture that erases nothing leaves no history entry', () => {
		const { store, eraser } = setup();

		eraser.begin({ x: 600, y: 600 }, WHOLE);
		eraser.move([{ x: 700, y: 700 }]);

		expect(eraser.end()).toBe(false);
		expect(store.getSnapshot().canUndo).toBe(false);
		expect(store.getSnapshot().gestureActive).toBe(false);
	});

	it('erases along a fast move that skips over a stroke', () => {
		const { eraser, ids } = setup();

		eraser.begin({ x: 200, y: 20 }, WHOLE);
		eraser.move([{ x: 200, y: 400 }]);
		eraser.end();

		expect(ids()).toEqual([]);
	});

	it('reports the outline of the eraser while it is in use', () => {
		const { eraser } = setup();

		expect(eraser.getLive()).toBeUndefined();
		eraser.begin({ x: 10, y: 20 }, WHOLE);
		const first = eraser.getLive();
		expect(first).toEqual({ center: { x: 10, y: 20 }, radius: 5 });
		expect(eraser.getLive()).toBe(first);
		eraser.move([{ x: 15, y: 25 }]);
		expect(eraser.getLive()).toEqual({ center: { x: 15, y: 25 }, radius: 5 });
		eraser.end();
		expect(eraser.getLive()).toBeUndefined();
	});

	it('beginning again commits the gesture that is still active', () => {
		const { store, eraser, ids } = setup();

		eraser.begin({ x: 200, y: 100 }, WHOLE);
		eraser.begin({ x: 200, y: 200 }, WHOLE);
		eraser.end();

		expect(ids()).toEqual([]);
		store.undo();
		expect(ids()).toEqual(['bottom']);
	});

	it('ends when the store cancels the gesture for another edit', () => {
		const { store, eraser } = setup();

		eraser.begin({ x: 200, y: 100 }, WHOLE);
		store.undo();

		expect(eraser.getLive()).toBeUndefined();
		expect(eraser.end()).toBe(false);
	});

	it('ignores points that are not finite', () => {
		const { store, eraser } = setup();

		eraser.begin({ x: Number.NaN, y: 0 }, WHOLE);
		expect(store.getSnapshot().gestureActive).toBe(false);

		eraser.begin({ x: 600, y: 600 }, WHOLE);
		eraser.move([{ x: Number.POSITIVE_INFINITY, y: 0 }]);
		expect(eraser.getLive()?.center).toEqual({ x: 600, y: 600 });
	});
});
