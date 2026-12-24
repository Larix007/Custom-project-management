// Conditional formats the USER writes for a grid (architecture § 8 bis B and
// D): "when the cell of this column … then this state and these colours".
// They live in the state of the view, so a saved view carries them; the state
// a rule gives is one the filter of the column can keep (the "State" tab).
// Tracker R-SMX-35 without its fixed list: the rules are data. Pure.
import { addDays, type IsoDate } from '../../../domain/util/dates';
import { compileFilter, conditionTypeOf, type ConditionOp, type ConditionType } from './filter';
import type { CellFormat, GridColumn } from './types';

/** The id that makes a rule apply to every column. */
export const ANY_COLUMN = '*';
export const MAX_FORMAT_RULES = 40;

export interface FormatRule {
  id: string;
  /** The column whose cells the rule colours; `*` for every column. */
  columnId: string;
  op: ConditionOp;
  value?: string;
  value2?: string;
  /** The name of the state: shown in the filter of the column and to a screen reader. */
  name: string;
  color?: string;
  background?: string;
  bold?: boolean;
}

const OPS: readonly ConditionOp[] = [
  'contains', 'notContains', 'equals', 'notEquals', 'startsWith', 'endsWith', 'eq', 'ne', 'gt', 'ge', 'lt', 'le', 'between', 'blank', 'notBlank',
];
const COLOR = /^#[0-9a-f]{6}$/i;
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** A stored rule read back; null when this version cannot understand it. */
export function readFormatRule(raw: unknown): FormatRule | null {
  if (!isObject(raw) || typeof raw.id !== 'string' || raw.id.length === 0) return null;
  if (typeof raw.columnId !== 'string' || raw.columnId.length === 0 || !OPS.includes(raw.op as ConditionOp)) return null;
  const rule: FormatRule = { id: raw.id, columnId: raw.columnId, op: raw.op as ConditionOp, name: typeof raw.name === 'string' ? raw.name.trim().slice(0, 60) : '' };
  if (typeof raw.value === 'string') rule.value = raw.value;
  if (typeof raw.value2 === 'string') rule.value2 = raw.value2;
  if (typeof raw.color === 'string' && COLOR.test(raw.color)) rule.color = raw.color.toLowerCase();
  if (typeof raw.background === 'string' && COLOR.test(raw.background)) rule.background = raw.background.toLowerCase();
  if (raw.bold === true) rule.bold = true;
  return rule;
}

/** The rules of a stored view: unreadable ones and those of columns that no longer exist are left out. */
export function readFormatRules(raw: unknown, keep: (columnId: string) => boolean): FormatRule[] {
  const out: FormatRule[] = [];
  const seen = new Set<string>();
  for (const item of Array.isArray(raw) ? raw : []) {
    const rule = readFormatRule(item);
    if (!rule || seen.has(rule.id) || out.length >= MAX_FORMAT_RULES) continue;
    if (rule.columnId !== ANY_COLUMN && !keep(rule.columnId)) continue;
    seen.add(rule.id);
    out.push(rule);
  }
  return out;
}

/** The state a rule gives: what the filter of the column keeps. Two rules of the same name are one state. */
export function ruleTone(rule: FormatRule): string {
  return `rule:${rule.name.length > 0 ? rule.name.toLowerCase() : rule.id}`;
}

function typeFor(op: ConditionOp, kind: ConditionType): ConditionType {
  // A text operator reads the text shown, whatever the column holds.
  if (['contains', 'notContains', 'equals', 'notEquals', 'startsWith', 'endsWith'].includes(op)) return 'text';
  return kind === 'text' ? 'number' : kind;
}

export type RuleTest = (columnId: string, kind: ConditionType, text: string, value: unknown) => CellFormat | undefined;

const TODAY = /^today\s*(?:([+-])\s*(\d{1,5}))?$/i;

/** "today", "today+14", "today-7" as a date: a deadline rule follows the calendar (R-SMX-35). Anything else is kept as typed. */
export function resolveBound(value: string | undefined, today: IsoDate | undefined): string | undefined {
  const match = value === undefined ? null : TODAY.exec(value.trim());
  if (!match || !today) return value;
  return addDays(today, (match[1] === '-' ? -1 : 1) * Number(match[2] ?? 0));
}

