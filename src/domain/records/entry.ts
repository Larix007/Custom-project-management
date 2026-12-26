// Reading what a user typed (form field, grid cell, pasted block) into the
// stored value of a field, and writing a stored value back as text. One shared
// function for every surface (architecture § 8 bis C): forms, grids and
// pasted blocks refuse and accept exactly the same entries.
import type { FieldDef } from '../model/schema';
import { matchLabel, splitListEntry } from '../lists/rules';
import type { ListLookup } from '../model/reading';
import { isIsoDate, isMonthKey, monthKey, parseDateEntry } from '../util/dates';
import { formatCents, parseMoney } from '../util/money';
import { numberProblem, numberText, parseNumberInput } from '../util/numbers';
import { normalizeKey, textOf } from '../util/text';

/** The value read from an entry, or why the entry is refused (a sentence to show). */
export type Entry =
  | { ok: true; value: unknown }
  /** `code` and `params` let the interface say the problem in its own language (refusal.<code>). */
  | { ok: false; problem: string; code: string; params: Record<string, unknown> };

/** A record a reference field may hold. */
export interface RefOption {
  id: string;
  label: string;
  /** Other texts the record answers to (its code, its number). */
  keys?: string[];
}

export interface EntryContext {
  /** `values` lets a list entry be read by its display label too (a pasted or filled cell holds what is shown). */
  lists?: Pick<ListLookup, 'resolve' | 'def' | 'label'> & Partial<Pick<ListLookup, 'values'>>;
  /** The records a reference field may hold, to read a typed or pasted name. */
  refs?(field: FieldDef): RefOption[];
  /** The plug-in of a kind of field, when one is registered for it. */
  kinds?(kind: string): FieldKindRules | undefined;
  /** The user writes dates month first (a preference): "03/04/2027" reads as the 4th of March. */
  monthFirst?: boolean;
}

/**
 * What a plug-in says of one kind of field (architecture § 8 bis C): how an
 * entry is read and how a stored value is written. A part it leaves out is
 * the built-in reading or writing of that kind.
 */
export interface FieldKindRules {
  parse?(field: FieldDef, typed: unknown, ctx: EntryContext): Entry;
  format?(field: FieldDef, value: unknown, opts: FormatOptions): string;
  /** The text placed in an editor: what `parse` reads back to the same value. */
  editText?(field: FieldDef, value: unknown, ctx: EntryContext): string;
}

const accepted = (value: unknown): Entry => ({ ok: true, value });
const refusedEntry = (code: string, field: FieldDef, typed: unknown, problem: string): Entry => ({
  ok: false, problem, code, params: { label: field.label, value: textOf(typed).trim() },
});

const BOOL_WORDS = new Set(['true', 'yes', 'y', '1', 'vrai', 'oui', 'x', 'false', 'no', 'n', '0', 'faux', 'non']);
const TRUE_WORDS = new Set(['true', 'yes', 'y', '1', 'vrai', 'oui', 'x']);

/**
 * A colour typed as "#RRGGBB", "R, G, B" (also ";" or spaces) or a whole
 * number 0..16777215 (red in the low byte, as a spreadsheet stores it);
 * null when it does not read (C-APP-62, R-CFG-33).
 */
export function parseColor(typed: unknown): string | null {
  const text = textOf(typed).trim();
  if (text.length === 0) return null;
  const hex = /^#?([0-9a-f]{6})$/i.exec(text);
  if (hex) return `#${hex[1]!.toLowerCase()}`;
  const short = /^#([0-9a-f]{3})$/i.exec(text);
  if (short) return `#${short[1]!.toLowerCase().split('').map((c) => c + c).join('')}`;
  const parts = text.split(/[\s,;]+/).filter((part) => part.length > 0);
  const toHex = (n: number): string => n.toString(16).padStart(2, '0');
  if (parts.length === 3 && parts.every((part) => /^\d{1,3}$/.test(part))) {
    const [r, g, b] = parts.map(Number) as [number, number, number];
    if (r > 255 || g > 255 || b > 255) return null;
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }
  if (parts.length === 1 && /^\d{1,8}$/.test(text)) {
    const n = Number(text);
    if (n > 0xffffff) return null;
    return `#${toHex(n & 0xff)}${toHex((n >> 8) & 0xff)}${toHex((n >> 16) & 0xff)}`;
  }
  return null;
}

function readNumber(field: FieldDef, typed: unknown, whole: boolean): Entry {
  const read = parseNumberInput(typed);
  if (!read.ok) {
    if (read.reason === 'empty') return accepted(null);
    return refusedEntry(read.reason === 'ambiguous' ? 'ENTRY_AMBIGUOUS' : 'ENTRY_NUMBER', field, typed, numberProblem(field.label, typed));
  }
  if (whole && !Number.isInteger(read.value)) {
    return refusedEntry('ENTRY_WHOLE', field, typed, `'${field.label}' must be a whole number.`);
  }
  return accepted(read.value);
}

