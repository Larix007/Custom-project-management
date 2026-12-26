// The sentences of a batch creation (R-SMX-94, F-SCH-36, F-SCH-37): lines x
// types, what exists already, what was removed in the review, what is
// refused, what will be created. Pure: the nouns and the sentences come from
// the pack. The one place of the rule: the texts of batch.ts are
// these sentences with the nouns of the engine.
import { fillTemplate } from '../util/text';

export interface BatchCounts {
  lines: number;
  types: number;
  /** Pairs that already have their item: never changed. */
  exists: number;
  refused: number;
  /** Rows taken out in the review, whatever they would have been: they are not created (Dom_Batch.SummaryText). */
  removed?: number;
  /** The step of the wizard: the first one says what comes next, and only the last one knows what is refused. */
  step?: number;
}

/** A noun as "one|many". */
export interface BatchWords {
  line: string;
  type: string;
  item: string;
  noLine: string;
  /** With {lines}. */
  noType: string;
  /** With {lines}: the same at the first step, where the types come next; `noType` when absent. */
  noTypeYet?: string;
  /** With {lines}, {types}, {items}, {create}. */
  total: string;
  existsOne: string;
  /** With {count}. */
  exists: string;
  /** With {count}. */
  removed?: string;
  /** With {count}. */
  refused: string;
}

const fill = fillTemplate;

/** "1 PN Level", "4 PN Levels". */
export function counted(count: number, noun: string): string {
  const [one, many] = noun.split('|');
  return `${count} ${count === 1 ? one : many ?? one}`;
}

/** The refused are known at the last step only (F-SCH-37). */
const refusedShown = (counts: BatchCounts): number => ((counts.step ?? 3) < 3 ? 0 : counts.refused);

/** What remains to create: never below zero. */
export function batchToCreate(counts: BatchCounts): number {
  return Math.max(0, counts.lines * counts.types - counts.exists - refusedShown(counts) - (counts.removed ?? 0));
}

export function batchSummary(counts: BatchCounts, words: BatchWords): string {
  if (counts.lines <= 0) return words.noLine;
  if (counts.types <= 0) return fill((counts.step ?? 3) < 2 ? words.noTypeYet ?? words.noType : words.noType, { lines: counted(counts.lines, words.line) });
  const total = counts.lines * counts.types;
  let text = fill(words.total, { lines: counted(counts.lines, words.line), types: counted(counts.types, words.type), items: counted(total, words.item), create: batchToCreate(counts) });
  if (counts.exists === 1) text += words.existsOne;
  else if (counts.exists > 1) text += fill(words.exists, { count: counts.exists });
  if ((counts.removed ?? 0) > 0) text += fill(words.removed ?? ', {count} removed', { count: counts.removed });
  if (refusedShown(counts) > 0) text += fill(words.refused, { count: refusedShown(counts) });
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
