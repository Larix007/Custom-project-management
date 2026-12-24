// The batch creation of items: lines x types (port of Dom_Batch). Drafts are
// reviewed before anything is written: each gets a verdict; what exists is
// never touched. The texts are those of the wizard; the nouns come from the
// pack (the Tracker: PN Level, Activity Type, activity).
import type { Refusal } from '../model/records';
import { workRefusal } from './messages';

export interface BatchNouns { line: [string, string]; type: [string, string]; item: [string, string] }
export const BATCH_NOUNS: BatchNouns = { line: ['line', 'lines'], type: ['type', 'types'], item: ['item', 'items'] };

const counted = (n: number, [singular, plural]: [string, string]): string => (n === 1 ? `1 ${singular}` : `${n} ${plural}`);

/** F-SCH-36: the summary line of the wizard at each step. */
export function summaryText(lines: number, types: number, existing: number, refused: number, step: number, removed = 0, nouns: BatchNouns = BATCH_NOUNS): string {
  if (lines <= 0) return `No ${nouns.line[0]} selected.`;
  if (types <= 0) {
    return step < 2 ? `${counted(lines, nouns.line)} selected: choose ${nouns.type[1]} next.`
      : `${counted(lines, nouns.line)} selected, no ${nouns.type[0]} yet: add at least one from Available ${nouns.type[1]}.`;
  }
  const total = lines * types;
  const refusedShown = step < 3 ? 0 : refused;
  const toCreate = Math.max(0, total - existing - refusedShown - removed);
  let text = `${counted(lines, nouns.line)} x ${counted(types, nouns.type)} = ${counted(total, nouns.item)}: ${toCreate} to create`;
  if (existing === 1) text += ', 1 already exists (not changed)';
  else if (existing > 1) text += `, ${existing} already exist (not changed)`;
  if (removed > 0) text += `, ${removed} removed`;
  if (refusedShown > 0) text += `, ${refusedShown} refused`;
  return text;
}

export type MergeStep = 'add' | 'rebuild' | 'keep' | 'removed';

/**
 * R-SCH-128: the drafts after Back / Next: an edited draft is kept, one not edited is built again
 * with the values of now, a new pair is added, a pair no longer selected goes, a row removed in
 * the review stays removed while its pair stays selected.
 */
export function mergeKeys(wanted: readonly string[], existing: ReadonlySet<string>, edited: ReadonlySet<string>, removed: ReadonlySet<string>) {
  const plan = new Map<string, MergeStep>();
  let added = 0;
  let keptEdits = 0;
  for (const key of wanted) {
    if (plan.has(key)) continue;
    if (removed.has(key)) plan.set(key, 'removed');
    else if (existing.has(key) && edited.has(key)) { plan.set(key, 'keep'); keptEdits++; }
    else if (existing.has(key)) plan.set(key, 'rebuild');
    else { plan.set(key, 'add'); added++; }
  }
  const dropped = [...existing].filter((key) => !plan.has(key) && !removed.has(key)).length;
  return { plan, added, dropped, keptEdits };
}

/** R-SCH-128: what the merge says, only when edits were kept. */
export function mergeMessage(added: number, dropped: number, keptEdits: number, nouns: BatchNouns = BATCH_NOUNS): string {
  if (keptEdits <= 0) return '';
  let text = added > 0 ? `${counted(added, nouns.item)} added` : '';
  if (dropped > 0) text = text !== '' ? `${text}, ${dropped} removed` : `${counted(dropped, nouns.item)} removed`;
  return text === '' ? 'Your edits were kept.' : `${text}; your edits were kept.`;
}

export type Verdict = 'new' | 'edited' | 'exists' | 'refused';

/** R-SCH-129: the verdict of a draft: what exists wins, then a problem, then an edit. */
export const verdictOf = (exists: boolean, hasProblem: boolean, edited: boolean): Verdict => (exists ? 'exists' : hasProblem ? 'refused' : edited ? 'edited' : 'new');
/** The order of the review: the refused first, what exists last. */
export const verdictOrder = (verdict: Verdict): number => ({ refused: 0, new: 1, edited: 2, exists: 3 })[verdict];
export const isToCreate = (verdict: Verdict): boolean => verdict === 'new' || verdict === 'edited';

/** R-SCH-129: the same label twice in a batch is refused the second time. */
export function duplicateProblem(seen: Set<string>, label: string): Refusal | null {
  if (seen.has(label)) return workRefusal('WORK_BATCH_DUPLICATE', { label });
  seen.add(label);
  return null;
}

/** Captions of the wizard (F-SCH-35..37). */
export const createCaption = (n: number, nouns: BatchNouns = BATCH_NOUNS): string => (n <= 0 ? `Create ${cap(nouns.item[1])}` : `Create ${n === 1 ? `1 ${cap(nouns.item[0])}` : `${n} ${cap(nouns.item[1])}`}`);
export const removeCaption = (n: number): string => (n > 1 ? `Remove ${n} Rows` : 'Remove');
export const alreadyOnText = (count: number, total: number): string => (count <= 0 ? '' : `${count} of ${total}`);
export const listCaption = (title: string, shown: number, total: number): string => (shown === total ? `${title} (${total})` : `${title} (${shown} of ${total})`);
export const refusedBanner = (n: number, nouns: BatchNouns = BATCH_NOUNS): string => (n <= 0 ? '' : n === 1
  ? `1 ${nouns.item[0]} is refused: fix it with Edit... or remove it, then Create.` : `${n} ${nouns.item[1]} are refused: fix them with Edit... or remove them, then Create.`);
export const nothingText = (existing: number, rows: number, nouns: BatchNouns = BATCH_NOUNS): string =>
  (rows > 0 && existing === rows ? `Nothing to create: every ${nouns.item[0]} already exists.` : 'Nothing to create.');
export const editedNote = (n: number, nouns: BatchNouns = BATCH_NOUNS): string => (n <= 0 ? '' : n === 1
  ? `1 ${nouns.item[0]} edited in Review keeps its values; the values here apply to the others.` : `${n} ${nouns.item[1]} edited in Review keep their values; the values here apply to the others.`);

const cap = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
