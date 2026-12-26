// What is opened from a cell of a pivot view (Tracker Bmx_CellList,
// Bud_EntryForm, Dom_BudgetCell; F-BUD-14, F-BUD-15, F-BUD-25, R-BUD-18,
// R-BUD-46, R-BUD-78): the list of what the cell adds up (each line opens
// its source record), the entries a typed cell holds (the form edits one at
// a time), and the entry form itself: an entry changed in place, moved to
// another line or month, or deleted — through the plan of the ledger.
import { amountText, entryText, formPeriodRefusal, leavesScope, oneMonthRefusal, type FormWrite } from '../../domain/budget/actuals';
import { businessKey, structureKey, totalOf, type LedgerEntry } from '../../domain/budget/entries';
import { openAction, type OpenAction } from '../../domain/budget/pivot-cells';
import { cellContributions, withIdleItems } from '../../domain/budget/pivot-list';
import { isMonthKey } from '../../domain/util/dates';
import type { Cents } from '../../domain/util/money';
import { clean, textOf } from '../../domain/util/text';
import type { Refusal } from '../../domain/model/records';
import { refusalText } from '../i18n/i18n';
import { monthText, periodContext, type BudgetContext, type BudgetServices } from './context';
import { applyPlan, typedAmount, type EntryAnswers, type EntryStep, type PlanOptions, type PlanOutcome } from './entries';
import { kindOfItem, projectForecast } from './forecast';
import { dimensionEntity, dimensionLabel, natureOf, projectEntries, type StoredEntry } from './ledger';
import { pivotCell, rowPlace, type PivotModel, type PivotRow } from './pivot-model';

export interface CellLine {
  /** What opens from the line: the record of the work item, else the entry of the ledger. */
  open: { entity: string; id: string } | null;
  /**
   * R-BUD-46 (Bmx_CellList.RunGesture, KEY_ADJUSTMENT): the line of an adjustment opens the window of
   * that adjustment, never the row of the ledger behind it: the feature that owns it is asked
   * (extensions.entryOpenedInExtension), and `open` is null.
   */
  owned?: LedgerEntry;
  /** The entry of the ledger behind the line ('' for an amount of the computed scenario). */
  entry: string;
  /** One text per dimension of the ledger, in order. */
  values: string[];
  month: string;
  amount: Cents;
  /** How the item is spread (the computed scenario). */
  note: string;
}

export interface CellList {
  /** True for a cell of the computed scenario (the list of the forecast of the items); false for amounts typed (R-BUD-46: each kind of cell has its own title). */
  computed: boolean;
  /** "FORECAST - MANAGED | TOOLING - Mar 2027 - amounts in USD". */
  context: string;
  columns: string[];
  lines: CellLine[];
}

const itemKeyOf = (model: PivotModel): string | undefined => model.ctx.options.ledger.dimensions.find((dimension) => dimension.kind === 'item')?.key;

/** R-BUD-78: what a double click on a cell opens. */
export function cellOpening(services: BudgetServices, model: PivotModel, row: PivotRow, index: number): OpenAction {
  const column = model.columns[index];
  const cell = column ? pivotCell(services, model, row, index) : undefined;
  return openAction({
    role: row.role, nature: row.nature, column: column?.kind ?? 'month', readOnly: model.readOnly, converted: model.display?.converted === true, filtered: model.kept !== null,
    heldElsewhere: cell?.rule.mode === 'locked' && cell.rule.code === 'heldElsewhere', items: row.items.length,
  });
}

/**
 * R-BUD-46: what a cell adds up: its entries, the largest first; for a month
 * of the computed scenario, the items of the row with nothing that month
 * follow at 0. `index` null lists the whole row.
 */
