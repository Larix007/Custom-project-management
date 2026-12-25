// The question asked before a deletion: what leaves with the record, in
// numbers, and where it comes back (Dom_Deleted.DeleteProjectQuestion and
// CascadeText). The sentences are those of the engine; a pack words them for
// one entity under `<key>.<entity>` (the exact wording of the Tracker): the
// screen chooses them, this rule puts them together.
import type { ImpactReport } from '../model/records';
import type { EntityDef } from '../model/schema';

/** A label read as a common noun: "Activities" → "activities", "PN Levels" stays (it holds an acronym). */
export function nounOf(label: string): string {
  return /(^|\s)[A-Z]{2,}/.test(label) ? label : label.toLowerCase();
}

/**
 * "- 1 PN Level\n- 5 activities\n- 2 tasks": what is deleted with the selection, one line per kind in
 * the order of the schema, a kind without record left out; "" when nothing goes with it.
 */
export function cascadeText(impact: ImpactReport, root: string, selected: number, schema: readonly EntityDef[]): string {
  const lines: string[] = [];
  for (const def of schema) {
    const count = (impact.counts[def.key] ?? 0) - (def.key === root ? selected : 0);
    if (count === 1) lines.push(`- 1 ${nounOf(def.label)}`);
    else if (count > 1) lines.push(`- ${count} ${nounOf(def.labelPlural)}`);
  }
  return lines.join('\n');
}

/** The sentences of the question, chosen by the screen in the language of the user (a pack words them for one entity). */
export interface DeleteSentences {
  /** "Delete the project 'P1'?", or the sentence for several records. */
  ask: string;
  /** What introduces the cascade, with its lines: "It leaves every view and list, with:\n- 2 PN Levels". */
  withCascade: string;
  /** Said when nothing leaves with the record, where the pack has a sentence for it. */
  alone?: string;
  /** Where it comes back, or that it does not. */
  after: string;
  /** True when the pack words the question for this entity: its paragraphs are set apart, as in the Tracker. */
  spaced?: boolean;
}

/**
 * The whole question (Dom_Deleted.DeleteProjectQuestion): what is asked, what leaves with it,
 * what the features have to say of what these records carry, and where it comes back.
 */
export function deleteQuestion(sentences: DeleteSentences, cascade: string, warnings: readonly string[] = []): string {
  const gap = sentences.spaced ? [''] : [];
  const lines = [sentences.ask];
  if (cascade.length > 0) lines.push(...gap, sentences.withCascade);
  else if (sentences.alone) lines.push(...gap, sentences.alone);
  if (warnings.length > 0) lines.push('', ...warnings, '');
  else lines.push(...gap);
  lines.push(sentences.after);
  return lines.join('\n');
}

/** The sentences a pack may word for one entity (`records.<name>.<entity>`). */
export type OwnDeleteSentence = 'deleteOne' | 'deleteMany' | 'deleteWith' | 'deleteAlone' | 'deleteRestorable' | 'deleteForGood';

/**
 * The question of a Delete in the words of the user: the sentences of the screen (`general`), or those the pack
 * gives for this entity (`own`). A pack that words what follows the question (R-BUD-88: what the budget entries
 * keep of a purchase order) gets it set apart by an empty line, as the Tracker writes it.
 */
export function wordedDeleteQuestion(
  own: (sentence: OwnDeleteSentence) => string | undefined, general: { ask: string; withCascade: string; after: string },
  input: { one: boolean; restorable: boolean; cascade: string; warnings?: readonly string[] },
): string {
  const ownAfter = own(input.restorable ? 'deleteRestorable' : 'deleteForGood');
  const ownWith = own('deleteWith');
  return deleteQuestion({
    ask: own(input.one ? 'deleteOne' : 'deleteMany') ?? general.ask,
    withCascade: ownWith ?? general.withCascade,
    alone: own('deleteAlone'),
    after: ownAfter ?? general.after,
    spaced: ownWith !== undefined || ownAfter !== undefined,
  }, input.cascade, input.warnings ?? []);
}
