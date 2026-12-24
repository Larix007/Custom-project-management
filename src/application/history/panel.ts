// The history as the panel shows it (architecture § 8 bis A): one line per
// gesture - who, when, what, how many records of each kind - its detail record
// by record and field by field, and the filters of the list. Pure functions
// over the history the store hands out: no screen, no clock.
import { isDeleted } from '../../domain/data/deleted';
import { isEmptyValue, sameValue } from '../../domain/data/values';
import { SYSTEM_FIELDS, type History, type HistoryEntry, type Rec, type RecChange } from '../../domain/model/records';
import type { EntityDef, FieldDef } from '../../domain/model/schema';
import { containerField, foldText, recordTitle } from '../../domain/records';

const SYSTEM = new Set(SYSTEM_FIELDS);

export type LineState = 'done' | 'undone';
/** What a gesture did to a record; a soft deletion and its restoration are told apart from an edit. */
export type ChangeOp = 'insert' | 'update' | 'remove' | 'delete' | 'restore';

export interface EntityCount {
  entity: string;
  label: string;
  count: number;
}

export interface HistoryLine {
  id: string;
  /** `undone`: the gesture waits in the redo list. */
  state: LineState;
  label: string;
  by: string;
  at: string;
  system: boolean;
  /** Rapid edits of one cell this line stands for (1 when it is a single gesture). */
  merged: number;
  records: number;
  counts: EntityCount[];
  /** The configuration (custom fields, overrides) was changed by the gesture. */
  config: boolean;
  /** Gestures made after this one and still applied: what "undo up to here" undoes with it. */
  later: number;
  entry: HistoryEntry;
}

export interface FieldChange {
  key: string;
  label: string;
  field?: FieldDef;
  before: unknown;
  after: unknown;
}

export interface ChangeDetail {
  entity: string;
  entityLabel: string;
  id: string;
  title: string;
  op: ChangeOp;
  fields: FieldChange[];
}

export interface HistoryFilter {
  entity?: string;
  /** Id of a project: the gestures that wrote the project or a record it contains. */
  project?: string;
  user?: string;
  text?: string;
}

export interface PanelContext {
  entityDef(entity: string): EntityDef | undefined;
  /** The entity whose records are the projects. */
  projectEntity?: string;
}

function opOf(change: RecChange): ChangeOp {
  if (!change.before) return 'insert';
  if (!change.after) return 'remove';
  if (isDeleted(change.after) && !isDeleted(change.before)) return 'delete';
  if (isDeleted(change.before) && !isDeleted(change.after)) return 'restore';
  return 'update';
}

function countsOf(entry: HistoryEntry, ctx: PanelContext): EntityCount[] {
  const counts = new Map<string, number>();
  for (const change of entry.changes) counts.set(change.entity, (counts.get(change.entity) ?? 0) + 1);
  return Array.from(counts, ([entity, count]) => {
    const def = ctx.entityDef(entity);
    return { entity, count, label: def ? (count === 1 ? def.label : def.labelPlural) : entity };
  });
}

function lineOf(entry: HistoryEntry, state: LineState, later: number, ctx: PanelContext): HistoryLine {
  const gesture = entry.gesture;
  return {
    id: gesture.id ?? '', state, label: gesture.label, by: gesture.by ?? '', at: gesture.at ?? '', system: gesture.system === true,
    merged: gesture.merged ?? 1, records: gesture.records ?? entry.changes.length, counts: countsOf(entry, ctx),
    config: (entry.meta?.length ?? 0) > 0, later, entry,
  };
}

/**
 * The lines of the panel, the most recent first: the undone gestures (the
 * next to redo last of them), then the applied ones.
 */
export function historyLines(history: History, ctx: PanelContext): HistoryLine[] {
  const undone = history.redo.map((entry) => lineOf(entry, 'undone', 0, ctx));
  const done = history.undo.map((entry, index) => lineOf(entry, 'done', history.undo.length - 1 - index, ctx)).reverse();
  return [...undone, ...done];
}

/** The project a written record belongs to: itself when it is a project, else its container. */
function projectOf(change: RecChange, ctx: PanelContext): string | undefined {
  if (!ctx.projectEntity) return undefined;
  if (change.entity === ctx.projectEntity) return change.id;
  const def = ctx.entityDef(change.entity);
  const field = def ? containerField(def, ctx.projectEntity) : undefined;
  const rec = change.after ?? change.before;
  const held = field && rec ? rec[field] : undefined;
  return typeof held === 'string' && held.length > 0 ? held : undefined;
}

function textsOf(line: HistoryLine, ctx: PanelContext): string[] {
  const texts = [line.label, line.by, ...line.counts.map((count) => count.label)];
  for (const change of line.entry.changes) {
    const def = ctx.entityDef(change.entity);
    const rec = change.after ?? change.before;
    if (def && rec) texts.push(recordTitle(def, rec));
  }
  return texts;
}

