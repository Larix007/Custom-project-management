// What the history panel and the undo keys decide, apart from the screen: when
// Ctrl+Z belongs to a text box, how an instant and a value are worded.
import { relativeTime, type HistoryLine } from '../../application/history/panel';
import type { ChangeSet } from '../../domain/model/records';
import type { EntityDef, FieldDef } from '../../domain/model/schema';
import { formatValue, type FormatOptions } from '../../domain/records';
import type { Translate } from '../kit/context';

/** The commands of the history a key runs: they work everywhere, a text being typed aside. */
export const HISTORY_KEY_COMMANDS: readonly string[] = ['core.undo', 'core.redo', 'core.redoAlt'];

export interface TextBoxState {
  /** The key was pressed in a text box. */
  typing: boolean;
  /** Something was typed in the box since it took the focus. */
  edited: boolean;
  empty: boolean;
}

/**
 * True when Ctrl+Z / Ctrl+Y must stay with the text box: only while it holds
 * text being typed. Anywhere else - a grid cell after its commit, the emptied
 * "add a row" box, a field merely focused - the keys undo the last gesture.
 */
export function keepsNativeUndo(box: TextBoxState): boolean {
  return box.typing && box.edited && !box.empty;
}

/** "il y a 5 minutes"; beyond a week, the day itself. */
export function whenText(t: Translate, at: string, now: string): string {
  const { unit, count } = relativeTime(at, now);
  if (unit === 'now') return t('history.now');
  if (unit === 'date') return at.slice(0, 10);
  return t(`history.${unit}`, { count });
}

/** The exact instant in the time of the user: "2026-11-07 14:05:09". */
export function exactTime(at: string): string {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return at;
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} `
    + `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/**
 * A record kind of the application itself (list values, settings, profiles,
 * saved views: their key starts with "_") under the names of the interface
 * language; the kinds of the pack carry their own names and are left as they are.
 */
export function namedDef(def: EntityDef | undefined, t: Translate): EntityDef | undefined {
  if (!def || !def.key.startsWith('_')) return def;
  const name = (key: string, fallback: string): string => {
    const text = t(key);
    return text === key ? fallback : text;
  };
  return {
    ...def,
    label: name(`kernel.${def.key}.one`, def.label),
    labelPlural: name(`kernel.${def.key}.many`, def.labelPlural),
    fields: def.fields.map((field) => ({ ...field, label: name(`kernel.field.${field.key}`, field.label) })),
  };
}

/** "2 Tâches, 1 Projet": how many records of each kind the gesture wrote. */
export function countsText(line: Pick<HistoryLine, 'counts'>): string {
  return line.counts.map((count) => `${count.count} ${count.label}`).join(', ');
}

export interface ValueContext extends FormatOptions {
  /** The title of the record a reference points to. */
  refLabel(field: FieldDef, id: string): string;
  /** What stands for no value. */
  empty: string;
}

/** A value of the history as the panel shows it: lists by label, references by title, the rest as in the grids. */
export function shownValue(field: FieldDef | undefined, value: unknown, ctx: ValueContext): string {
  if (value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0)) return ctx.empty;
  if (!field) return typeof value === 'string' ? value : JSON.stringify(value);
  if (field.kind === 'ref' && typeof value === 'string') return ctx.refLabel(field, value);
  if (field.kind === 'multiref' && Array.isArray(value)) return value.map((id) => ctx.refLabel(field, String(id))).join('; ');
  const text = formatValue(field, value, ctx);
  return text.length > 0 ? text : ctx.empty;
}

/** The lines shown at once; the older ones come on demand. */
export const HISTORY_PAGE = 100;

/** True for a change the user just made and can take back: a journaled gesture that is not the application's own. */
export function toastsWrite(change: Pick<ChangeSet, 'kind' | 'historyId' | 'gesture'>): boolean {
  if (!change.historyId || change.gesture.system) return false;
  return change.kind === 'tx' || change.kind === 'delete' || change.kind === 'restore' || change.kind === 'history';
}

export interface ShownNote {
  id: number;
  text: string;
  level?: 'info' | 'warning' | 'error';
  action?: unknown;
}

/**
 * What the note of a write does with the notes the gesture raised itself
 * (those after `before`): `none` when one already offers a way back, the
 * note to complete with "Undo" when there is one, nothing when the write is
 * to be said by its own label.
 */
export function noteToAdopt<N extends ShownNote>(notes: readonly N[], before: number): N | 'none' | undefined {
  const raised = notes.filter((note) => note.id > before);
  if (raised.some((note) => note.action !== undefined)) return 'none';
  // A warning is not the success of the gesture: it is left as it is.
  return raised.filter((note) => (note.level ?? 'info') === 'info').pop();
}

/**
 * HISTORY-PANEL-UNDOES-SEED-WITHOUT-WARNING: among what a step of the history panel would undo, the entries the
 * application wrote itself (the delivered lists and templates, an update of the configuration). Ctrl+Z steps over
 * them; the panel may undo them, but only after a question that names them and counts what they wrote.
 * `stack`: the gestures that can be undone, the most recent last.
 */
export function systemEntriesTaken<G extends { id?: string; system?: boolean }>(stack: readonly G[], id: string, range: 'only' | 'downTo' | 'above'): G[] {
  const index = stack.findIndex((gesture) => gesture.id === id);
  if (index < 0) return [];
  const taken = range === 'only' ? [stack[index]!] : stack.slice(range === 'downTo' ? index : index + 1);
  return taken.filter((gesture) => gesture.system === true);
}
