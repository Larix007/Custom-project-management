// What the gestures of the adjustments read (Tracker Bud_Adjustments,
// Bud_Context): the vocabulary of the workspace as rules, the entries of a
// project as the rules see them (its lines, the computed scenario, its
// adjustments), the records of the computed total, the totals typed of the
// subtotals, and the kit that words a text the way of the workspace.
import { ADJUST_MESSAGES, type AdjustCode, type Say } from '../../domain/budget-adjust/messages';
import { entryLine, type AdjEntry, type AdjustRules } from '../../domain/budget-adjust/model';
import type { GroupTarget } from '../../domain/budget-adjust/group';
import type { TextKit } from '../../domain/budget-adjust/texts';
import type { AdjRecord } from '../../domain/budget-adjust/total';
import type { LedgerEntry } from '../../domain/budget/entries';
import { TOTAL_LINE, type AdjustmentOptions, type ScenarioNature } from '../../domain/budget/options';
import { monthLabel } from '../../domain/budget/periods';
import type { Reader } from '../../domain/model/reading';
import { formatCents } from '../../domain/util/money';
import { clean, fillTemplate } from '../../domain/util/text';
import { adjustmentRows, type AdjustmentRow } from '../budget/adjustments';
import { budgetContext, type BudgetContext, type BudgetServices } from '../budget/context';
import { displayCurrency } from '../budget/currencies';
import { projectCurrency, projectForecast } from '../budget/forecast';
import { treePath } from '../budget/grid';
import { dimensionEntity, dimensionLabel, natureOf, projectEntries } from '../budget/ledger';
import { ensureAdjustTexts } from './texts';

export interface AdjustContext {
  ctx: BudgetContext;
  options: AdjustmentOptions;
  rules: AdjustRules;
  /** The keys of the dimensions that play a part ('' when the pack has none). */
  keys: { type: string; category: string; line: string; item: string };
  /** The scenarios by nature. */
  scenario: { computed: string; actual: string };
}

const valuesOf = (ctx: BudgetContext, key: string | undefined): { value: string; roles: readonly string[] }[] => {
  const dimension = ctx.options.ledger.dimensions.find((candidate) => candidate.key === key);
  return dimension?.list ? ctx.lists.values(dimension.list) : [];
};

/** The context of the adjustments; undefined when the pack declares none (or misses a field they need). */
export function adjustContext(services: BudgetServices, reader: Reader = services.store): AdjustContext | undefined {
  const ctx = budgetContext(services, reader);
  const options = ctx?.options.adjustments;
  const fields = ctx?.options.ledger.fields;
  if (!ctx || !options || !fields?.source || !fields.sourceReference || !fields.target || !fields.comments || !ctx.options.ledger.sourceList) return undefined;
  ensureAdjustTexts(services);
  const dimensions = ctx.options.ledger.dimensions;
  const types = valuesOf(ctx, options.type);
  const categories = valuesOf(ctx, options.category);
  const reserved = (values: { value: string; roles: readonly string[] }[], role: string | undefined): string => (role ? values.find((value) => value.roles.includes(role))?.value ?? '' : '');
  const unknown = reserved(types, options.unknownRole);
  const scenarios = ctx.lists.values(ctx.options.scenarios.list);
  const withRole = (role: string): string => scenarios.find((value) => value.roles.includes(role))?.value ?? '';
  return {
    ctx, options,
    rules: {
      types: types.filter((value) => value.value !== unknown).map((value) => value.value), unknown, adjustment: reserved(categories, options.adjustmentRole), scopes: options.scopes,
      journal: options.journalKeys ?? { group: '#ADJUSTMENT', total: '#TOTAL-ADJUSTMENT' }, categories: categories.map((value) => value.value),
    },
    keys: {
      type: options.type ?? '', category: options.category ?? '', line: dimensions.find((dimension) => dimension.kind === 'line')?.key ?? '',
      item: dimensions.find((dimension) => dimension.kind === 'item')?.key ?? '',
    },
    scenario: { computed: withRole(ctx.options.scenarios.roles.computed), actual: withRole(ctx.options.scenarios.roles.actual) },
  };
}

export interface ProjectReading {
  /** Every entry the rules count: the lines typed, the computed scenario, the adjustments. */
  entries: AdjEntry[];
  /** The adjustments of the computed total. */
  records: AdjRecord[];
  /** The totals typed of the subtotals and of the totals of the project. */
  targets: GroupTarget[];
  rows: AdjustmentRow[];
  /** True when an item is left out of the computed scenario for want of a rate (R-BUD-38). */
  noRate: boolean;
}

const dim = (dims: Record<string, string>, key: string): string => (key === '' ? '' : clean(dims[key]));

function plainEntry(a: AdjustContext, entry: LedgerEntry, nature: ScenarioNature): AdjEntry {
  const levels = a.ctx.options.tree?.levels ?? a.ctx.options.ledger.dimensions.map((dimension) => dimension.key);
  const lineIndex = a.keys.line === '' ? -1 : levels.indexOf(a.keys.line);
  // An item sits under the line of its item (the grid reads it the same way).
  const line = lineIndex >= 0 ? treePath(a.ctx, entry)[lineIndex] ?? '' : dim(entry.dims, a.keys.line);
  return { id: entry.id, nature, type: dim(entry.dims, a.keys.type), category: dim(entry.dims, a.keys.category), line, item: dim(entry.dims, a.keys.item), month: entry.month, amount: entry.amount };
}

