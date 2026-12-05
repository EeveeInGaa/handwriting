import type { DocumentElement, InkDocument, Paper } from './model';

/** An element together with its position in the element list. */
export type PositionedElement = {
	readonly index: number;
	readonly element: DocumentElement;
};

/**
 * One change to the element list, stored as plain data so it can be applied,
 * reverted and inspected without hidden state.
 *
 * Every edit is expressed as removing some elements and adding others: drawing
 * only adds, clearing only removes, and replacing an element (for example with
 * a moved copy under the same id) does both. `removed` holds positions in the
 * list before the change, `added` positions in the list after it, so reverting
 * puts every element back exactly where it was.
 *
 * The elements are kept as objects, never copied. Redo therefore restores the
 * same objects with the same ids, and caches keyed by element identity stay valid.
 */
export type ElementsCommand = {
	readonly type: 'change-elements';
	readonly removed: readonly PositionedElement[];
	readonly added: readonly PositionedElement[];
};

/** Changes the paper of the page. It holds both values, so reverting needs no lookup. */
export type PaperCommand = {
	readonly type: 'change-paper';
	readonly before: Paper;
	readonly after: Paper;
};

export type Command = ElementsCommand | PaperCommand;

function samePaper(a: Paper, b: Paper): boolean {
	return a.pattern === b.pattern && a.color === b.color;
}

/** A command that changes nothing. Such commands never become history entries. */
export function isEmptyCommand(command: Command): boolean {
	if (command.type === 'change-paper') {
		return samePaper(command.before, command.after);
	}
	return command.removed.length === 0 && command.added.length === 0;
}

function withoutEntries(
	elements: readonly DocumentElement[],
	entries: readonly PositionedElement[],
): readonly DocumentElement[] {
	if (entries.length === 0) return elements;
	const ids = new Set(entries.map((entry) => entry.element.id));
	return elements.filter((element) => !ids.has(element.id));
}

/**
 * Inserting in ascending index order lands each element on its recorded
 * position, because every earlier position is already filled.
 */
function withEntries(
	elements: readonly DocumentElement[],
	entries: readonly PositionedElement[],
): readonly DocumentElement[] {
	if (entries.length === 0) return elements;
	const result = [...elements];
	const ascending = [...entries].sort((a, b) => a.index - b.index);
	for (const { index, element } of ascending) {
		result.splice(index, 0, element);
	}
	return result;
}

/**
 * Applies a command to the elements. Timestamps are left alone: the editor
 * store sets `updatedAt` with its clock. Commands are only valid on the
 * document they were created for, which the history guarantees by applying
 * and reverting them strictly in order.
 */
export function applyCommand(
	document: InkDocument,
	command: Command,
): InkDocument {
	if (command.type === 'change-paper') {
		return { ...document, paper: command.after };
	}
	const elements = withEntries(
		withoutEntries(document.elements, command.removed),
		command.added,
	);
	return { ...document, elements };
}

/** Exact inverse of `applyCommand`. */
export function revertCommand(
	document: InkDocument,
	command: Command,
): InkDocument {
	if (command.type === 'change-paper') {
		return { ...document, paper: command.before };
	}
	const elements = withEntries(
		withoutEntries(document.elements, command.added),
		command.removed,
	);
	return { ...document, elements };
}

/**
 * Appends elements on top of the existing ones. A pen gesture whose stroke was
 * clipped into several runs adds all of them with one command.
 */
export function addElementsCommand(
	document: InkDocument,
	elements: readonly DocumentElement[],
): ElementsCommand {
	const start = document.elements.length;
	return {
		type: 'change-elements',
		removed: [],
		added: elements.map((element, offset) => ({
			index: start + offset,
			element,
		})),
	};
}

/**
 * Replaces elements by others in their place, keyed by the id of the element
 * they replace. An empty list removes the element. Replacements keep the
 * stacking order: they sit where the original sat, in the given order.
 */
export function replaceElementsCommand(
	document: InkDocument,
	replacements: ReadonlyMap<string, readonly DocumentElement[]>,
): ElementsCommand {
	const removed: PositionedElement[] = [];
	const added: PositionedElement[] = [];
	let position = 0;
	document.elements.forEach((element, index) => {
		const replacement = replacements.get(element.id);
		if (replacement === undefined) {
			position++;
			return;
		}
		removed.push({ index, element });
		for (const next of replacement)
			added.push({ index: position++, element: next });
	});
	return { type: 'change-elements', removed, added };
}

/**
 * The net change from `before` to `after` as one command: the elements that
 * left and the elements that arrived, compared by identity. Elements in both
 * must keep their relative order, which every command here guarantees, because
 * commands only remove and insert. Applying the result to `before` gives
 * `after`, and reverting it gives `before` again.
 *
 * A gesture uses it to record only its result. An element it added and then
 * replaced again, such as a fragment cut a second time, is not in either
 * document and so does not stay in the history.
 */
export function diffCommand(
	before: InkDocument,
	after: InkDocument,
): ElementsCommand {
	const kept = new Set<DocumentElement>(after.elements);
	const old = new Set<DocumentElement>(before.elements);
	const removed: PositionedElement[] = [];
	const added: PositionedElement[] = [];
	before.elements.forEach((element, index) => {
		if (!kept.has(element)) removed.push({ index, element });
	});
	after.elements.forEach((element, index) => {
		if (!old.has(element)) added.push({ index, element });
	});
	return { type: 'change-elements', removed, added };
}

/**
 * Removes every element. The paper stays, as the lines of a notebook page stay
 * when it is erased. On an empty document the command is empty.
 */
export function clearCommand(document: InkDocument): ElementsCommand {
	return {
		type: 'change-elements',
		removed: document.elements.map((element, index) => ({ index, element })),
		added: [],
	};
}

/** Gives the page another paper. Choosing the paper it already has is an empty command. */
export function paperCommand(
	document: InkDocument,
	paper: Paper,
): PaperCommand {
	return { type: 'change-paper', before: document.paper, after: paper };
}
