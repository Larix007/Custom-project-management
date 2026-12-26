// The spread tool of a work item and the write-back of the computed scenario
// (R-BUD-40..45, R-DAT-76..78): the months of a manual spread are read and
// saved as one gesture, with the mode and the cost that follow; a month typed
// in the budget or in the cost cells of the schedule edits the item itself.
import { retainedCurrency } from '../../domain/budget/currency';
import { windowOf } from '../../domain/budget/forecast';
import type { ManualLine } from '../../domain/budget/forecast';
import {
  convertedLines, entryMonths, evenLines, hasNegativeLine, hasPercentLine, isOutsideWindow, isPercentLines, linesOfEntries, monthWrite, newForecastCost,
  percentOf, percentValue, prefillLines, saveRefusal, spreadTotals, typedEntry, type SpreadTotals,
} from '../../domain/budget/manual';
import { budgetRefusal } from '../../domain/budget/messages';
import { spreadValueOf } from '../../domain/budget/options';
import type { SpreadKind, SpreadWindow } from '../../domain/budget/spread';
import type { Rec, Refusal } from '../../domain/model/records';
import type { MonthKey } from '../../domain/util/dates';
import type { Cents } from '../../domain/util/money';
import { rootIdOf } from '../../domain/work/model';
import { refusalText } from '../i18n/i18n';
import type { Writer } from '../ports/store';
import { budgetContext, monthNames, type BudgetContext, type BudgetServices } from './context';
import { itemCurrency, kindOfItem, leadOfItem, manualLines, projectCurrency } from './forecast';

const cents = (value: unknown): Cents | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

export function windowOfItem(ctx: BudgetContext, item: Rec): SpreadWindow | null {
  const work = ctx.work!;
  const fields = work.options.item.fields;
  return windowOf(item[fields.end], leadOfItem(ctx, item));
}

export interface SpreadView {
  item: Rec;
  kind: SpreadKind;
  /** True when the window opens in percentages: every line that reads is one. */
  percent: boolean;
  target: Cents | null;
  currency: string;
  lines: ManualLine[];
  months: { month: MonthKey; outside: boolean }[];
  totals: SpreadTotals;
  /** A negative line typed in the data: it counts 0 and blocks OK until corrected. */
  blocked: boolean;
}

/** R-BUD-41: what the spread tool shows for an item. Coming from another mode, the months start from what that mode spread. */
export function spreadOf(ctx: BudgetContext, itemId: string): SpreadView | undefined {
  const work = ctx.work;
  const forecast = ctx.options.forecast;
  const item = work ? ctx.reader.table(work.options.item.entity).get(itemId) : undefined;
  if (!work || !forecast || !item) return undefined;
  const kind = kindOfItem(ctx, item);
  const span = windowOfItem(ctx, item);
  const target = cents(item[forecast.fields.cost]);
  const stored: ManualLine[] = manualLines(ctx, itemId).map(({ month, value, percent }) => ({ month, value, percent }));
  const lines = kind === 'manual' ? stored : prefillLines(kind, target ?? 0, span, forecast.countsRemainingDays);
  return {
    item, kind, percent: isPercentLines(lines), target, currency: itemCurrency(ctx, item, rootIdOf(work, item)), lines,
    months: entryMonths(span, lines).map((month) => ({ month, outside: isOutsideWindow(month, span) })),
    totals: spreadTotals(lines, Math.max(0, target ?? 0)), blocked: hasNegativeLine(stored),
  };
}

export { convertedLines, evenLines, spreadTotals, percentValue };

/** The months of an item already above an amount typed for it: what they add up to as the budget counts them, and the amount. */
export interface RaisedTotal {
  months: Cents;
  typed: Cents;
  currency: string;
}

/**
 * R-SMX-49 (Smx_CostView.AdjustSpread, V-285): an amount typed in a locked cost cell is handed to the spread tool as
 * its Total; when the months of the item, typed in amounts, already add up to more, the tool will open with THEIR
 * total (Dom_ManualSpread.BudgetTotal), which is said and asked first. Undefined when nothing is raised: no amount
 * typed, no month, months in percentages, or months within the amount.
 */
export function raisedTotal(ctx: BudgetContext, itemId: string, typed: unknown): RaisedTotal | undefined {
  const work = ctx.work;
  const item = work ? ctx.reader.table(work.options.item.entity).get(itemId) : undefined;
  if (!work || !ctx.options.forecast || !item) return undefined;
  const entry = typedEntry(typed, false);
  if (entry.blank || !('cents' in entry)) return undefined;
  const lines: ManualLine[] = manualLines(ctx, itemId).map(({ month, value, percent }) => ({ month, value, percent }));
  // Dom_ManualSpread.TryAmountTotal: at least one month, and none in percentages.
  if (lines.length === 0 || hasPercentLine(lines)) return undefined;
  const months = spreadTotals(lines, Math.max(0, entry.cents)).total;
  return months > entry.cents ? { months, typed: entry.cents, currency: itemCurrency(ctx, item, rootIdOf(work, item)) } : undefined;
}

