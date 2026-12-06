import { describe, expect, it, vi } from 'vitest';
import {
	addElementsCommand,
	clearCommand,
	replaceElementsCommand,
} from './commands';
import { createEditorStore } from './editor-store';
import { documentWith, manualClock, stroke } from './fixtures';
import type { DocumentElement, InkDocument } from './model';

function setup(document: InkDocument = documentWith(), historyLimit?: number) {
	const clock = manualClock(5000);
	const store = createEditorStore({
		clock,
		document,
		...(historyLimit === undefined ? {} : { historyLimit }),
	});
	const add = (...elements: DocumentElement[]) =>
		store.execute(addElementsCommand(store.getSnapshot().document, elements));
	const ids = () => store.getSnapshot().document.elements.map((e) => e.id);
	return { clock, store, add, ids };
}

describe('createEditorStore', () => {
	it('starts with a new empty document from the clock and nothing to undo', () => {
		const store = createEditorStore({ clock: manualClock(42) });

		expect(store.getSnapshot()).toEqual({
			document: {
				version: 1,
				createdAt: 42,
				updatedAt: 42,
				paper: { pattern: 'blank' },
				elements: [],
			},
			canUndo: false,
			canRedo: false,
			gestureActive: false,
		});
	});
});

describe('execute', () => {
	it('adds all strokes of one gesture as a single undo step', () => {
		const { store, add, ids } = setup();

		add(stroke('run-1'), stroke('run-2'), stroke('run-3'));
		store.undo();

		expect(ids()).toEqual([]);
		expect(store.getSnapshot().canUndo).toBe(false);
	});

	it('sets updatedAt from the clock and keeps createdAt', () => {
		const { clock, store, add } = setup(documentWith());
		clock.set(9000);

		add(stroke('a'));

		const { document } = store.getSnapshot();
		expect(document.createdAt).toBe(1000);
		expect(document.updatedAt).toBe(9000);
	});

	it('never sets updatedAt before createdAt, even when the clock runs backwards', () => {
		const { clock, store, add } = setup(documentWith());
		clock.set(10);

		add(stroke('a'));

		expect(store.getSnapshot().document.updatedAt).toBe(1000);
	});

	it('ignores an empty command: no history entry, no notification', () => {
		const { store } = setup();
		const listener = vi.fn();
		store.subscribe(listener);
		const before = store.getSnapshot();

		const changed = store.execute(addElementsCommand(before.document, []));

		expect(changed).toBe(false);
		expect(store.getSnapshot()).toBe(before);
		expect(listener).not.toHaveBeenCalled();
	});
});

describe('undo and redo', () => {
	it('restore the very same stroke objects, so ids and cached values survive', () => {
		const { store, add } = setup();
		const original = stroke('a');
		add(original);

		store.undo();
		store.redo();

		expect(store.getSnapshot().document.elements[0]).toBe(original);
	});

	it('walk back and forth through several entries', () => {
		const { store, add, ids } = setup();
		add(stroke('a'));
		add(stroke('b'));
		add(stroke('c'));

		store.undo();
		store.undo();
		expect(ids()).toEqual(['a']);

		store.redo();
		expect(ids()).toEqual(['a', 'b']);
		expect(store.getSnapshot()).toMatchObject({ canUndo: true, canRedo: true });
	});

	it('update updatedAt, because the document changes at that moment', () => {
		const { clock, store, add } = setup();
		clock.set(6000);
		add(stroke('a'));

		clock.set(7000);
		store.undo();
		expect(store.getSnapshot().document.updatedAt).toBe(7000);

		clock.set(8000);
		store.redo();
		expect(store.getSnapshot().document.updatedAt).toBe(8000);
	});

	it('return false and change nothing when there is nothing to undo or redo', () => {
		const { store } = setup();
		const before = store.getSnapshot();

		expect(store.undo()).toBe(false);
		expect(store.redo()).toBe(false);
		expect(store.getSnapshot()).toBe(before);
	});

	it('drop the redo stack when a new edit follows an undo', () => {
		const { store, add, ids } = setup();
		add(stroke('a'));
		add(stroke('b'));
		store.undo();

		add(stroke('c'));

		expect(store.getSnapshot().canRedo).toBe(false);
		expect(store.redo()).toBe(false);
		expect(ids()).toEqual(['a', 'c']);
	});
});

