import { describe, expect, it } from 'vitest';
import { addElementsCommand, clearCommand } from './commands';
import { documentWith, stroke } from './fixtures';
import type { HistoryEntry } from './history';
import {
	applyEntry,
	EMPTY_HISTORY,
	recordEntry,
	revertEntry,
	takeRedo,
	takeUndo,
} from './history';

function entries(count: number): HistoryEntry[] {
	return Array.from({ length: count }, (_, i) => [
		addElementsCommand(documentWith(), [stroke(`s${i}`)]),
	]);
}

describe('recordEntry', () => {
	it('keeps at most the limit and drops the oldest entries first', () => {
		const all = entries(5);

		const history = all.reduce(
			(current, entry) => recordEntry(current, entry, 3),
			EMPTY_HISTORY,
		);

		expect(history.past).toEqual(all.slice(2));
		expect(history.past[0]).toBe(all[2]);
	});

	it('drops the redo stack, because a new edit replaces the undone future', () => {
		const [first, second, third] = entries(3);
		if (!first || !second || !third) throw new Error('fixture');
		let history = recordEntry(EMPTY_HISTORY, first, 10);
		history = recordEntry(history, second, 10);
		history = takeUndo(history)?.history ?? history;

		const next = recordEntry(history, third, 10);

		expect(history.future).toHaveLength(1);
		expect(next.future).toEqual([]);
		expect(next.past).toEqual([first, third]);
	});

	it('drops the oldest entries once what they removed exceeds the sample budget', () => {
		const removals = ['a', 'b', 'c'].map(
			(id): HistoryEntry => [clearCommand(documentWith(stroke(id, 4)))],
		);

		const history = removals.reduce(
			(current, entry) => recordEntry(current, entry, 10, 8),
			EMPTY_HISTORY,
		);

		expect(history.past).toEqual(removals.slice(1));
	});

	it('keeps the newest entry even when it alone exceeds the sample budget', () => {
		const [small] = entries(1);
		if (!small) throw new Error('fixture');
		const large = [clearCommand(documentWith(stroke('large', 20)))];

		const history = recordEntry(
			recordEntry(EMPTY_HISTORY, small, 10, 8),
			large,
			10,
			8,
		);

		expect(history.past).toEqual([large]);
	});

	it('counts no samples for drawing, because added strokes are on the page', () => {
		const drawn = entries(4);

		const history = drawn.reduce(
			(current, entry) => recordEntry(current, entry, 10, 1),
			EMPTY_HISTORY,
		);

		expect(history.past).toEqual(drawn);
	});

	it('leaves the previous history unchanged', () => {
		const [entry] = entries(1);
		if (!entry) throw new Error('fixture');

		recordEntry(EMPTY_HISTORY, entry, 10);

		expect(EMPTY_HISTORY).toEqual({ past: [], future: [] });
	});
});

describe('takeUndo and takeRedo', () => {
	it('move the newest entry between the stacks', () => {
		const [first, second] = entries(2);
		if (!first || !second) throw new Error('fixture');
		const history = recordEntry(
			recordEntry(EMPTY_HISTORY, first, 10),
			second,
			10,
		);

		const undone = takeUndo(history);
		const redone = undone && takeRedo(undone.history);

		expect(undone?.entry).toBe(second);
		expect(undone?.history).toEqual({ past: [first], future: [second] });
		expect(redone?.entry).toBe(second);
		expect(redone?.history).toEqual({ past: [first, second], future: [] });
	});

	it('return undefined when the stack is empty', () => {
		expect(takeUndo(EMPTY_HISTORY)).toBeUndefined();
		expect(takeRedo(EMPTY_HISTORY)).toBeUndefined();
	});
});

describe('applyEntry and revertEntry', () => {
	it('revert the commands of one gesture in reverse order', () => {
		const start = documentWith(stroke('a'));
		const add = addElementsCommand(start, [stroke('b')]);
		const afterAdd = applyEntry(start, [add]);
		const clear = clearCommand(afterAdd);
		const entry = [add, clear];

		const end = applyEntry(start, entry);
		const back = revertEntry(end, entry);

		expect(end.elements).toEqual([]);
		expect(back.elements).toHaveLength(1);
		expect(back.elements[0]).toBe(start.elements[0]);
	});
});
