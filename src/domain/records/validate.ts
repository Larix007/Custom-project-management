// Validation of a whole record before it is written: every problem is found
// and listed together ("Please correct the following errors:"), instead of
// stopping at the first one as the store's own constraints do (R-CFG-22 list
// forms, R-APP-68). The store still checks everything again in the transaction.
import type { Rec } from '../model/records';
import type { EntityDef, FieldDef } from '../model/schema';
import type { ListLookup } from '../model/reading';
import { isEmptyValue, kindProblem, kindProblemParams } from '../data/values';
import { listKey } from '../util/text';
import { parseEntry, type EntryContext } from './entry';

/** The Tracker's heading of a cumulative refusal. */
export const ERRORS_HEADING = 'Please correct the following errors:';

export interface DraftProblem {
  /** Key of the field at fault; absent for a problem of the record as a whole. */
  field?: string;
  code: string;
  /** The problem in English; `code` and `params` let the interface say it in its own language. */
  message: string;
  params?: Record<string, unknown>;
}

export interface DraftReading {
  /** The values read from the entries that could be read, by field key. */
  values: Record<string, unknown>;
  problems: DraftProblem[];
}

export interface DraftContext extends Omit<EntryContext, 'lists'> {
  lists?: Pick<ListLookup, 'resolve' | 'def' | 'label' | 'offered'>;
  /** The record being edited: a value it already carries is kept even when it is no longer offered (R-CFG-46). */
  before?: Rec;
  /** Fields the user cannot write here (locked in edit mode): their entries are ignored. */
  locked?: readonly string[];
}

/** True for a field the user never types: owned by the engine or computed. */
export function isSystemManaged(field: FieldDef): boolean {
  return field.readOnly === true || field.derived !== undefined;
}

/** The first value of the entry that the list no longer offers; undefined when all are offered or held. */
function notOffered(field: FieldDef, value: unknown, ctx: DraftContext): string | undefined {
  if (!ctx.lists || isEmptyValue(value)) return undefined;
  const listId = field.list ?? '';
  if (ctx.lists.def(listId)?.strict === false) return undefined;
  const held = ctx.before?.[field.key];
  const heldKeys = (Array.isArray(held) ? held : [held]).map(listKey);
  for (const item of Array.isArray(value) ? value : [value]) {
    // What the record already carries stays, whatever the list offers today.
    if (heldKeys.includes(listKey(item))) continue;
    const offered = ctx.lists.offered(listId).some((entry) => listKey(entry.value) === listKey(item));
    if (!offered) return String(item);
  }
  return undefined;
}

/**
 * A reference the record already holds stays readable while it is edited, even when what it names is no longer
 * offered (deleted since and restorable, or deactivated): the record is still saved, as the store itself leaves
 * an unchanged link alone. A NEW link to it is still refused.
 */
function keepingHeld(field: FieldDef, ctx: DraftContext): DraftContext {
  const refs = ctx.refs;
  if (!ctx.before || !refs || (field.kind !== 'ref' && field.kind !== 'multiref')) return ctx;
  const value = ctx.before[field.key];
  const held = (Array.isArray(value) ? value : [value]).filter((id): id is string => typeof id === 'string' && id !== '');
  if (held.length === 0) return ctx;
  return {
    ...ctx,
    refs: (asked) => {
      const options = refs(asked);
      return asked.key !== field.key ? options : [...options, ...held.filter((id) => !options.some((option) => option.id === id)).map((id) => ({ id, label: id }))];
    },
  };
}

/**
 * Reads the entries of a form (typed texts or values, by field key) and
 * checks the record they would make. Fields absent from the draft keep the
 * value of the record being edited, or their default at creation.
 */
export function readDraft(def: EntityDef, draft: Record<string, unknown>, ctx: DraftContext = {}): DraftReading {
  const values: Record<string, unknown> = {};
  const problems: DraftProblem[] = [];
  const locked = new Set(ctx.locked ?? []);
  for (const field of def.fields) {
    const typed = Object.prototype.hasOwnProperty.call(draft, field.key) && !locked.has(field.key) && !isSystemManaged(field);
    let value: unknown;
    if (typed) {
      const entry = parseEntry(field, draft[field.key], keepingHeld(field, ctx));
      if (!entry.ok) {
        // `variant`: a pack words the refusal of one field of one entity (R-CFG-17: the default lead time of a type).
        problems.push({ field: field.key, code: entry.code, message: entry.problem, params: { ...entry.params, variant: `${def.key}.${field.key}` } });
        continue;
      }
      value = entry.value;
      values[field.key] = value;
    } else {
      value = ctx.before ? ctx.before[field.key] : field.default;
    }
    if (isSystemManaged(field)) continue;
    if (field.required && isEmptyValue(value)) {
      problems.push({
        field: field.key, code: 'REQUIRED', message: `${field.label} is required.`, params: { label: field.label, variant: `${def.key}.${field.key}` },
      });
      continue;
    }
    if (!typed) continue;
    const kind = kindProblem(field, value);
    if (kind) {
      problems.push({
        field: field.key, code: 'INVALID_VALUE', message: `${field.label}: ${kind}.`,
        params: { label: field.label, ...kindProblemParams(field, value), variant: `${def.key}.${field.key}` },
      });
      continue;
    }
    if (field.kind === 'list' || field.kind === 'multilist') {
      const gone = notOffered(field, value, ctx);
      if (gone !== undefined) {
        problems.push({
          field: field.key, code: 'NOT_OFFERED', params: { label: field.label, value: gone },
          message: `${field.label}: '${gone}' is no longer offered. Choose another value.`,
        });
      }
    }
  }
  return { values, problems };
}

/** The problems as one text: the heading, an empty line, one problem per line. */
export function problemsText(problems: readonly DraftProblem[], heading: string = ERRORS_HEADING): string {
  if (problems.length === 0) return '';
  return `${heading}\n\n${problems.map((problem) => problem.message).join('\n')}`;
}

/**
 * Reads ONE entry of an existing record (a cell edited in a grid, a pasted
 * value) with the checks of the whole form: the cell and the form refuse and
 * accept the same entries.
 */
export function readField(
  def: EntityDef, key: string, typed: unknown, ctx: DraftContext = {},
): { ok: true; value: unknown } | { ok: false; problem: DraftProblem } {
  const reading = readDraft(def, { [key]: typed }, ctx);
  // Another field left empty long ago is not this entry's problem.
  const problem = reading.problems.find((candidate) => candidate.field === key);
  return problem ? { ok: false, problem } : { ok: true, value: reading.values[key] };
}