describe('history limit', () => {
	it('keeps 100 undo steps by default and forgets older ones', () => {
		const { store, add, ids } = setup();
		for (let i = 1; i <= 101; i++) add(stroke(`s${i}`));

		let undone = 0;
		while (store.undo()) undone++;

		expect(undone).toBe(100);
		expect(ids()).toEqual(['s1']);
	});

	it('can be set per store', () => {
		const { store, add } = setup(documentWith(), 2);
		add(stroke('a'));
		add(stroke('b'));
		add(stroke('c'));

		expect(store.undo()).toBe(true);
		expect(store.undo()).toBe(true);
		expect(store.undo()).toBe(false);
	});
});

describe('clear', () => {
	it('removes every stroke as one undoable step', () => {
		const { store, add, ids } = setup();
		add(stroke('a'));
		add(stroke('b'));

		expect(store.clear()).toBe(true);
		expect(ids()).toEqual([]);

		store.undo();
		expect(ids()).toEqual(['a', 'b']);
	});

	it('does nothing on an empty document: no history entry, no notification', () => {
		const { store } = setup();
		const listener = vi.fn();
		store.subscribe(listener);
		const before = store.getSnapshot();

		expect(store.clear()).toBe(false);
		expect(store.getSnapshot()).toBe(before);
		expect(store.getSnapshot().canUndo).toBe(false);
		expect(listener).not.toHaveBeenCalled();
	});

	it('keeps the redo stack when it does nothing', () => {
		const { store, add } = setup();
		add(stroke('a'));
		store.undo();

		store.clear();

		expect(store.getSnapshot().canRedo).toBe(true);
	});
});

describe('setPaper', () => {
	it('changes the paper without a history entry', () => {
		const { store } = setup();

		expect(store.setPaper({ pattern: 'squares', color: '#e9f0fa' })).toBe(true);
		expect(store.getSnapshot().document.paper).toEqual({
			pattern: 'squares',
			color: '#e9f0fa',
		});
		expect(store.getSnapshot().canUndo).toBe(false);
		expect(store.undo()).toBe(false);
		expect(store.getSnapshot().document.paper.pattern).toBe('squares');
	});

	it('is left alone by undo and redo of the ink', () => {
		const { store, add, ids } = setup();
		add(stroke('a'));
		store.setPaper({ pattern: 'lines' });

		store.undo();
		expect(ids()).toEqual([]);
		expect(store.getSnapshot().document.paper).toEqual({ pattern: 'lines' });

		store.setPaper({ pattern: 'dots' });
		expect(store.getSnapshot().canRedo).toBe(true);
		store.redo();
		expect(ids()).toEqual(['a']);
		expect(store.getSnapshot().document.paper).toEqual({ pattern: 'dots' });
	});

	it('does nothing when the page already has that paper', () => {
		const { store } = setup();
		const before = store.getSnapshot();

		expect(store.setPaper({ pattern: 'blank' })).toBe(false);
		expect(store.getSnapshot()).toBe(before);
	});

	it('keeps the paper when the page is cleared', () => {
		const { store, add } = setup();
		store.setPaper({ pattern: 'lines' });
		add(stroke('a'));

		store.clear();

		expect(store.getSnapshot().document.paper).toEqual({ pattern: 'lines' });
	});
});