export const recordOfRow = (a: AdjustContext, row: AdjustmentRow): AdjRecord =>
  ({ id: row.id, type: dim(row.dims, a.keys.type), month: row.month!, amount: row.amount, target: row.target, scope: row.scope, reason: row.reason, updatedBy: row.by, updatedOn: row.on });

export const rowLine = (a: AdjustContext, row: AdjustmentRow): string => entryLine(a.rules, dim(row.dims, a.keys.line), true, row.scope);

/** R-BUD-49, R-BUD-57: what the rules of the adjustments read of a project, as the workspace is now. */
export function readProject(services: BudgetServices, a: AdjustContext, projectId: string): ProjectReading {
  const entries: AdjEntry[] = [];
  for (const entry of projectEntries(a.ctx, projectId)) {
    const nature = natureOf(a.ctx, entry.scenario);
    if (nature === 'actual') entries.push(plainEntry(a, entry, nature));
  }
  const forecast = projectForecast(services, projectId);
  for (const entry of forecast?.entries ?? []) entries.push(plainEntry(a, entry, 'computed'));
  const rows = adjustmentRows(a.ctx, projectId);
  const records: AdjRecord[] = [];
  const targets: GroupTarget[] = [];
  for (const row of rows) {
    if (row.month === null) continue;
    const line = row.kind === 'group' ? rowLine(a, row) : '';
    entries.push({ id: row.id, nature: row.nature, type: dim(row.dims, a.keys.type), category: dim(row.dims, a.keys.category), line, item: '', month: row.month, amount: row.amount, adjustment: row.kind });
    if (row.kind === 'total') records.push(recordOfRow(a, row));
    else if (row.target !== null) targets.push({ nature: row.nature, line, type: dim(row.dims, a.keys.type), category: dim(row.dims, a.keys.category), month: row.month, target: row.target });
  }
  return { entries, records, targets, rows, noRate: (forecast?.noRate.length ?? 0) > 0 };
}

/** The words of the workspace every text of the adjustments may use. */
export function vocabulary(services: BudgetServices, a: AdjustContext): Record<string, string> {
  const { ctx, rules } = a;
  const label = (key: string, fallback: string): string => ctx.options.ledger.dimensions.find((dimension) => dimension.key === key)?.label ?? fallback;
  const scenario = (value: string): string => ctx.lists.label(ctx.options.scenarios.list, value) || value;
  const { i18n } = services;
  return {
    typeLabel: label(a.keys.type, ''), lineLabel: label(a.keys.line, ''), computed: scenario(a.scenario.computed), actual: scenario(a.scenario.actual), unknown: rules.unknown,
    noLine: i18n.has(`budget.tree.unknown.${a.keys.line}`) ? i18n.t(`budget.tree.unknown.${a.keys.line}`) : i18n.t('adjust.noLine'),
    allLines: i18n.t('adjust.allLines', { lineLabel: label(a.keys.line, '') }), all: rules.scopes.all,
    types: rules.types.join(', '), typesOrUnknown: [...rules.types, ...(rules.unknown ? [rules.unknown] : [])].join(', '), scopes: [rules.scopes.all, ...rules.types].join(', '),
  };
}

/** Says a text of the adjustments in the language of the workspace; a pack words it its own way with a label `adjust.<code>`. */
export function sayer(services: BudgetServices, a: AdjustContext): Say {
  const words = vocabulary(services, a);
  return (code: AdjustCode, params = {}) => (services.i18n.has(`adjust.${code}`) ? services.i18n.t(`adjust.${code}`, { ...words, ...params }) : fillTemplate(ADJUST_MESSAGES[code], { ...words, ...params }));
}

/** How a line is named in a text: as the rows of the grid name it. */
export function lineLabelOf(services: BudgetServices, a: AdjustContext, line: string): string {
  const { i18n } = services;
  const key = a.keys.line;
  if (line.toUpperCase() === TOTAL_LINE) return vocabulary(services, a).noLine!;
  if (key === '') return '';
  if (line === '') return i18n.has(`budget.tree.none.${key}`) ? i18n.t(`budget.tree.none.${key}`) : '';
  const dimension = a.ctx.options.ledger.dimensions.find((candidate) => candidate.key === key)!;
  const entity = dimensionEntity(a.ctx, dimension);
  if (entity && !a.ctx.reader.table(entity).get(line)) return i18n.has(`budget.tree.unknown.${key}`) ? i18n.t(`budget.tree.unknown.${key}`) : line;
  const label = dimensionLabel(a.ctx, dimension, line);
  return i18n.has(`budget.tree.${key}`) ? i18n.t(`budget.tree.${key}`, { label: label.split(' / ').pop() ?? label }) : label;
}

export function textKit(services: BudgetServices, a: AdjustContext, projectId: string): TextKit {
  const code = projectCurrency(a.ctx, projectId);
  const scenarioOf = (nature: ScenarioNature): string => {
    const value = nature === 'computed' ? a.scenario.computed : nature === 'actual' ? a.scenario.actual : '';
    return a.ctx.lists.label(a.ctx.options.scenarios.list, value) || value;
  };
  return {
    say: sayer(services, a),
    money: (cents) => `${formatCents(cents, { group: ',' })}${code ? ` ${code}` : ''}`,
    month: (month) => monthLabel(month),
    lineLabel: (line) => lineLabelOf(services, a, line),
    scenario: scenarioOf,
    value: (value) => clean(value).toUpperCase(),
  };
}

/** R-BUD-74: the amounts are shown converted to another currency: no total is typed. */
export const isConverted = (services: BudgetServices, projectId: string): boolean => displayCurrency(services, projectId)?.converted === true;