function readList(field: FieldDef, text: string, ctx: EntryContext): Entry {
  const listId = field.list ?? '';
  // The value or one of its former spellings first; then the label shown, which is what a copied cell carries.
  const resolved = ctx.lists?.resolve(listId, text) ?? matchLabel(text, ctx.lists?.values?.(listId) ?? [])?.value;
  if (resolved !== undefined) return accepted(resolved);
  // A list that is not strict keeps what was typed (provenance lists).
  if (!ctx.lists || ctx.lists.def(listId)?.strict === false) return accepted(text);
  const refused = refusedEntry('ENTRY_LIST', field, text, `${field.label}: '${text}' is not in the list.`);
  const offered = (ctx.lists.values?.(listId) ?? []).filter((item) => item.active !== false).map((item) => item.value).join(', ');
  return refused.ok ? refused : { ...refused, params: { ...refused.params, accepted: offered } };
}

function readRef(field: FieldDef, text: string, ctx: EntryContext): Entry {
  const options = ctx.refs?.(field) ?? [];
  const byId = options.find((option) => option.id === text);
  if (byId) return accepted(byId.id);
  const key = normalizeKey(text);
  const matches = options.filter((option) =>
    normalizeKey(option.label) === key || (option.keys ?? []).some((other) => normalizeKey(other) === key));
  if (matches.length === 1) return accepted(matches[0]!.id);
  if (matches.length > 1) {
    return refusedEntry('ENTRY_REF_MANY', field, text, `${field.label}: '${text}' names ${matches.length} elements: choose one in the list.`);
  }
  // Without a look-up the caller already holds an id.
  if (!ctx.refs) return accepted(text);
  return refusedEntry('ENTRY_REF_NONE', field, text, `${field.label}: '${text}' was not found.`);
}

function splitMany(typed: unknown, known: (piece: string) => boolean): string[] {
  if (Array.isArray(typed)) return typed.map((item) => textOf(item).trim()).filter((item) => item.length > 0);
  return splitListEntry(textOf(typed), known);
}

function readMany(field: FieldDef, typed: unknown, ctx: EntryContext, one: (f: FieldDef, t: string, c: EntryContext) => Entry): Entry {
  const values: string[] = [];
  for (const item of splitMany(typed, (piece) => one(field, piece, ctx).ok)) {
    const read = one(field, item, ctx);
    if (!read.ok) return read;
    const value = String(read.value);
    if (!values.includes(value)) values.push(value);
  }
  return accepted(values);
}

/**
 * The stored value of what was typed in a field. An empty entry reads as
 * `null` ("nothing": for an amount, null is not 0); `required` is another
 * rule, checked on the whole record.
 */
export function parseEntry(field: FieldDef, typed: unknown, ctx: EntryContext = {}): Entry {
  const plugged = ctx.kinds?.(field.kind)?.parse;
  if (plugged) return plugged(field, typed, ctx);
  if (typed === undefined || typed === null) return accepted(field.kind === 'multilist' || field.kind === 'multiref' ? [] : null);
  switch (field.kind) {
    case 'text': case 'longtext': case 'code': case 'user': case 'timestamp': {
      const text = textOf(typed);
      const kept = field.kind === 'longtext' ? text.replace(/\s+$/, '') : text.trim();
      return accepted(kept.length > 0 ? kept : null);
    }
    case 'integer':
      return readNumber(field, typed, true);
    case 'number': case 'percent':
      return readNumber(field, typeof typed === 'string' ? typed.replace(/%\s*$/, '') : typed, false);
    case 'money': {
      if (typeof typed === 'number' && Number.isSafeInteger(typed)) return accepted(typed);
      const read = parseMoney(typed);
      if (read.ok) return accepted(read.cents);
      return refusedEntry(read.reason === 'ambiguous' ? 'ENTRY_AMBIGUOUS' : 'ENTRY_NUMBER', field, typed, numberProblem(field.label, typed));
    }
    case 'date': {
      const text = textOf(typed).trim();
      if (text.length === 0) return accepted(null);
      const date = isIsoDate(text) ? text : parseDateEntry(typeof typed === 'number' ? typed : text, ctx);
      return date
        ? accepted(date)
        : refusedEntry('ENTRY_DATE', field, text, `${field.label}: '${text}' is not a date. Enter it as yyyy-mm-dd, or leave it empty.`);
    }
    case 'month': {
      const text = textOf(typed).trim();
      if (text.length === 0) return accepted(null);
      if (isMonthKey(text)) return accepted(text);
      const date = parseDateEntry(/^\d{1,2}[/.-]\d{4}$/.test(text) ? `01/${text.replace(/[.-]/, '/')}` : text);
      return date
        ? accepted(monthKey(date))
        : refusedEntry('ENTRY_MONTH', field, text, `${field.label}: '${text}' is not a month. Enter it as yyyy-mm, or leave it empty.`);
    }
    case 'bool': {
      if (typeof typed === 'boolean') return accepted(typed);
      const text = textOf(typed).trim().toLowerCase();
      if (text.length === 0) return accepted(null);
      return BOOL_WORDS.has(text)
        ? accepted(TRUE_WORDS.has(text))
        : refusedEntry('ENTRY_BOOL', field, text, `${field.label}: type Yes or No.`);
    }
    case 'list': {
      const text = textOf(typed).trim();
      return text.length === 0 ? accepted(null) : readList(field, text, ctx);
    }
    case 'multilist':
      return readMany(field, typed, ctx, readList);
    case 'ref': {
      const text = textOf(typed).trim();
      return text.length === 0 ? accepted(null) : readRef(field, text, ctx);
    }
    case 'multiref':
      return readMany(field, typed, ctx, readRef);
    case 'color': {
      const text = textOf(typed).trim();
      if (text.length === 0) return accepted(null);
      const color = parseColor(text);
      return color
        ? accepted(color)
        : refusedEntry('ENTRY_COLOR', field, text, `${field.label}: '${text}' is not a colour. Type it as #RRGGBB or as R, G, B.`);
    }
    case 'json': {
      if (typeof typed !== 'string') return accepted(typed);
      if (typed.trim().length === 0) return accepted(null);
      try {
        return accepted(JSON.parse(typed) as unknown);
      } catch {
        return refusedEntry('ENTRY_JSON', field, '', `${field.label}: this text is not valid JSON.`);
      }
    }
  }
}

