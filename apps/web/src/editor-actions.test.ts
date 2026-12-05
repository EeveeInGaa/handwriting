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
	const pen = createPenController({
		store,
		nextId: () => `id-${++id}`,
		// The strokes here end before any hold could make them straight.
		timers: { setTimeout: () => 0, clearTimeout: () => {} },
	});
	const selection = createSelectionController({
		store,
		nextId: () => `copy-${++id}`,
	});
	const onCleared = vi.fn();
	const actions = createEditorActions({
		store,
		selection,
		busy: () => pen.getLive() !== undefined || selection.isActive(),
		onCleared,
	});

	function drawStroke(): void {
		pen.begin(sample(100, 0), style, 1);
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
		pen.begin(sample(300, 0), style, 1);

		expect(actions.undo()).toBe(false);
		expect(actions.redo()).toBe(false);
		expect(actions.clear()).toBe(false);
		expect(onCleared).not.toHaveBeenCalled();
		expect(store.getSnapshot().document.elements).toHaveLength(1);
	});

	it('keeps the drawn stroke as one undo step after it ends', () => {
		const { store, pen, actions, drawStroke } = setup();
		drawStroke();
		pen.begin(sample(300, 0), style, 1);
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
			{
				shape: 'lasso',
				hitRadius: 8,
				dragThreshold: 4,
				frame: { gap: 6, stem: 28, rotateSide: 'bottom' },
				handleRadius: 16,
				snapRadius: 8,
			},
		);

		expect(actions.selectAll()).toBe(false);
		expect(actions.deleteSelection()).toBe(false);
		selection.end();
		expect(actions.deleteSelection()).toBe(true);
	});

	it('duplicates, copies and pastes, restyles and mirrors, each as one undo step', () => {
		const { store, actions, drawStroke } = setup();
		drawStroke();
		const count = () => store.getSnapshot().document.elements.length;

		expect(actions.copy()).toBe(false);
		actions.selectAll();
		expect(actions.duplicate()).toBe(true);
		expect(count()).toBe(2);
		expect(actions.copy()).toBe(true);
		expect(actions.paste()).toBe(true);
		expect(count()).toBe(3);
		expect(actions.restyle({ color: '#ff0000' })).toBe(true);
		expect(actions.mirror('horizontal')).toBe(true);
		expect(actions.cut()).toBe(true);
		expect(count()).toBe(2);

		for (let step = 0; step < 5; step++) actions.undo();
		expect(count()).toBe(1);
	});

	it('ignores clipboard and style actions while a stroke is being drawn', () => {
		const { pen, actions, drawStroke } = setup();
		drawStroke();
		actions.selectAll();
		actions.copy();
		pen.begin(sample(100, 0), style, 1);

		expect(actions.paste()).toBe(false);
		expect(actions.duplicate()).toBe(false);
		expect(actions.restyle({ width: 8 })).toBe(false);
		expect(actions.mirror('vertical')).toBe(false);
		pen.cancel();
	});

	it('changes the paper as one undo step, but not while a stroke is being drawn', () => {
		const { store, pen, actions } = setup();
		pen.begin(sample(100, 0), style, 1);

		expect(actions.setPaper({ pattern: 'dots' })).toBe(false);
		pen.end();
		expect(actions.setPaper({ pattern: 'dots' })).toBe(true);
		expect(store.getSnapshot().document.paper).toEqual({ pattern: 'dots' });
		expect(actions.undo()).toBe(true);
		expect(store.getSnapshot().document.paper).toEqual({ pattern: 'blank' });
	});
});
