import { describe, expect, it } from 'vitest';
import type { Command } from './commands';
import {
	addElementsCommand,
	applyCommand,
	clearCommand,
	diffCommand,
	isEmptyCommand,
	paperCommand,
	replaceElementsCommand,
	revertCommand,
} from './commands';
import { documentWith, stroke } from './fixtures';

const ids = (document: { elements: readonly { id: string }[] }) =>
	document.elements.map((element) => element.id);

describe('addElementsCommand', () => {
	it('appends several strokes in one command, in the given order', () => {
		const document = documentWith(stroke('a'));
		const runs = [stroke('b'), stroke('c')];

		const next = applyCommand(document, addElementsCommand(document, runs));

		expect(ids(next)).toEqual(['a', 'b', 'c']);
		expect(next.elements[1]).toBe(runs[0]);
		expect(next.elements[2]).toBe(runs[1]);
	});

	it('is empty when there is nothing to add', () => {
		const document = documentWith(stroke('a'));

		expect(isEmptyCommand(addElementsCommand(document, []))).toBe(true);
	});

	it('is undone by reverting it', () => {
		const document = documentWith(stroke('a'));
		const command = addElementsCommand(document, [stroke('b'), stroke('c')]);

		const back = revertCommand(applyCommand(document, command), command);

		expect(back.elements).toEqual(document.elements);
		expect(back.elements[0]).toBe(document.elements[0]);
	});
});

describe('clearCommand', () => {
	it('removes every element', () => {
		const document = documentWith(stroke('a'), stroke('b'));

		const next = applyCommand(document, clearCommand(document));

		expect(next.elements).toEqual([]);
	});

	it('puts every element back in its original order when reverted', () => {
		const original = [stroke('a'), stroke('b'), stroke('c')];
		const document = documentWith(...original);
		const command = clearCommand(document);

		const back = revertCommand(applyCommand(document, command), command);

		expect(back.elements).toHaveLength(3);
		back.elements.forEach((element, i) => {
			expect(element).toBe(original[i]);
		});
	});

	it('is empty on an empty document', () => {
		expect(isEmptyCommand(clearCommand(documentWith()))).toBe(true);
	});
});

describe('applyCommand and revertCommand', () => {
	it('restore removed elements at their original positions between the others', () => {
		const a = stroke('a');
		const b = stroke('b');
		const c = stroke('c');
		const d = stroke('d');
		const document = documentWith(a, b, c, d, stroke('e'));
		const command: Command = {
			type: 'change-elements',
			removed: [
				{ index: 3, element: d },
				{ index: 1, element: b },
			],
			added: [],
		};

		const removed = applyCommand(document, command);
		const back = revertCommand(removed, command);

		expect(ids(removed)).toEqual(['a', 'c', 'e']);
		expect(ids(back)).toEqual(['a', 'b', 'c', 'd', 'e']);
	});

	it('replace an element in place when the same id is removed and added', () => {
		const original = stroke('b', 3);
		const moved = stroke('b', 5);
		const document = documentWith(stroke('a'), original, stroke('c'));
		const command: Command = {
			type: 'change-elements',
			removed: [{ index: 1, element: original }],
			added: [{ index: 1, element: moved }],
		};

		const next = applyCommand(document, command);
		const back = revertCommand(next, command);

		expect(ids(next)).toEqual(['a', 'b', 'c']);
		expect(next.elements[1]).toBe(moved);
		expect(back.elements[1]).toBe(original);
	});

	it('replace one element by several fragments and back', () => {
		const whole = stroke('w');
		const fragments = [stroke('f1'), stroke('f2')];
		const document = documentWith(stroke('a'), whole, stroke('z'));
		const command: Command = {
			type: 'change-elements',
			removed: [{ index: 1, element: whole }],
			added: fragments.map((element, i) => ({ index: 1 + i, element })),
		};

		const next = applyCommand(document, command);
		const back = revertCommand(next, command);

		expect(ids(next)).toEqual(['a', 'f1', 'f2', 'z']);
		expect(ids(back)).toEqual(['a', 'w', 'z']);
	});

	it('leave timestamps and the input document untouched', () => {
		const document = documentWith(stroke('a'));
		const before = document.elements;

		const next = applyCommand(document, clearCommand(document));

		expect(next.createdAt).toBe(document.createdAt);
		expect(next.updatedAt).toBe(document.updatedAt);
		expect(document.elements).toBe(before);
		expect(ids(document)).toEqual(['a']);
	});
});

