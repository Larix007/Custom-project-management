// The model of a generated form: which fields it shows, in which groups,
// which are locked, the entries it starts from and what it writes when it is
// submitted (R-APP-68, R-CFG-22). Pure: the components only draw it.
import type { Rec } from '../../../domain/model/records';
import type { EntityDef, FieldDef } from '../../../domain/model/schema';
import { editText, type EntryContext } from '../../../domain/records/entry';
import { isSystemManaged, readDraft, type DraftContext, type DraftProblem } from '../../../domain/records/validate';
import { isEmptyValue, sameValue } from '../../../domain/data/values';

/** `create`: a new record; `edit`: an existing one; `view`: the same layout, nothing can be changed (read-only). */
export type FormMode = 'create' | 'edit' | 'view';

/** What the form holds for each field: the text typed, the value picked, the box checked. */
export type Draft = Record<string, unknown>;

export interface FormField {
  field: FieldDef;
  /** Shown but not changeable here. */
  locked: boolean;
}

export interface FormGroup {
  /** "" for the fields that name no group. */
  key: string;
  fields: FormField[];
}

export interface FormLayoutOptions {
  /** Fields left out of the form (filled by the context: the project of a task). */
  hidden?: readonly string[];
  /** Fields shown locked whatever the mode. */
  locked?: readonly string[];
  /**
   * Fields the engine computes that this form takes all the same (a start date derived from the end and the lead
   * time, typed in the form to compute the others): shown as entries; the host reads them, the form never writes them.
   */
  unlocked?: readonly string[];
  /** Keys of the fields in the order wanted (a layout of the workspace or of the user); the others follow in the order of the entity. */
  order?: readonly string[];
  /** Group of a field, by key ("" for none), over the one the entity gives. */
  groups?: Readonly<Record<string, string>>;
}

/** A field whose value identifies the record: typed at creation, locked afterwards (R-CFG-22, key locked in edit mode). */
export function isLockedOnEdit(field: FieldDef): boolean {
  return field.options?.lockOnEdit === true;
}

/** True when the form never shows the field. */
function isLeftOut(field: FieldDef, mode: FormMode, hidden: ReadonlySet<string>, unlocked: ReadonlySet<string> = new Set()): boolean {
  if (hidden.has(field.key) || field.kind === 'json' || field.options?.hidden === true) return true;
  // A value owned by the engine has nothing to show before the record exists, unless the form takes it.
  return mode === 'create' && isSystemManaged(field) && !unlocked.has(field.key);
}

export function isFieldLocked(field: FieldDef, mode: FormMode, locked: ReadonlySet<string> = new Set(), unlocked: ReadonlySet<string> = new Set()): boolean {
  if (mode === 'view' || locked.has(field.key)) return true;
  if (isSystemManaged(field)) return !unlocked.has(field.key);
  return mode === 'edit' && isLockedOnEdit(field);
}

/** The fields of the form in the order of the entity, gathered by group in order of first appearance. */
export function formGroups(def: EntityDef, mode: FormMode, options: FormLayoutOptions = {}): FormGroup[] {
  const hidden = new Set(options.hidden ?? []);
  const locked = new Set(options.locked ?? []);
  const unlocked = new Set(options.unlocked ?? []);
  const groups: FormGroup[] = [];
  const rank = new Map((options.order ?? []).map((key, index) => [key, index]));
  const after = rank.size;
  const ordered = rank.size === 0 ? def.fields
    : def.fields.map((field, index) => ({ field, at: rank.get(field.key) ?? after + index })).sort((a, b) => a.at - b.at).map((item) => item.field);
  for (const field of ordered) {
    if (isLeftOut(field, mode, hidden, unlocked)) continue;
    const key = options.groups?.[field.key] ?? field.group ?? '';
    let group = groups.find((candidate) => candidate.key === key);
    if (!group) {
      group = { key, fields: [] };
      groups.push(group);
    }
    group.fields.push({ field, locked: isFieldLocked(field, mode, locked, unlocked) });
  }
  return groups;
}

/** The keys of the fields the user cannot write in this form. */
export function lockedKeys(def: EntityDef, mode: FormMode, options: FormLayoutOptions = {}): string[] {
  const locked = new Set(options.locked ?? []);
  return def.fields.filter((field) => isFieldLocked(field, mode, locked, new Set(options.unlocked ?? []))).map((field) => field.key);
}

