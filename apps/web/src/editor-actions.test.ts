import type { InkSample, StrokeStyle } from '@handwriting/core';
import { createEditorStore, createPenController } from '@handwriting/core';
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
	const onCleared = vi.fn();
	const actions = createEditorActions({
		store,
		busy: () => pen.getLive() !== undefined,
		onCleared,
	});

	function drawStroke(): void {
		pen.begin(sample(100, 0), style);
		pen.move([sample(200, 10)]);
		pen.end();
	}

	return { store, pen, actions, onCleared, drawStroke };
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
});