/** Replaces the lines of an item: a row kept is updated in place, the others added or removed (R-DAT-77). */
function writeLines(ctx: BudgetContext, w: Writer, item: Rec, lines: readonly ManualLine[]): void {
  const spread = ctx.options.forecast!.spread!;
  const stored = manualLines({ ...ctx, reader: w }, item.id).map((line) => line.rec);
  const extra = w.table(spread.entity).find(spread.fields.item, item.id).filter((rec) => !stored.some((held) => held.id === rec.id));
  const free = [...stored, ...extra];
  for (const line of lines) {
    const values: Record<string, unknown> = { [spread.fields.month]: line.month, [spread.fields.amount]: line.percent ? null : line.value };
    if (spread.fields.percent) values[spread.fields.percent] = line.percent ? Number(percentValue(percentOf(line.value) ?? 0n)) : null;
    const index = free.findIndex((rec) => rec[spread.fields.month] === line.month);
    const reused = index >= 0 ? free.splice(index, 1)[0]! : undefined;
    if (reused) {
      const patch = Object.fromEntries(Object.entries(values).filter(([key, value]) => (reused[key] ?? null) !== (value ?? null)));
      if (Object.keys(patch).length > 0) w.update(spread.entity, reused.id, patch);
    } else {
      const root = ctx.work!.levels[0];
      if (spread.fields.project && root) values[spread.fields.project] = rootIdOf(ctx.work!, item);
      w.insert(spread.entity, { [spread.fields.item]: item.id, ...values });
    }
  }
  for (const rec of free) w.remove(spread.entity, rec.id);
}

export type SpreadOutcome = { ok: true; cost: Cents | null; lines: number } | { ok: false; refusal: Refusal };

const worded = (services: BudgetServices, refusal: Refusal): SpreadOutcome => ({ ok: false, refusal: { ...refusal, message: refusalText(services.i18n, refusal) } });

export interface SpreadSave {
  entries: readonly { month: MonthKey; text: unknown }[];
  percent: boolean;
  /** The Total typed in the window (the cost); blank keeps the one of the item. */
  total?: unknown;
}

/**
 * R-BUD-40..42: OK of the spread tool, in ONE gesture: the lines replace
 * those of the item, the item becomes manual, and its cost is the Total — in
 * amounts, raised to the months when they go beyond it; percentages need a
 * Total and add up to 100 at most.
 */
export function saveSpread(services: BudgetServices, itemId: string, input: SpreadSave, label: string): SpreadOutcome {
  const ctx = budgetContext(services);
  const view = ctx ? spreadOf(ctx, itemId) : undefined;
  const forecast = ctx?.options.forecast;
  if (!ctx || !view || !forecast?.spread) return worded(services, budgetRefusal('BUD_FC_GONE'));
  if (view.blocked) return worded(services, budgetRefusal('BUD_FC_NEGATIVE'));
  const read = linesOfEntries(input.entries, input.percent, monthNames(services));
  if (read.refusal) return worded(services, read.refusal);
  const typedTotal = typedEntry(input.total ?? '', false);
  if (!typedTotal.blank && 'refusal' in typedTotal) return worded(services, typedTotal.refusal);
  const base = !typedTotal.blank && 'cents' in typedTotal ? typedTotal.cents : view.target;
  if (input.percent && read.lines.length > 0 && base === null) return worded(services, budgetRefusal('BUD_SPREAD_NEEDS_TOTAL'));
  const over = saveRefusal(read.lines, input.percent);
  if (over) return worded(services, over);
  const cost = read.lines.length === 0 || input.percent ? base : spreadTotals(read.lines, Math.max(0, base ?? 0)).total;
  const result = services.store.tryTx({ label, command: 'budget.spread' }, (w) => {
    const live = budgetContext(services, w)!;
    const item = w.table(live.work!.options.item.entity).get(itemId)!;
    writeLines(live, w, item, read.lines);
    const patch: Record<string, unknown> = {};
    const mode = forecast.fields.mode;
    const manual = spreadValueOf(live.lists, forecast, 'manual');
    if (mode && manual !== undefined && item[mode] !== manual) patch[mode] = manual;
    if (cost !== null && item[forecast.fields.cost] !== cost) patch[forecast.fields.cost] = cost;
    if (Object.keys(patch).length > 0) w.update(live.work!.options.item.entity, itemId, patch);
  });
  return result.ok ? { ok: true, cost, lines: read.lines.length } : { ok: false, refusal: result.refusal };
}

export type CellAnswer =
  | { kind: 'write' }
  /** Refused; the item is offered for opening (its form or its spread). */
  | { kind: 'item'; refusal: Refusal; item: string }
  /** Refused; the list of the items of the cell is offered. */
  | { kind: 'list'; refusal: Refusal }
  | { kind: 'refuse'; refusal: Refusal };

