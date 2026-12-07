import type { Command } from './commands';
import { applyCommand, revertCommand } from './commands';
import type { InkDocument } from './model';

/** Default number of undo steps. */
export const HISTORY_LIMIT = 100;

/**
 * How many samples the undo steps may keep alive beyond the page. Moving,
 * rotating, scaling or mirroring replaces every selected stroke, so a hundred
 * such edits of a full page would hold a hundred copies of it. A retained
 * sample and its derived geometry take roughly 400 bytes, which puts the
 * ceiling at a few hundred megabytes.
 */
export const HISTORY_SAMPLE_BUDGET = 1_000_000;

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
 * The samples of the elements an entry removed. The page no longer holds those
 * elements, so the entry is what keeps them in memory; added elements are on
 * the page. A restyled stroke shares its samples with the old one but gets
 * derived geometry of its own, so it counts like any other.
 */
function removedSamples(entry: HistoryEntry): number {
	let samples = 0;
	for (const command of entry) {
		for (const { element } of command.removed)
			samples += element.samples.length;
	}
	return samples;
}

/**
 * Adds an entry for a new edit. A new edit makes the redo stack meaningless, so
 * it is dropped. Beyond `limit` entries, or beyond `sampleBudget` removed
 * samples, the oldest ones fall off. The newest entry always stays, so the
 * last edit can be undone however large it is.
 */
export function recordEntry(
	history: History,
	entry: HistoryEntry,
	limit: number,
	sampleBudget: number = HISTORY_SAMPLE_BUDGET,
): History {
	const past = [...history.past, entry];
	const oldest = Math.max(0, past.length - limit);
	let first = past.length;
	let held = 0;
	while (first > oldest) {
		const candidate = past[first - 1];
		if (candidate === undefined) break;
		held += removedSamples(candidate);
		if (held > sampleBudget && first < past.length) break;
		first--;
	}
	return { past: past.slice(first), future: [] };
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
