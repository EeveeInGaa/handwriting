import type { Command } from './commands';
import { applyCommand, revertCommand } from './commands';
import type { InkDocument } from './model';

/**
 * Default number of undo steps. Entries hold references to immutable elements,
 * never copies, so even a cleared large document costs little memory per entry.
 */
export const HISTORY_LIMIT = 100;

/** Everything one edit changed, as commands applied in order. A gesture records one command: its net change. */
export type HistoryEntry = readonly Command[];

/**
 * Undo and redo stacks as immutable data. The last item of each stack is the
 * next one to undo or redo.
 */
export type History = {
	readonly past: readonly HistoryEntry[];
	readonly future: readonly HistoryEntry[];
};

export const EMPTY_HISTORY: History = { past: [], future: [] };

/**
 * Adds an entry for a new edit. A new edit makes the redo stack meaningless, so
 * it is dropped. Beyond `limit` entries the oldest ones fall off.
 */
export function recordEntry(
	history: History,
	entry: HistoryEntry,
	limit: number,
): History {
	const past = [...history.past, entry];
	return { past: past.slice(Math.max(0, past.length - limit)), future: [] };
}

export function applyEntry(
	document: InkDocument,
	entry: HistoryEntry,
): InkDocument {
	return entry.reduce(applyCommand, document);
}

/** Reverts the commands in reverse order, so each one sees the document it was made for. */
export function revertEntry(
	document: InkDocument,
	entry: HistoryEntry,
): InkDocument {
	return entry.reduceRight(revertCommand, document);
}

export type HistoryStep = {
	readonly history: History;
	readonly entry: HistoryEntry;
};

/** Moves the newest entry from the undo to the redo stack. `undefined` when there is nothing to undo. */
export function takeUndo(history: History): HistoryStep | undefined {
	const entry = history.past.at(-1);
	if (entry === undefined) return undefined;
	return {
		history: {
			past: history.past.slice(0, -1),
			future: [...history.future, entry],
		},
		entry,
	};
}

/** Moves the newest entry from the redo to the undo stack. `undefined` when there is nothing to redo. */
export function takeRedo(history: History): HistoryStep | undefined {
	const entry = history.future.at(-1);
	if (entry === undefined) return undefined;
	return {
		history: {
			past: [...history.past, entry],
			future: history.future.slice(0, -1),
		},
		entry,
	};
}
