// The summary of a batch creation from a matrix (R-SMX-94): lines x types,
// what exists already, what is refused, what will be created. Pure: the
// nouns and the sentences come from the pack.
import { fillTemplate } from '../util/text';

export interface BatchCounts {
  lines: number;
  types: number;
  /** Pairs that already have their item: never changed. */
  exists: number;
  refused: number;
}

/** A noun as "one|many". */
export interface BatchWords {
  line: string;
  type: string;
  item: string;
  noLine: string;
  /** With {lines}. */
  noType: string;
  /** With {lines}, {types}, {items}, {create}. */
  total: string;
  existsOne: string;
  /** With {count}. */
  exists: string;
  /** With {count}. */
  refused: string;
}

const fill = fillTemplate;

/** "1 PN Level", "4 PN Levels". */
export function counted(count: number, noun: string): string {
  const [one, many] = noun.split('|');
  return `${count} ${count === 1 ? one : many ?? one}`;
}

/** What remains to create: never below zero. */
export function batchToCreate(counts: BatchCounts): number {
  return Math.max(0, counts.lines * counts.types - counts.exists - counts.refused);
}

export function batchSummary(counts: BatchCounts, words: BatchWords): string {
  if (counts.lines <= 0) return words.noLine;
  if (counts.types <= 0) return fill(words.noType, { lines: counted(counts.lines, words.line) });
  const total = counts.lines * counts.types;
  let text = fill(words.total, { lines: counted(counts.lines, words.line), types: counted(counts.types, words.type), items: counted(total, words.item), create: batchToCreate(counts) });
  if (counts.exists === 1) text += words.existsOne;
  else if (counts.exists > 1) text += fill(words.exists, { count: counts.exists });
  if (counts.refused > 0) text += fill(words.refused, { count: counts.refused });
  return text;
}

/** The words of what Back then Next changed (R-SCH-128): `added` and `removed` take {items}, `removedAlso` {count}, `changed` {changes}. */
export interface MergeWords { item: string; kept: string; changed: string; added: string; removed: string; removedAlso: string }

/**
 * R-SMX-94, R-SCH-128 (Dom_Batch.MergeMessage): said only when edits were kept: "2 activities added, 1 removed;
 * your edits were kept.", "1 activity removed; your edits were kept.", "Your edits were kept.".
 */
export function mergeText(added: number, dropped: number, keptEdits: number, words: MergeWords): string {
  if (keptEdits <= 0) return '';
  let changes = added > 0 ? fill(words.added, { items: counted(added, words.item), count: added }) : '';
  if (dropped > 0) changes = changes !== '' ? `${changes}, ${fill(words.removedAlso, { count: dropped })}` : fill(words.removed, { items: counted(dropped, words.item), count: dropped });
  return changes === '' ? words.kept : fill(words.changed, { changes });
}