function entryOf(field: FieldDef, value: unknown, kinds: EntryContext['kinds']): unknown {
  switch (field.kind) {
    case 'bool': return value === true;
    case 'list': case 'ref': return isEmptyValue(value) ? null : String(value);
    case 'multilist': case 'multiref': return isEmptyValue(value) ? [] : (Array.isArray(value) ? value : [value]).map(String);
    default: return editText(field, value, { kinds });
  }
}

/**
 * The entries a form starts from: the values of the record, or at creation
 * the defaults of the fields and the values given by the context.
 */
export function initialDraft(
  def: EntityDef, record: Rec | undefined, preset: Record<string, unknown> = {}, kinds?: EntryContext['kinds'],
): Draft {
  const draft: Draft = {};
  for (const field of def.fields) {
    if (field.kind === 'json') continue;
    const value = record ? record[field.key]
      : Object.prototype.hasOwnProperty.call(preset, field.key) ? preset[field.key] : field.default;
    draft[field.key] = entryOf(field, value, kinds);
  }
  return draft;
}

/** True when an entry differs from the one the form started with. */
export function isDirty(initial: Draft, draft: Draft): boolean {
  const keys = new Set([...Object.keys(initial), ...Object.keys(draft)]);
  for (const key of keys) {
    const a = initial[key];
    const b = draft[key];
    if (Array.isArray(a) && Array.isArray(b)) {
      if (a.length !== b.length || a.some((item, index) => item !== b[index])) return true;
    } else if (a !== b) return true;
  }
  return false;
}

export type Submission =
  /** The values to write: all of them at creation, only those that changed in edit mode. */
  | { ok: true; values: Record<string, unknown> }
  | { ok: false; problems: DraftProblem[] };

export interface SubmitContext extends Omit<DraftContext, 'before' | 'locked'> {
  mode: FormMode;
  before?: Rec;
  layout?: FormLayoutOptions;
  /** Values the context imposes on a new record (its project, its parent). */
  preset?: Record<string, unknown>;
}

/**
 * Reads the whole form. Every problem is reported together; nothing is
 * written while one remains. In edit mode a value that did not change is not
 * written again, so an unchanged form writes nothing (R-APP-31).
 */
export function submitDraft(def: EntityDef, draft: Draft, ctx: SubmitContext): Submission {
  if (ctx.mode === 'view') return { ok: true, values: {} };
  const hidden = new Set(ctx.layout?.hidden ?? []);
  const typed: Draft = {};
  for (const [key, entry] of Object.entries(draft)) if (!hidden.has(key)) typed[key] = entry;
  if (ctx.mode === 'create') {
    // What the context imposes counts as entered: a hidden required field is filled.
    for (const [key, value] of Object.entries(ctx.preset ?? {})) if (hidden.has(key) || !(key in typed)) typed[key] = value;
    const reading = readDraft(def, typed, { lists: ctx.lists, refs: ctx.refs, kinds: ctx.kinds, monthFirst: ctx.monthFirst, locked: ctx.layout?.locked });
    if (reading.problems.length > 0) return { ok: false, problems: reading.problems };
    const values = { ...reading.values };
    for (const key of ctx.layout?.locked ?? []) if (ctx.preset && key in ctx.preset) values[key] = ctx.preset[key];
    return { ok: true, values };
  }
  const reading = readDraft(def, typed, {
    lists: ctx.lists, refs: ctx.refs, kinds: ctx.kinds, monthFirst: ctx.monthFirst, before: ctx.before, locked: lockedKeys(def, ctx.mode, ctx.layout),
  });
  if (reading.problems.length > 0) return { ok: false, problems: reading.problems };
  const values: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(reading.values)) {
    if (!sameValue(ctx.before?.[key], value)) values[key] = value;
  }
  return { ok: true, values };
}

/** The problem of each field, by key, and those of the record as a whole. */
export function problemsByField(problems: readonly DraftProblem[]): { byField: Record<string, string>; general: string[] } {
  const byField: Record<string, string> = {};
  const general: string[] = [];
  for (const problem of problems) {
    if (problem.field && byField[problem.field] === undefined) byField[problem.field] = problem.message;
    else if (!problem.field) general.push(problem.message);
  }
  return { byField, general };
}