export function cellList(services: BudgetServices, model: PivotModel, row: PivotRow, index: number | null): CellList {
  const { ctx } = model;
  const { i18n } = services;
  const { dimensions } = ctx.options.ledger;
  const itemKey = itemKeyOf(model);
  const column = index === null ? null : model.columns[index] ?? null;
  const all = row.entries.map((entry) => ({ item: itemKey ? entry.entry.dims[itemKey] ?? '' : '', month: entry.month, amount: entry.amount, held: entry }));
  const listed = cellContributions(all, column, model.columns);
  const lines = row.nature === 'computed' ? withIdleItems(listed, all, column) : listed;
  const work = ctx.work;
  const itemEntity = work?.options.item.entity;
  const review = new Set(row.nature === 'computed' ? projectForecast(services, model.projectId)?.review ?? [] : []);
  const scenario = row.scenario ? ctx.lists.label(ctx.options.scenarios.list, row.scenario) || row.scenario : '';
  const header = index === null ? i18n.t('budget.column.total') : model.headers[index] ?? '';
  // R-BUD-46 (Bmx_CellList.CellRows): an adjustment is listed as a line "Adjustment", never by the place it is given in the rows.
  const valueOf = (dimension: (typeof dimensions)[number], value: string, adjustment: boolean): string => {
    if (!adjustment || dimension.kind === 'value') return dimensionLabel(ctx, dimension, value);
    if (dimension.kind === 'item') return i18n.t('budget.tree.adjustment');
    const entity = dimensionEntity(ctx, dimension);
    return entity && ctx.reader.table(entity).get(value) ? dimensionLabel(ctx, dimension, value) : '';
  };
  return {
    computed: row.nature === 'computed',
    context: [scenario, rowPlace(model, row), header, i18n.t('budget.pivot.list.amountsIn', { currency: model.currency })].filter((part) => part !== '').join(' - '),
    columns: [...dimensions.map((dimension) => dimension.label), i18n.t('budget.entry.month'), i18n.t('budget.entry.amount'), ...(row.nature === 'computed' ? [i18n.t('budget.pivot.list.spread')] : [])],
    lines: lines.map((line) => {
      const held = 'held' in line ? line.held : all.find((entry) => entry.item === line.item)?.held;
      const dims = held?.entry.dims ?? {};
      const item = line.item !== '' && work && itemEntity ? ctx.reader.table(itemEntity).get(line.item) : undefined;
      const stored = 'held' in line && row.nature !== 'computed' ? line.held.id ?? '' : '';
      const owned = held?.entry.adjustment ? held.entry : undefined;
      return {
        open: owned ? null : item && itemEntity ? { entity: itemEntity, id: item.id } : stored !== '' ? { entity: ctx.options.ledger.entity, id: stored } : null,
        ...(owned ? { owned } : {}),
        entry: stored, values: dimensions.map((dimension) => valueOf(dimension, dims[dimension.key] ?? '', owned !== undefined)),
        month: line.month ? monthText(services, line.month) : i18n.t('budget.column.notDated'), amount: line.amount,
        // R-DAT-69 (Bmx_CellList.REVIEW_TEXT): a manual spread written from outside that does not hold says so.
        note: item && row.nature === 'computed' ? i18n.t(`budget.spread.kind.${kindOfItem(ctx, item)}`) + (review.has(item.id) ? ` - ${i18n.t('budget.spread.toReview')}` : '') : '',
      };
    }),
  };
}

/** F-BUD-15: the entries the cell of a line and month holds (the form edits one at a time). */
export function cellEntries(ctx: BudgetContext, projectId: string, probe: Pick<LedgerEntry, 'scenario' | 'dims' | 'month'>): StoredEntry[] {
  const normal = normalDims(ctx, probe.dims);
  const key = businessKey(ctx.options, { scenario: probe.scenario, dims: normal, month: probe.month, amount: 0 });
  return projectEntries(ctx, projectId, { includeHidden: true }).filter((entry) => businessKey(ctx.options, entry) === key);
}

/**
 * The entries the entry form OPENS (F-BUD-13, F-BUD-14; Bud_EntryForm.AddEntry / EditCell): those of the cell it was opened on when the
 * cell is edited; NONE when an entry is added — the form is then a new entry, and what the month already holds is asked about at Save
 * (R-BUD-16), never overwritten.
 */
export function openedEntries(ctx: BudgetContext, projectId: string, cell: Pick<LedgerEntry, 'scenario' | 'dims'> & { month: string } | undefined, create: boolean): StoredEntry[] {
  if (create || !cell || !isMonthKey(cell.month)) return [];
  return cellEntries(ctx, projectId, { scenario: cell.scenario, dims: cell.dims, month: cell.month });
}