describe('replaceElementsCommand', () => {
	it('puts replacements where the original was, in their order', () => {
		const document = documentWith(stroke('a'), stroke('b'), stroke('c'));
		const parts = [stroke('b1'), stroke('b2')];

		const next = applyCommand(
			document,
			replaceElementsCommand(document, new Map([['b', parts]])),
		);

		expect(ids(next)).toEqual(['a', 'b1', 'b2', 'c']);
		expect(next.elements[1]).toBe(parts[0]);
	});

	it('removes elements whose replacement is empty', () => {
		const document = documentWith(stroke('a'), stroke('b'), stroke('c'));

		const next = applyCommand(
			document,
			replaceElementsCommand(
				document,
				new Map([
					['a', []],
					['c', []],
				]),
			),
		);

		expect(ids(next)).toEqual(['b']);
	});

	it('handles several replacements at once', () => {
		const document = documentWith(stroke('a'), stroke('b'), stroke('c'));
		const command = replaceElementsCommand(
			document,
			new Map([
				['a', [stroke('a1'), stroke('a2')]],
				['b', []],
				['c', [stroke('c1')]],
			]),
		);

		const next = applyCommand(document, command);
		const back = revertCommand(next, command);

		expect(ids(next)).toEqual(['a1', 'a2', 'c1']);
		expect(ids(back)).toEqual(['a', 'b', 'c']);
		back.elements.forEach((element, index) => {
			expect(element).toBe(document.elements[index]);
		});
	});

	it('is empty when nothing is replaced', () => {
		const document = documentWith(stroke('a'));

		expect(isEmptyCommand(replaceElementsCommand(document, new Map()))).toBe(
			true,
		);
	});
});

describe('diffCommand', () => {
	it('turns several steps into their net change, which applies and reverts exactly', () => {
		const before = documentWith(stroke('a'), stroke('b'), stroke('c'));
		const cut = applyCommand(
			before,
			replaceElementsCommand(
				before,
				new Map([['b', [stroke('b1'), stroke('b2')]]]),
			),
		);
		// A later step cuts one of the new pieces again.
		const after = applyCommand(
			cut,
			replaceElementsCommand(cut, new Map([['b1', [stroke('b3')]]])),
		);

		const change = diffCommand(before, after);

		expect(change.removed.map((entry) => entry.element.id)).toEqual(['b']);
		expect(change.added.map((entry) => entry.element.id)).toEqual(['b3', 'b2']);
		const applied = applyCommand(before, change);
		applied.elements.forEach((element, index) => {
			expect(element).toBe(after.elements[index]);
		});
		const reverted = revertCommand(applied, change);
		reverted.elements.forEach((element, index) => {
			expect(element).toBe(before.elements[index]);
		});
	});

	it('is empty when the elements end where they started', () => {
		const before = documentWith(stroke('a'));
		const added = applyCommand(
			before,
			addElementsCommand(before, [stroke('b')]),
		);
		const after = applyCommand(
			added,
			replaceElementsCommand(added, new Map([['b', []]])),
		);

		expect(isEmptyCommand(diffCommand(before, after))).toBe(true);
	});
});

describe('paperCommand', () => {
	it('changes only the paper, and reverting restores it', () => {
		const before = documentWith(stroke('a'));
		const command = paperCommand(before, {
			pattern: 'lines',
			color: '#ffffff',
		});

		const after = applyCommand(before, command);

		expect(after.paper).toEqual({ pattern: 'lines', color: '#ffffff' });
		expect(after.elements).toBe(before.elements);
		expect(revertCommand(after, command).paper).toBe(before.paper);
	});

	it('is empty when the paper stays the same', () => {
		const document = documentWith();

		expect(isEmptyCommand(paperCommand(document, { pattern: 'blank' }))).toBe(
			true,
		);
		expect(
			isEmptyCommand(
				paperCommand(document, { pattern: 'blank', color: '#ffffff' }),
			),
		).toBe(false);
	});
});