export interface ForecastCell {
  /** The items the line holds (one, for a month to be typed). */
  items: readonly string[];
  rollup?: boolean;
  column: 'month' | 'notDated' | 'other';
  /** Why the budget is read-only (shown converted, filtered), if it is. */
  lockText?: string;
}

/** R-BUD-43: what answers an amount typed in a cell of the computed scenario, in the order of the original. */
export function cellAnswer(services: BudgetServices, cell: ForecastCell): CellAnswer {
  const ctx = budgetContext(services);
  const say = (refusal: Refusal): Refusal => ({ ...refusal, message: refusalText(services.i18n, refusal) });
  if (cell.rollup) return { kind: 'list', refusal: say(budgetRefusal('BUD_FC_ROLLUP')) };
  if (cell.items.length > 1) return { kind: 'list', refusal: say(budgetRefusal('BUD_FC_SHARED', { count: cell.items.length })) };
  const work = ctx?.work;
  const forecast = ctx?.options.forecast;
  const item = work && cell.items[0] ? ctx.reader.table(work.options.item.entity).get(cell.items[0]) : undefined;
  if (!ctx || !work || !forecast?.spread || !item) return { kind: 'refuse', refusal: say(budgetRefusal('BUD_FC_GONE')) };
  const offer = (refusal: Refusal): CellAnswer => ({ kind: 'item', refusal: say(refusal), item: item.id });
  if (cell.lockText) return offer({ code: 'BUD_FC_READ_ONLY', message: cell.lockText, params: { text: cell.lockText } });
  const kind = kindOfItem(ctx, item);
  const lines = manualLines(ctx, item.id);
  const project = projectCurrency(ctx, rootIdOf(work, item));
  const own = retainedCurrency(forecast.fields.currency ? item[forecast.fields.currency] : '', project, project);
  if (kind !== 'manual') return offer(budgetRefusal('BUD_FC_AUTOMATIC', { mode: forecast.modeList ? ctx.lists.label(forecast.modeList, spreadValueOf(ctx.lists, forecast, kind) ?? '') : kind }));
  if (hasPercentLine(lines)) return offer(budgetRefusal('BUD_FC_PERCENT'));
  if (hasNegativeLine(lines)) return offer(budgetRefusal('BUD_FC_NEGATIVE'));
  if (own !== project) return offer(budgetRefusal('BUD_FC_CURRENCY', { item: own, project }));
  if (cell.column === 'notDated') return offer(budgetRefusal('BUD_FC_NOT_DATED'));
  if (cell.column !== 'month') return offer(budgetRefusal('BUD_FC_COLUMN'));
  return { kind: 'write' };
}

/** The write of one month inside a transaction: the lines, then the cost that follows them (R-BUD-44). */
export function writeMonth(ctx: BudgetContext, w: Writer, itemId: string, month: MonthKey, typed: unknown, names?: readonly string[]): Refusal | null {
  const forecast = ctx.options.forecast!;
  const entity = ctx.work!.options.item.entity;
  const item = w.table(entity).get(itemId);
  if (!item) return budgetRefusal('BUD_FC_GONE');
  const before: ManualLine[] = manualLines({ ...ctx, reader: w }, itemId).map(({ month: m, value, percent }) => ({ month: m, value, percent }));
  const written = monthWrite(before, month, typed, names);
  if ('refusal' in written) return written.refusal;
  writeLines({ ...ctx, reader: w }, w, item, written.lines);
  const cost = newForecastCost(cents(item[forecast.fields.cost]), before, written.lines);
  if (item[forecast.fields.cost] !== cost) w.update(entity, itemId, { [forecast.fields.cost]: cost });
  return null;
}

export interface MonthEdit {
  item: string;
  month: MonthKey;
  /** Blank removes the month; 0 is a month of 0. */
  amount: unknown;
}

/**
 * R-BUD-43..45: months of the computed scenario typed (one cell, a paste, a
 * fill): each one edits its item; all or nothing in one gesture — a cell
 * refused refuses the whole, the reason of each cell given.
 */
export function writeForecastMonths(services: BudgetServices, edits: readonly MonthEdit[], label: string, lockText?: string): SpreadOutcome {
  const refusals: string[] = [];
  let first: Refusal | undefined;
  for (const edit of edits) {
    const answer = cellAnswer(services, { items: [edit.item], column: 'month', lockText });
    if (answer.kind !== 'write') { first ??= answer.refusal; refusals.push(answer.refusal.message); }
  }
  if (first) return { ok: false, refusal: edits.length > 1 ? { ...first, message: [...new Set(refusals)].slice(0, 8).join('\n\n') } : first };
  const result = services.store.tryTx({ label, command: 'budget.forecastMonth' }, (w) => {
    const live = budgetContext(services, w)!;
    for (const edit of edits) {
      const refusal = writeMonth(live, w, edit.item, edit.month, edit.amount, monthNames(services));
      if (refusal) w.refuse(refusal.code, refusalText(services.i18n, refusal), { params: refusal.params });
    }
  });
  return result.ok ? { ok: true, cost: null, lines: edits.length } : { ok: false, refusal: result.refusal };
}