/** The lines a filter keeps: every criterion given must hold. */
export function filterLines(lines: readonly HistoryLine[], filter: HistoryFilter, ctx: PanelContext): HistoryLine[] {
  const words = foldText(filter.text ?? '').split(/\s+/).filter((word) => word.length > 0);
  return lines.filter((line) => {
    if (filter.entity && !line.entry.changes.some((change) => change.entity === filter.entity)) return false;
    if (filter.user && line.by !== filter.user) return false;
    if (filter.project && !line.entry.changes.some((change) => projectOf(change, ctx) === filter.project)) return false;
    if (words.length === 0) return true;
    const haystack = foldText(textsOf(line, ctx).join(' '));
    return words.every((word) => haystack.includes(word));
  });
}

/** What the filters of the panel offer: the entities and the users met in the history. */
export function filterChoices(lines: readonly HistoryLine[], ctx: PanelContext): { entities: { key: string; label: string }[]; users: string[] } {
  const entities = new Map<string, string>();
  const users = new Set<string>();
  for (const line of lines) {
    if (line.by) users.add(line.by);
    for (const count of line.counts) entities.set(count.entity, ctx.entityDef(count.entity)?.labelPlural ?? count.entity);
  }
  return {
    entities: Array.from(entities, ([key, label]) => ({ key, label })).sort((a, b) => a.label.localeCompare(b.label)),
    users: Array.from(users).sort((a, b) => a.localeCompare(b)),
  };
}

function writtenFields(def: EntityDef | undefined, change: RecChange): FieldChange[] {
  const before: Rec | undefined = change.before;
  const after: Rec | undefined = change.after;
  const keys = new Set<string>();
  for (const rec of [before, after]) if (rec) for (const key of Object.keys(rec)) keys.add(key);
  const fields: FieldChange[] = [];
  // In the order of the entity, as the form shows them; fields the schema no longer has come last.
  const rank = (key: string): number => {
    const index = def ? def.fields.findIndex((candidate) => candidate.key === key) : -1;
    return index < 0 ? Number.MAX_SAFE_INTEGER : index;
  };
  for (const key of Array.from(keys).sort((x, y) => rank(x) - rank(y))) {
    if (SYSTEM.has(key)) continue;
    const field = def?.fields.find((candidate) => candidate.key === key);
    // A computed field follows the others: it is not what the gesture wrote.
    if (field?.derived) continue;
    const from = before?.[key];
    const to = after?.[key];
    if (before && after ? sameValue(from, to) : isEmptyValue(before ? from : to)) continue;
    fields.push({ key, label: field?.label ?? key, ...(field ? { field } : {}), before: from, after: to });
  }
  return fields;
}

/** The detail of a gesture: each record it wrote, and for each one the fields with their value before and after. */
export function entryDetails(entry: HistoryEntry, ctx: PanelContext): ChangeDetail[] {
  return entry.changes.map((change) => {
    const def = ctx.entityDef(change.entity);
    const rec = change.after ?? change.before;
    const op = opOf(change);
    return {
      entity: change.entity, entityLabel: def?.label ?? change.entity, id: change.id,
      title: def && rec ? recordTitle(def, rec) : change.id, op,
      // A deletion and a restoration write marks only: there is no field to show.
      fields: op === 'delete' || op === 'restore' ? [] : writtenFields(def, change),
    };
  });
}

/** The last gesture Ctrl+Z undoes: the application's own entries (seeding, pack updates) are never undone by it. */
export function lastUserGesture<T extends { system?: boolean }>(stack: readonly T[]): T | undefined {
  for (let index = stack.length - 1; index >= 0; index--) {
    if (!stack[index]!.system) return stack[index];
  }
  return undefined;
}

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** How long ago, as a unit and a count for the interface to word: "now", minutes, hours, days, else the date. */
export function relativeTime(at: string, now: string): { unit: 'now' | 'minute' | 'hour' | 'day' | 'date'; count: number } {
  const seconds = Math.floor((Date.parse(now) - Date.parse(at)) / 1000);
  if (Number.isNaN(seconds)) return { unit: 'date', count: 0 };
  if (seconds < MINUTE) return { unit: 'now', count: 0 };
  if (seconds < HOUR) return { unit: 'minute', count: Math.floor(seconds / MINUTE) };
  if (seconds < DAY) return { unit: 'hour', count: Math.floor(seconds / HOUR) };
  if (seconds < 7 * DAY) return { unit: 'day', count: Math.floor(seconds / DAY) };
  return { unit: 'date', count: Math.floor(seconds / DAY) };
}
