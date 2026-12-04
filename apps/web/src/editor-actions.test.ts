import type { InkSample, StrokeStyle } from '@handwriting/core';
import {
	createEditorStore,
	createPenController,
	createSelectionController,
} from '@handwriting/core';
import { describe, expect, it, vi } from 'vitest';
import { createEditorActions } from './editor-actions';

const style: StrokeStyle = {
	color: '#1f1f24',
	width: 4,
	opacity: 1,
	smoothing: 0.2,
};

function sample(x: number, time: number): InkSample {
	return { x, y: 100, time, pressure: 0.5 };
}

function setup() {
	let id = 0;
	const store = createEditorStore({ clock: { now: () => 1000 } });
	const pen = createPenController({ store, nextId: () => `id-${++id}` });
	const selection = createSelectionController({ store });
	const onCleared = vi.fn();
	const actions = createEditorActions({
		store,
		selection,
		busy: () => pen.getLive() !== undefined || selection.isActive(),
		onCleared,
	});

	function drawStroke(): void {
		pen.begin(sample(100, 0), style);
		pen.move([sample(200, 10)]);
		pen.end();
	}

	return { store, pen, selection, actions, onCleared, drawStroke };
}

describe('createEditorActions', () => {
	it('undoes and redoes a stroke', () => {
		const { store, actions, drawStroke } = setup();
		drawStroke();

		expect(actions.undo()).toBe(true);
		expect(store.getSnapshot().document.elements).toHaveLength(0);
		expect(actions.redo()).toBe(true);
		expect(store.getSnapshot().document.elements).toHaveLength(1);
	});

	it('clears the canvas and reports it', () => {
		const { store, actions, onCleared, drawStroke } = setup();
		drawStroke();

		expect(actions.clear()).toBe(true);
		expect(store.getSnapshot().document.elements).toHaveLength(0);
		expect(onCleared).toHaveBeenCalledOnce();
	});

	it('does nothing when clearing an empty canvas', () => {
		const { store, actions, onCleared } = setup();

		expect(actions.clear()).toBe(false);
		expect(store.getSnapshot().canUndo).toBe(false);
		expect(onCleared).not.toHaveBeenCalled();
	});

	it('ignores every action while a stroke is being drawn', () => {
		const { store, pen, actions, onCleared, drawStroke } = setup();
		drawStroke();
		drawStroke();
		actions.undo();
		pen.begin(sample(300, 0), style);

		expect(actions.undo()).toBe(false);
		expect(actions.redo()).toBe(false);
		expect(actions.clear()).toBe(false);
		expect(onCleared).not.toHaveBeenCalled();
		expect(store.getSnapshot().document.elements).toHaveLength(1);
	});

	it('keeps the drawn stroke as one undo step after it ends', () => {
		const { store, pen, actions, drawStroke } = setup();
		drawStroke();
		pen.begin(sample(300, 0), style);
		actions.undo();
		pen.end();

		expect(store.getSnapshot().document.elements).toHaveLength(2);
		expect(actions.undo()).toBe(true);
		expect(store.getSnapshot().document.elements).toHaveLength(1);
	});

	it('selects all, deletes the selection as one undo step and deselects', () => {
		const { store, selection, actions, drawStroke } = setup();
		drawStroke();
		drawStroke();

		expect(actions.selectAll()).toBe(true);
		expect(selection.getSnapshot().ids.size).toBe(2);
		expect(actions.deleteSelection()).toBe(true);
		expect(store.getSnapshot().document.elements).toHaveLength(0);
		expect(actions.undo()).toBe(true);
		expect(store.getSnapshot().document.elements).toHaveLength(2);

		actions.selectAll();
		expect(actions.deselect()).toBe(true);
		expect(actions.deleteSelection()).toBe(false);
	});

	it('leaves the selection alone while a selection gesture is in progress', () => {
		const { selection, actions, drawStroke } = setup();
		drawStroke();
		selection.begin(
			{ x: 150, y: 100 },
			{ shape: 'lasso', hitRadius: 8, dragThreshold: 4 },
		);

		expect(actions.selectAll()).toBe(false);
		expect(actions.deleteSelection()).toBe(false);
		selection.end();
		expect(actions.deleteSelection()).toBe(true);
	});
});
