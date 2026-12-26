// The gestures of a pivot view on its cells (Tracker Bmx_Edit.HandleChange,
// HandleCell, HandlePaste, Bmx_ForecastEdit; F-BUD-11, F-BUD-12, F-BUD-23,
// F-BUD-24, R-BUD-76, R-BUD-77): a cell typed, a block pasted, filled or
// cleared go through ONE plan. The plan is analysed before anything is
// written — what refuses the whole gesture is said at once; what needs an
// answer (the reason of a closed month, a line under open orders, several
// months of the computed scenario) is asked first — then written in ONE
// entry of the history, cell by cell, each cell left out reported with its
// reason. The same rules as the form and an import: applyPlan writes.
import { amountText, futureRefusal, isAmountChange, splitRefusal, type TypedAmount } from '../../domain/budget/actuals';
import { budgetRefusal } from '../../domain/budget/messages';
import { closedThrough } from '../../domain/budget/periods';
import { analyseTyped, skipGroups, skipReport, type TypedCell } from '../../domain/budget/pivot-cells';
import { hidesWrite } from '../../domain/budget/pivot-items';
import type { MonthKey } from '../../domain/util/dates';
import { formatCents } from '../../domain/util/money';
import { clean } from '../../domain/util/text';
import { refusalText } from '../i18n/i18n';
import { budgetContext, monthNames, monthText, periodContext, type BudgetServices } from './context';
import { applyPlan, type EntryStep } from './entries';
import { coveredLine, ordersCovering, type Coverage } from './orders';
import { cellAmount, cellName, lockText, pivotCell, rowName, type PivotModel, type PivotRow } from './pivot-model';
import { cellAnswer, writeForecastMonths, type MonthEdit } from './spread-tool';
import { alreadySaid, firstTime } from './warnings';

export interface CellInput {
  rowId: string;
  /** The index of the column in the model. */
  column: number;
  /** Cents, or null for a blank (which deletes). */
  value: TypedAmount;
}

/** A cell left out of a gesture, and why. */
export interface CellSkip { rowId: string; column: number; code: string; reason: string }

interface PlannedCell extends TypedCell { row: PivotRow; column: number; line: string }

export interface EditPlan {
  model: PivotModel;
  typed: PlannedCell[];
  /** The months of the computed scenario the gesture changes: all or nothing (R-BUD-45). */
  computed: (MonthEdit & { rowId: string; column: number })[];
  skipped: CellSkip[];
  /** The closed months the gesture changes: one reason for them all (R-BUD-25). */
  closed: MonthKey[];
  changes: { old: TypedAmount; next: TypedAmount }[];
  /** The lines under open purchase orders, each asked about once (R-BUD-90). */
  orders: { line: string; label: string; coverage: Coverage }[];
  /** The question of a computed gesture of several months (F-BUD-24). */
  confirm?: string;
}

export type PlanResult =
  /** Nothing can be written: said at once. `offer` proposes where the amount is changed instead (R-BUD-43). */
  | { kind: 'refused'; message: string; offer?: { kind: 'item'; item: string; question: string } | { kind: 'list'; rowId: string; column: number; question: string } }
  | { kind: 'ready'; plan: EditPlan };

/** Dom_ForecastEdit.MAX_LISTED: the reasons a refused gesture of the computed scenario lists. */
const MAX_LISTED = 8;

/** A month of the computed scenario is written as it would be typed in its tool: a plain decimal text, blank to remove it. */
const typedText = (value: TypedAmount): string => (value === null ? '' : formatCents(value));

const scenarioLabel = (model: PivotModel, row: PivotRow): string => (row.scenario ? model.ctx.lists.label(model.ctx.options.scenarios.list, row.scenario) || row.scenario : '');

/**
 * R-BUD-76, R-BUD-77: the plan of a gesture. In the order of the original: a
 * single cell of the computed scenario answers by itself (R-BUD-43); the
 * cells of the typed scenarios really changed are analysed (several months,
 * a month to come, a cell of several entries: the whole gesture is refused);
 * when none changes, the cells of the computed scenario make an all-or-nothing
 * gesture; otherwise they are left out, counted.
 */