export interface FormatOptions extends EntryContext {
  /** Thousands separator of numbers and amounts shown (none when editing). */
  group?: string;
  /** Decimal sign of numbers and amounts shown (a point by default). */
  decimal?: string;
  /** How a stored date (yyyy-mm-dd) is shown: the format of the user. */
  date?(iso: string): string;
  /** Text of true and false. */
  yes?: string;
  no?: string;
}

function refLabel(field: FieldDef, id: string, ctx: EntryContext): string {
  return ctx.refs?.(field).find((option) => option.id === id)?.label ?? id;
}

/** A stored value as the text shown in a cell or a read-only field. */
export function formatValue(field: FieldDef, value: unknown, opts: FormatOptions = {}): string {
  const plugged = opts.kinds?.(field.kind)?.format;
  if (plugged) return plugged(field, value, opts);
  if (value === null || value === undefined) return '';
  switch (field.kind) {
    case 'money':
      return typeof value === 'number' && Number.isSafeInteger(value) ? formatCents(value, { group: opts.group, decimal: opts.decimal }) : textOf(value);
    case 'integer': case 'number': {
      if (typeof value !== 'number') return textOf(value);
      const text = numberText(value);
      if (!opts.group && !opts.decimal) return text;
      const [whole, fraction] = text.split('.') as [string, string?];
      const grouped = opts.group ? whole.replace(/\B(?=(\d{3})+(?!\d))/g, opts.group) : whole;
      return grouped + (fraction ? `${opts.decimal ?? '.'}${fraction}` : '');
    }
    case 'percent':
      return typeof value === 'number' ? `${numberText(value).replace('.', opts.decimal ?? '.')} %` : textOf(value);
    case 'bool':
      return value === true ? opts.yes ?? 'Yes' : value === false ? opts.no ?? 'No' : '';
    case 'list':
      return opts.lists ? opts.lists.label(field.list ?? '', value) : textOf(value);
    case 'multilist':
      return (Array.isArray(value) ? value : [value])
        .map((item) => (opts.lists ? opts.lists.label(field.list ?? '', item) : textOf(item))).join('; ');
    case 'ref':
      return typeof value === 'string' ? refLabel(field, value, opts) : '';
    case 'multiref':
      return (Array.isArray(value) ? value : [value]).map((item) => refLabel(field, String(item), opts)).join('; ');
    case 'json':
      return typeof value === 'string' ? value : JSON.stringify(value);
    case 'date':
      return opts.date ? opts.date(textOf(value)) : textOf(value);
    case 'timestamp': {
      const text = textOf(value).replace('T', ' ').replace(/(:\d\d)(\.\d+)?Z$/, '$1');
      return opts.date ? opts.date(text) : text;
    }
    default:
      return textOf(value);
  }
}

/** A stored value as the text placed in an editor: what `parseEntry` reads back to the same value. */
export function editText(field: FieldDef, value: unknown, ctx: EntryContext = {}): string {
  const plugged = ctx.kinds?.(field.kind)?.editText;
  if (plugged) return plugged(field, value, ctx);
  if (value === null || value === undefined) return '';
  if (field.kind === 'percent') return typeof value === 'number' ? numberText(value) : textOf(value);
  if (field.kind === 'bool') return value === true ? 'Yes' : value === false ? 'No' : '';
  if (field.kind === 'list') return textOf(value);
  if (field.kind === 'multilist') return (Array.isArray(value) ? value : [value]).map((item) => textOf(item)).join('; ');
  // The built-in text of an editor: a plug-in that only shows the kind its own way does not change what is typed.
  // Nor do the formats of the user: an editor holds the writing that reads back the same everywhere.
  return formatValue(field, value, { lists: ctx.lists, refs: ctx.refs });
}

/** True for the kinds shown right-aligned in a grid. */
export function isNumericKind(kind: FieldDef['kind']): boolean {
  return kind === 'integer' || kind === 'number' || kind === 'money' || kind === 'percent';
}