const normalDims = (ctx: BudgetContext, given: Record<string, string>): Record<string, string> => {
  const dims: Record<string, string> = {};
  for (const dimension of ctx.options.ledger.dimensions) {
    const value = clean(given[dimension.key]);
    dims[dimension.key] = dimension.kind === 'value' && dimension.list ? ctx.lists.resolve(dimension.list, value) ?? value : value;
  }
  return dims;
};

/** The comment of an entry (the picker shows its first words). */
export const entryComment = (ctx: BudgetContext, entry: StoredEntry): string => {
  const field = ctx.options.ledger.fields.comments;
  return field ? textOf(entry.rec[field]) : '';
};

/** F-BUD-14: the source reference of an entry (the form shows and changes it). */
export const entryReference = (ctx: BudgetContext, entry: StoredEntry): string => {
  const field = ctx.options.ledger.fields.sourceReference;
  return field ? textOf(entry.rec[field]) : '';
};

export interface FormSave {
  /** The entry the form was opened on; none for a new entry. */
  original?: StoredEntry;
  step: EntryStep;
}

/** True when the form places its entry elsewhere than where it was (another line, scenario or month). */
export function isMove(ctx: BudgetContext, save: FormSave): boolean {
  if (!save.original) return false;
  const next: LedgerEntry = { scenario: ctx.lists.resolve(ctx.options.scenarios.list, save.step.scenario) ?? save.step.scenario, dims: normalDims(ctx, save.step.dims), month: save.step.month, amount: 0 };
  return businessKey(ctx.options, next) !== businessKey(ctx.options, save.original);
}

/** R-BUD-18: the question asked when an entry leaves its item or its line for a level above; '' when it keeps a scope. */
export function leaveQuestion(services: BudgetServices, ctx: BudgetContext, save: FormSave): string {
  if (!save.original) return '';
  const { i18n } = services;
  const left = leavesScope(ctx.options, save.original, { dims: save.step.dims });
  if (!left) return '';
  const from = ctx.options.ledger.dimensions.find((dimension) => dimension.key === left.from)!;
  const key = `budget.leave.level.${left.to}`;
  const value = clean(save.step.dims[left.to]);
  const to = ctx.options.ledger.dimensions.find((dimension) => dimension.key === left.to);
  return i18n.t('budget.leave.question', {
    scope: i18n.has(`budget.leave.scope.${from.kind}`) ? i18n.t(`budget.leave.scope.${from.kind}`) : from.label,
    label: dimensionLabel(ctx, from, save.original.dims[from.key] ?? ''),
    level: i18n.has(key) ? i18n.t(key, { value }) : i18n.t('budget.leave.level', { level: to?.label ?? left.to, value }),
  });
}

/** What the form asks before an amount lands on a month that already holds entries. */
export interface HeldQuestion {
  /** `choose`: add another entry, or replace the one held. `beside`: the amount goes beside what the cell holds, or nothing is written. */
  kind: 'choose' | 'beside';
  text: string;
  held: StoredEntry[];
}

/**
 * R-BUD-16 (Dom_BudgetCell.HeldQuestion): the question of a month that already holds entries of the scenario typed one month at a
 * time; undefined when it holds none, for an amount left blank and for an entry changed where it is. Every amount reads the same
 * way ("5,000.00 (no PO Number)"), the one typed included.
 */
export function heldQuestion(services: BudgetServices, ctx: BudgetContext, projectId: string, save: FormSave): HeldQuestion | undefined {
  const { original, step } = save;
  const { i18n } = services;
  const moving = isMove(ctx, save);
  const amount = typedAmount(step.amount).amount;
  if (natureOf(ctx, ctx.lists.resolve(ctx.options.scenarios.list, step.scenario) ?? step.scenario) !== 'actual' || amount === null || !step.month || (original && !moving)) return undefined;
  const held = cellEntries(ctx, projectId, { scenario: step.scenario, dims: step.dims, month: step.month }).filter((entry) => entry.id !== original?.id);
  if (held.length === 0) return undefined;
  const words = { order: i18n.t('budget.order.word'), noOrder: i18n.t('budget.order.none') };
  const key = moving ? (held.length === 1 ? 'budget.held.movingOne' : 'budget.held.movingMany') : held.length === 1 ? 'budget.held.one' : 'budget.held.many';
  return {
    kind: !moving && held.length === 1 ? 'choose' : 'beside', held,
    text: i18n.t(key, { month: monthText(services, step.month), count: held.length, total: amountText(totalOf(held)), new: entryText(amount, step.order, words), entry: entryText(held[0]!.amount, held[0]!.order, words) }),
  };
}