export function planCellEdits(services: BudgetServices, model: PivotModel, inputs: readonly CellInput[]): PlanResult {
  const { i18n } = services;
  const period = periodContext(services, model.ctx);
  const plan: EditPlan = { model, typed: [], computed: [], skipped: [], closed: [], changes: [], orders: [] };
  const typed: PlannedCell[] = [];
  const computed: { row: PivotRow; column: number; month: MonthKey; value: TypedAmount }[] = [];
  for (const input of inputs) {
    const row = model.rows.find((candidate) => candidate.id === input.rowId);
    const column = model.columns[input.column];
    if (!row || !column) continue;
    const cell = pivotCell(services, model, row, input.column);
    if (cell.rule.mode === 'locked' || !column.start) {
      plan.skipped.push({ rowId: row.id, column: input.column, code: cell.rule.mode === 'locked' ? cell.rule.code : 'outside', reason: cell.reason });
    } else if (cell.rule.mode === 'computed') {
      computed.push({ row, column: input.column, month: column.start, value: input.value });
    } else {
      typed.push({
        row, column: input.column, rowKey: row.id, month: column.start, oneMonth: row.nature === 'actual', stored: cellAmount(model, row, input.column), typed: input.value,
        state: cell.month ?? 'open', entries: row.entries.filter((entry) => entry.month === column.start).length, line: coveredLine(model.ctx, row.dims ?? {}),
      });
    }
  }
  // R-BUD-43: one cell of the computed scenario: written to its item, or refused with where it is changed.
  if (inputs.length === 1 && computed.length === 1) {
    const only = computed[0]!;
    const answer = cellAnswer(services, { items: only.row.items, column: 'month' });
    if (answer.kind === 'write') {
      plan.computed.push({ item: only.row.items[0]!, month: only.month, amount: typedText(only.value), rowId: only.row.id, column: only.column });
      return { kind: 'ready', plan };
    }
    if (answer.kind === 'item') return { kind: 'refused', message: answer.refusal.message, offer: { kind: 'item', item: answer.item, question: i18n.t('budget.forecast.offerItem') } };
    if (answer.kind === 'list') return { kind: 'refused', message: answer.refusal.message, offer: { kind: 'list', rowId: only.row.id, column: only.column, question: i18n.t('budget.forecast.offerList') } };
    return { kind: 'refused', message: answer.refusal.message };
  }
  const analysis = analyseTyped(typed);
  if (analysis.kind === 'refused') {
    const cell = analysis.cell;
    const scenario = cell ? scenarioLabel(model, cell.row) : scenarioLabel(model, typed.find((held) => held.oneMonth)!.row);
    const many = inputs.length > 1;
    if (analysis.code === 'severalMonths') return { kind: 'refused', message: refusalText(i18n, budgetRefusal('BUD_ONE_MONTH_PASTE', { scenario })) };
    if (analysis.code === 'future') {
      const text = refusalText(i18n, futureRefusal(scenario, true, cell!.month, false, period)!);
      return { kind: 'refused', message: many ? i18n.t('budget.pivot.nothingWritten', { reason: text }) : text };
    }
    return { kind: 'refused', message: refusalText(i18n, splitRefusal(scenario, many ? cellName(model, cell!.row, cell!.month, monthNames(services)) : '')) };
  }
  // R-BUD-73: under a filter by work item, an amount lands on a line shown, or nowhere.
  const itemKey = model.ctx.options.ledger.dimensions.find((dimension) => dimension.kind === 'item')?.key;
  if (analysis.changed.some((cell) => hidesWrite(model.kept, itemKey ? cell.row.dims?.[itemKey] ?? '' : ''))) return { kind: 'refused', message: i18n.t('budget.pivot.lock.hiddenWrite') };
  if (analysis.changed.length === 0) {
    // R-BUD-45: no cell of a typed scenario changes: the gesture is one of the computed scenario, all or nothing.
    const refused: { row: string; month: MonthKey; reason: string; count: number }[] = [];
    for (const cell of computed) {
      // Each cell answers as it would alone (R-BUD-43); the cells that already hold the value typed are no change.
      if (!isAmountChange(cellAmount(model, cell.row, cell.column), cell.value)) continue;
      const answer = cellAnswer(services, { items: cell.row.items, column: 'month' });
      if (answer.kind === 'write') plan.computed.push({ item: cell.row.items[0]!, month: cell.month, amount: typedText(cell.value), rowId: cell.row.id, column: cell.column });
      else {
        const held = refused.find((group) => group.row === rowName(model, cell.row) && group.reason === answer.refusal.message);
        if (held) held.count += 1; else refused.push({ row: rowName(model, cell.row), month: cell.month, reason: answer.refusal.message, count: 1 });
      }
    }
    if (refused.length > 0) {
      // R-BUD-45 (Dom_ForecastEdit.RefusalText): all or nothing; each row and reason once, eight at most.
      const lines = refused.slice(0, MAX_LISTED).map((group) => i18n.t('budget.pivot.forecast.refused.line', {
        row: group.row, month: monthText(services, group.month), reason: group.reason, more: group.count > 1 ? i18n.t('budget.pivot.forecast.refused.more', { count: group.count - 1 }) : '',
      }));
      if (refused.length > MAX_LISTED) lines.push(i18n.t('budget.pivot.forecast.refused.others', { count: refused.length - MAX_LISTED }));
      return { kind: 'refused', message: i18n.t('budget.pivot.forecast.refused', { count: refused.reduce((sum, group) => sum + group.count, 0), reasons: lines.join('\n') }) };
    }
    if (plan.computed.length > 1) {
      const items = new Set(plan.computed.map((edit) => edit.item)).size;
      plan.confirm = i18n.t(items === 1 ? 'budget.pivot.forecast.confirm.one' : 'budget.pivot.forecast.confirm.many', { months: plan.computed.length, items });
    }
    return { kind: 'ready', plan };
  }
  // A gesture that changes a typed amount is a gesture of the typed scenarios: its cells of the computed scenario are left out, counted.
  for (const cell of computed) {
    plan.skipped.push({ rowId: cell.row.id, column: cell.column, code: 'computed', reason: refusalText(i18n, budgetRefusal('BUD_COMPUTED', { scenario: scenarioLabel(model, cell.row) })) });
  }
  plan.typed = analysis.changed;
  plan.closed = analysis.closed;
  plan.changes = analysis.changed.filter((cell) => cell.oneMonth && cell.state === 'closed').map((cell) => ({ old: cell.stored, next: cell.typed }));
  const asked = new Set<string>();
  for (const cell of plan.typed) {
    if (cell.line === '' || asked.has(cell.line) || alreadySaid(services.store, `order:${cell.line}`)) continue;
    const coverage = ordersCovering(model.ctx, cell.line);
    asked.add(cell.line);
    if (coverage) plan.orders.push({ line: cell.line, label: i18n.t('budget.order.under', { count: coverage.count, amounts: coverage.amounts, line: coverage.label }), coverage });
  }
  return { kind: 'ready', plan };
}