describe('gestures', () => {
	it('show previewed changes right away and commit them as one entry', () => {
		const { store, ids } = setup(documentWith(stroke('a')));

		store.beginGesture();
		const doc = () => store.getSnapshot().document;
		store.preview(addElementsCommand(doc(), [stroke('b')]));
		store.preview(clearCommand(doc()));
		expect(ids()).toEqual([]);
		expect(store.getSnapshot().gestureActive).toBe(true);

		expect(store.commitGesture()).toBe(true);
		expect(store.getSnapshot().gestureActive).toBe(false);
		expect(ids()).toEqual([]);

		store.undo();
		expect(ids()).toEqual(['a']);
		expect(store.getSnapshot().canUndo).toBe(false);
	});

	it('restore the exact document object on cancel and add no entry', () => {
		const { store, add } = setup();
		add(stroke('a'));
		const before = store.getSnapshot().document;

		store.beginGesture();
		store.preview(clearCommand(store.getSnapshot().document));
		expect(store.cancelGesture()).toBe(true);

		expect(store.getSnapshot().document).toBe(before);
		store.undo();
		expect(store.getSnapshot().document.elements).toEqual([]);
		expect(store.getSnapshot().canUndo).toBe(false);
	});

	it('record only the net change, so steps undone within the gesture leave no entry', () => {
		const { store } = setup(documentWith(stroke('a')));

		store.beginGesture();
		const doc = () => store.getSnapshot().document;
		store.preview(addElementsCommand(doc(), [stroke('b')]));
		store.preview(replaceElementsCommand(doc(), new Map([['b', []]])));

		expect(store.commitGesture()).toBe(false);
		expect(store.getSnapshot().canUndo).toBe(false);
	});

	it('redo the net change of a gesture with the same objects', () => {
		const { store, ids } = setup(documentWith(stroke('a'), stroke('b')));
		const pieces = [stroke('b1'), stroke('b2')];
		const last = stroke('b3');

		store.beginGesture();
		const doc = () => store.getSnapshot().document;
		store.preview(replaceElementsCommand(doc(), new Map([['b', pieces]])));
		store.preview(replaceElementsCommand(doc(), new Map([['b2', [last]]])));
		store.commitGesture();

		store.undo();
		expect(ids()).toEqual(['a', 'b']);
		store.redo();
		expect(ids()).toEqual(['a', 'b1', 'b3']);
		expect(store.getSnapshot().document.elements[2]).toBe(last);
	});

	it('add no entry when a gesture changed nothing', () => {
		const { store } = setup();

		store.beginGesture();
		expect(store.commitGesture()).toBe(false);

		expect(store.getSnapshot().canUndo).toBe(false);
	});

	it('ignore previews without an active gesture', () => {
		const { store } = setup();
		const before = store.getSnapshot();

		expect(
			store.preview(addElementsCommand(before.document, [stroke('a')])),
		).toBe(false);
		expect(store.getSnapshot()).toBe(before);
	});

	it('are cancelled by undo, which then undoes the previous entry', () => {
		const { store, add, ids } = setup();
		add(stroke('a'));
		store.beginGesture();
		store.preview(
			addElementsCommand(store.getSnapshot().document, [stroke('b')]),
		);

		store.undo();

		expect(ids()).toEqual([]);
		expect(store.getSnapshot().gestureActive).toBe(false);
		store.redo();
		expect(ids()).toEqual(['a']);
	});

	it('are cancelled by clear, which clears the document as it was before the gesture', () => {
		const { store, add, ids } = setup();
		add(stroke('a'));
		store.beginGesture();
		store.preview(
			addElementsCommand(store.getSnapshot().document, [stroke('b')]),
		);

		store.clear();
		store.undo();

		expect(ids()).toEqual(['a']);
	});

	it('cancel a still active gesture when a new one begins', () => {
		const { store, ids } = setup();
		store.beginGesture();
		store.preview(
			addElementsCommand(store.getSnapshot().document, [stroke('a')]),
		);

		store.beginGesture();

		expect(ids()).toEqual([]);
		expect(store.getSnapshot().gestureActive).toBe(true);
	});

	it('return false for commit and cancel without an active gesture', () => {
		const { store } = setup();

		expect(store.commitGesture()).toBe(false);
		expect(store.cancelGesture()).toBe(false);
	});
});

describe('subscribe and getSnapshot', () => {
	it('return the same snapshot until something changes', () => {
		const { store, add } = setup();
		const first = store.getSnapshot();

		expect(store.getSnapshot()).toBe(first);
		add(stroke('a'));
		expect(store.getSnapshot()).not.toBe(first);
	});

	it('leave earlier snapshots untouched', () => {
		const { store, add } = setup();
		const first = store.getSnapshot();

		add(stroke('a'));

		expect(first.document.elements).toEqual([]);
		expect(first.canUndo).toBe(false);
	});

	it('notify once per change, also when undo cancels a gesture first', () => {
		const { store, add } = setup();
		add(stroke('a'));
		store.beginGesture();
		const listener = vi.fn();
		store.subscribe(listener);

		store.undo();

		expect(listener).toHaveBeenCalledTimes(1);
	});

	it('stop notifying after unsubscribe', () => {
		const { store, add } = setup();
		const listener = vi.fn();
		const unsubscribe = store.subscribe(listener);

		add(stroke('a'));
		unsubscribe();
		add(stroke('b'));

		expect(listener).toHaveBeenCalledTimes(1);
	});

	it('let a listener unsubscribe itself while being notified', () => {
		const { store, add } = setup();
		const other = vi.fn();
		const unsubscribe = store.subscribe(() => unsubscribe());
		store.subscribe(other);

		add(stroke('a'));
		add(stroke('b'));

		expect(other).toHaveBeenCalledTimes(2);
	});

	it('work as detached functions, as useSyncExternalStore calls them', () => {
		const { store, add } = setup();
		const { subscribe, getSnapshot } = store;
		const listener = vi.fn();
		subscribe(listener);

		add(stroke('a'));

		expect(listener).toHaveBeenCalledTimes(1);
		expect(getSnapshot().document.elements).toHaveLength(1);
	});
});