/**
 * R-BUD-19, R-BUD-24 (Dom_BudgetActual.FormRefusal, Dom_BudgetPeriod.FormRefusal, asked by Bud_EntryForm.SaveFromForm before any
 * write): what the FORM refuses of an entry it was opened on. An entry of the scenario typed one month at a time keeps its month;
 * in a closed month it keeps its line too. The rule is the form's, not the ledger's: an import or a change of level still moves entries.
 */
export function formRefusal(services: BudgetServices, ctx: BudgetContext, save: FormSave): Refusal | null {
  const { original, step } = save;
  if (!original) return null;
  const scenario = ctx.lists.resolve(ctx.options.scenarios.list, step.scenario) ?? step.scenario;
  const write: FormWrite = {
    scenario: ctx.lists.label(ctx.options.scenarios.list, original.scenario) || original.scenario, oneMonth: natureOf(ctx, original.scenario) === 'actual',
    month: step.month, amount: typedAmount(step.amount).amount, key: structureKey(ctx.options, { scenario, dims: normalDims(ctx, step.dims) }),
    old: { key: structureKey(ctx.options, original), month: original.month, amount: original.amount },
  };
  // The month to come is the plan's own check (applyPlan: a blanked amount deletes there, which the calendar allows).
  const period = formPeriodRefusal(write, periodContext(services, ctx));
  const refusal = oneMonthRefusal(write) ?? (period?.code === 'BUD_CLOSED_KEEPS_LINE' ? period : null);
  return refusal ? { ...refusal, message: refusalText(services.i18n, refusal) } : null;
}

/**
 * R-BUD-18: saves the form. A new entry, or an entry changed where it is, is
 * one step of the plan; an entry moved is taken off its line and written on
 * the other in the same plan: both happen, or neither (one entry of the
 * history). `beside` adds the amount beside what the cell already holds.
 */
export function saveForm(services: BudgetServices, ctx: BudgetContext, save: FormSave, options: PlanOptions, answers: EntryAnswers = {}, beside = false): PlanOutcome {
  const { original, step } = save;
  if (!original) return applyPlan(services, [step], options, answers);
  const refusal = formRefusal(services, ctx, save);
  if (refusal) return { kind: 'refused', refusal };
  if (!isMove(ctx, save)) return applyPlan(services, [{ ...step, version: original.version, target: { id: original.id } }], options, answers);
  const leave: EntryStep = { project: step.project, scenario: original.scenario, dims: original.dims, month: original.month, amount: null, version: original.version, target: { id: original.id } };
  return applyPlan(services, [leave, { ...step, version: original.version, target: beside ? 'new' : 'key' }], options, answers);
}

/** F-BUD-15: deletes one entry (the form opened on it). */
export function deleteEntry(services: BudgetServices, projectId: string, entry: StoredEntry, options: PlanOptions, answers: EntryAnswers = {}): PlanOutcome {
  return applyPlan(services, [{ project: projectId, scenario: entry.scenario, dims: entry.dims, month: entry.month, amount: null, version: entry.version, target: { id: entry.id } }], options, answers);
}

/** The record a dimension of a row points at (the line of the hierarchy, the work item): what "open" opens. */
export function rowRecord(model: PivotModel, row: PivotRow, kind: 'line' | 'item'): { entity: string; id: string } | null {
  const { ctx } = model;
  const dimension = ctx.options.ledger.dimensions.find((candidate) => candidate.kind === kind);
  const entity = dimension ? dimensionEntity(ctx, dimension) : undefined;
  if (!dimension || !entity) return null;
  if (kind === 'item') return row.items.length === 1 && ctx.reader.table(entity).get(row.items[0]!) ? { entity, id: row.items[0]! } : null;
  return row.line !== '' && ctx.reader.table(entity).get(row.line) ? { entity, id: row.line } : null;
}

export { natureOf };