const needsValue = (op: ConditionOp): boolean => op !== 'blank' && op !== 'notBlank';

/** A rule that says nothing yet (no value typed) colours nothing. */
export function isRuleComplete(rule: FormatRule): boolean {
  return !needsValue(rule.op) || (rule.value ?? '').trim().length > 0;
}

/** The rules prepared once: the first one a cell satisfies gives its format (the order of the list is the priority). */
export function compileFormatRules(rules: readonly FormatRule[], today?: IsoDate): RuleTest {
  const prepared = rules.filter(isRuleComplete).map((rule) => {
    const tests = new Map<ConditionType, (text: string, value: unknown, state: string | undefined) => boolean>();
    const testOf = (kind: ConditionType) => {
      const type = typeFor(rule.op, kind);
      let test = tests.get(type);
      if (!test) {
        const dated = TODAY.test((rule.value ?? '').trim());
        test = compileFilter({
          kind: 'condition', type: dated && today ? 'date' : type,
          rules: [{ op: rule.op, value: resolveBound(rule.value, today), value2: resolveBound(rule.value2, today) }],
        });
        tests.set(type, test);
      }
      return test;
    };
    const format: CellFormat = { tone: ruleTone(rule), label: rule.name.length > 0 ? rule.name : undefined, color: rule.color, background: rule.background, bold: rule.bold };
    return { rule, testOf, format };
  });
  return (columnId, kind, text, value) => {
    for (const { rule, testOf, format } of prepared) {
      if (rule.columnId !== ANY_COLUMN && rule.columnId !== columnId) continue;
      if (testOf(kind)(text, value, undefined)) return format;
    }
    return undefined;
  };
}

/**
 * The format of the cells of a grid: what the hosting view computes first
 * (its own states), then the rules of the user. Undefined when there is neither.
 */
export function combineFormats<R>(
  host: ((row: R, column: GridColumn<R>) => CellFormat | undefined) | undefined, rules: readonly FormatRule[] | undefined, text: (column: GridColumn<R>, row: R) => string,
  today?: IsoDate,
): ((row: R, column: GridColumn<R>) => CellFormat | undefined) | undefined {
  if (!rules || rules.length === 0) return host;
  const test = compileFormatRules(rules, today);
  return (row, column) => {
    const own = host?.(row, column);
    const value = column.value(row);
    const ruled = test(column.id, conditionTypeOf(column.kind), text(column, row), column.kind === 'money' && typeof value === 'number' ? value / 100 : value);
    if (!own) return ruled;
    if (!ruled) return own;
    // The colours of the user win; the state of the view stays the one filtered.
    return { ...own, color: ruled.color ?? own.color, background: ruled.background ?? own.background, bold: ruled.bold ?? own.bold };
  };
}

/** A new rule for a column, named and coloured like a warning until the user says otherwise. */
export function newFormatRule(id: string, columnId: string, kind: ConditionType): FormatRule {
  return { id, columnId, op: kind === 'text' ? 'contains' : kind === 'date' ? 'lt' : 'gt', value: '', name: '', background: '#fff2cc' };
}

export function withRule(rules: readonly FormatRule[] | undefined, rule: FormatRule): FormatRule[] {
  const list = rules ?? [];
  return list.some((other) => other.id === rule.id) ? list.map((other) => (other.id === rule.id ? rule : other)) : [...list, rule].slice(0, MAX_FORMAT_RULES);
}

export function withoutRule(rules: readonly FormatRule[] | undefined, id: string): FormatRule[] {
  return (rules ?? []).filter((rule) => rule.id !== id);
}

/** Moves a rule up or down: the first rule satisfied wins. */
export function moveRule(rules: readonly FormatRule[] | undefined, id: string, delta: -1 | 1): FormatRule[] {
  const list = [...(rules ?? [])];
  const index = list.findIndex((rule) => rule.id === id);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= list.length) return list;
  [list[index], list[target]] = [list[target]!, list[index]!];
  return list;
}