export interface EditAnswers {
  /** The reason of the changes in closed months. */
  reason?: string;
  /** By line under open orders: true to change it, false to leave its cells as they are. */
  orders?: Record<string, boolean>;
}

export interface EditResult {
  written: number;
  skipped: CellSkip[];
  /** Set when the whole gesture was refused (a computed gesture is all or nothing). */
  refused?: string;
}

/**
 * R-BUD-77: writes a plan in ONE entry of the history. A gesture of the
 * computed scenario is all or nothing; the cells of the typed scenarios are
 * written one by one through the plan of the ledger (the level rule, the
 * calendar of periods, the journal of corrections), each cell refused left
 * as it was and reported with its reason.
 */
export function writeCellEdits(services: BudgetServices, plan: EditPlan, answers: EditAnswers, label: string): EditResult {
  const { model } = plan;
  const { i18n } = services;
  const result: EditResult = { written: 0, skipped: [...plan.skipped] };
  if (plan.computed.length > 0) {
    const done = writeForecastMonths(services, plan.computed.map(({ item, month, amount }) => ({ item, month, amount })), label);
    if (done.ok) result.written = plan.computed.length;
    else result.refused = done.refusal.message;
    return result;
  }
  if (plan.typed.length === 0) return result;
  if (plan.closed.length > 0 && clean(answers.reason) === '') {
    result.refused = refusalText(i18n, budgetRefusal('BUD_REASON_REQUIRED', { months: plan.closed.join(', ') }));
    return result;
  }
  // R-BUD-90: a line under open orders is asked about once per session, whatever the answer.
  for (const order of plan.orders) firstTime(services.store, `order:${order.line}`);
  services.store.group({ label, command: 'budget.cells' }, () => {
    for (const cell of plan.typed) {
      if (cell.line !== '' && answers.orders?.[cell.line] === false) {
        result.skipped.push({ rowId: cell.row.id, column: cell.column, code: 'underOrder', reason: i18n.t('budget.pivot.skip.underOrder') });
        continue;
      }
      const step: EntryStep = { project: model.projectId, scenario: cell.row.scenario!, dims: cell.row.dims ?? {}, month: cell.month, amount: cell.typed === null ? null : { cents: cell.typed } };
      const outcome = applyPlan(services, [step], { label, command: 'budget.cells' }, { reason: answers.reason, underOrder: true });
      if (outcome.kind === 'written') result.written += 1;
      else result.skipped.push({ rowId: cell.row.id, column: cell.column, code: 'rules', reason: outcome.kind === 'refused' ? outcome.refusal.message : lockText(services, model, 'heldElsewhere', cell.row) });
    }
  });
  return result;
}

/** R-BUD-77: the report of a gesture that left cells out: what was written, then one line per reason with its count (the pack words a reason its own way). */
export function editReport(services: BudgetServices, result: Pick<EditResult, 'written' | 'skipped'>): string {
  const { i18n } = services;
  const words = { updated: i18n.t('budget.pivot.report.updated'), skipped: i18n.t('budget.pivot.report.skipped'), line: i18n.t('budget.pivot.report.line') };
  return skipReport(result.written, skipGroups(result.skipped), words, (group) => {
    const key = `budget.pivot.report.${group.code}`;
    return i18n.has(key) ? i18n.t(key, { count: group.count, reason: group.reason }) : undefined;
  });
}

/** The label of a gesture in the history: "Budget: 3 amounts". */
export const gestureLabel = (services: BudgetServices, view: string, count: number): string =>
  services.i18n.t(count === 1 ? 'budget.pivot.gesture.cell' : 'budget.pivot.gesture.cells', { view, count });

/** R-BUD-25: the note of the window that asks the reason of a change in closed months. */
export function reasonPrompt(services: BudgetServices, months: readonly MonthKey[], changes: readonly { old: TypedAmount; next: TypedAmount }[]): string {
  const { i18n } = services;
  const ctx = budgetContext(services);
  // R-BUD-25 (Bud_Corrections: Dom_BudgetPeriod.ClosedPartText): the closed month in force, not the stored one alone.
  const inForce = ctx?.options.periods ? ((period) => closedThrough(period.stored, period.current, period.rules))(periodContext(services, ctx)) : null;
  const text = (amount: TypedAmount): string => amountText(amount, i18n.t('budget.entry.none'));
  const names = months.map((month) => monthText(services, month)).join(', ');
  const closed = inForce ? ` (${i18n.t('budget.closedThrough', { month: monthText(services, inForce) })})` : '';
  const one = changes.length === 1;
  return i18n.t(one ? 'budget.correction.prompt.one' : 'budget.correction.prompt.many', {
    month: names, months: names, closed, count: changes.length, old: one ? text(changes[0]!.old) : '', next: one ? text(changes[0]!.next) : '', new: one ? text(changes[0]!.next) : '',
  });
}
