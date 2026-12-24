// What the adjustments of a project show (Tracker Bmx_Sheet notice,
// Dom_GroupAdjust.MarkedRows, Bud_Adjustments.Facts; F-BUD-31, R-BUD-51,
// R-BUD-61): the list of the totals typed with what each one adds up to now,
// the notice of those off target (four named at most), the cells to mark —
// and, beyond the original, the one-click "recalculate" that brings an
// adjustment back to its total typed. Left alone, an adjustment keeps the
// amount the Tracker gives it: drift is shown, never corrected silently.
import { needsReason } from '../../domain/budget/actuals';
import type { ScenarioNature } from '../../domain/budget/options';
import { isComputedTypeTotal, judge, offTargets as groupOffTargets, showsTarget, type AdjNode, type OffTarget } from '../../domain/budget-adjust/group';
import { isAdjustmentCategory, isAllScope, journalKeyOf, journalLineOf } from '../../domain/budget-adjust/model';
import { OFF_TARGET_SHOWN, offTargetNotice, offTargetText, placeText, scopeCaption, filteredOffTargetText } from '../../domain/budget-adjust/texts';
import { isOffTarget, offTargetMonths, scopeTotal } from '../../domain/budget-adjust/total';
import type { MonthKey } from '../../domain/util/dates';
import type { Cents } from '../../domain/util/money';
import type { AdjustmentRow } from '../budget/adjustments';
import { periodContext, type BudgetServices } from '../budget/context';
import { writeCorrection } from '../budget/corrections';
import type { Writer } from '../ports/store';
import { adjustContext, isConverted, readProject, recordOfRow, rowLine, textKit, vocabulary, type AdjustContext, type ProjectReading } from './context';
import { writeGroupRow } from './group';
import { ADJUST_COMMAND, filterOf, recalculateTotal, type AdjustOutcome } from './total';

export interface AdjustmentLine {
  id: string;
  kind: 'total' | 'group';
  nature: ScenarioNature;
  scenario: string;
  /** Where the total was typed ("P/N 0332 / MANAGED / TOOLING / Adjustment", "the total of MANAGED"). */
  where: string;
  month: MonthKey;
  monthLabel: string;
  amount: Cents;
  target: Cents | null;
  /** What its place adds up to now; null when no total typed reads. */
  now: Cents | null;
  /** now - target: 0 on target. */
  drift: Cents;
  reason: string;
  by: string;
  on: string;
}

const typeOf = (a: AdjustContext, row: AdjustmentRow): string => row.dims[a.keys.type] ?? '';
const categoryOf = (a: AdjustContext, row: AdjustmentRow): string => row.dims[a.keys.category] ?? '';

function judged(a: AdjustContext, row: AdjustmentRow, reading: ProjectReading): OffTarget | null {
  if (row.kind !== 'group' || row.month === null || row.target === null) return null;
  return judge(a.rules, { nature: row.nature, line: rowLine(a, row), type: typeOf(a, row), category: categoryOf(a, row), month: row.month, target: row.target }, reading.entries);
}

/** F-BUD-30, F-BUD-31: every total typed of a project, the newest month last, with its drift. */
export function adjustmentList(services: BudgetServices, projectId: string): AdjustmentLine[] {
  const a = adjustContext(services);
  if (!a) return [];
  const kit = textKit(services, a, projectId);
  const reading = readProject(services, a, projectId);
  const lines: AdjustmentLine[] = [];
  for (const row of reading.rows) {
    if (row.month === null) continue;
    let where: string;
    let now: Cents | null = null;
    let drift = 0;
    if (row.kind === 'total') {
      const record = recordOfRow(a, row);
      where = `${services.i18n.t('adjust.list.computedTotal', vocabulary(services, a))}: ${scopeCaption(kit, a.rules, record.scope)}`;
      if (record.target !== null) {
        now = scopeTotal(a.rules, reading.entries, record.month, record.scope);
        drift = isOffTarget(a.rules, record, reading.entries) ? now - record.target : 0;
      }
    } else {
      where = placeText(kit, a.rules, rowLine(a, row), typeOf(a, row), categoryOf(a, row));
      const off = judged(a, row, reading);
      if (row.target !== null) { now = off ? off.total : row.target; drift = off ? off.total - row.target : 0; }
    }
    lines.push({
      id: row.id, kind: row.kind, nature: row.nature, scenario: kit.scenario(row.nature), where, month: row.month, monthLabel: kit.month(row.month), amount: row.amount, target: row.target, now, drift,
      reason: row.reason, by: row.by, on: row.on,
    });
  }
  return lines.sort((x, y) => (x.month < y.month ? -1 : x.month > y.month ? 1 : x.where.localeCompare(y.where)));
}

/** R-BUD-51, R-BUD-61, C-BUD-33: the notice of the adjustments off target among the scenarios the view shows ('' when none). */
export function offTargetNoticeOf(services: BudgetServices, projectId: string, shows: (nature: ScenarioNature) => boolean = () => true, filtered = false): string {
  const a = adjustContext(services);
  if (!a) return '';
  const kit = textKit(services, a, projectId);
  const reading = readProject(services, a, projectId);
  const max = a.options.offTargetShown ?? OFF_TARGET_SHOWN;
  const lead = shows('computed') ? offTargetText(kit, a.rules, reading.records, reading.entries, max) : '';
  const notice = offTargetNotice(kit, a.rules, lead, groupOffTargets(a.rules, reading.targets, reading.entries), shows, vocabulary(services, a).allLines!, max);
  // Under a filter by work item the notice speaks of the whole budget, which the filter hides.
  return filtered ? filteredOffTargetText(kit, notice) : notice;
}

export interface Marks {
  /** True when the cell of the row shows an adjustment off its total typed in that month. */
  has(node: AdjNode, month: MonthKey): boolean;
  count: number;
}

/** F-BUD-31: the cells to mark, for a view filtered by `filter` (a type, or every type). */
export function offTargetMarks(services: BudgetServices, projectId: string, filter: string): Marks {
  const a = adjustContext(services);
  if (!a) return { has: () => false, count: 0 };
  const reading = readProject(services, a, projectId);
  const wanted = filterOf(a, filter);
  const totals = offTargetMonths(a.rules, reading.records, reading.entries, wanted);
  const groups = groupOffTargets(a.rules, reading.targets, reading.entries);
  const byType = new Map<string, Set<string>>();
  return {
    count: totals.size + groups.length,
    has(node, month) {
      if (node.nature === 'computed' && node.role === 'total') return totals.has(`|${month}`);
      if (node.nature === 'computed' && isComputedTypeTotal(a.rules, node)) {
        const type = node.type.toUpperCase();
        if (!byType.has(type)) byType.set(type, offTargetMonths(a.rules, reading.records, reading.entries, node.type));
        return byType.get(type)!.has(`|${month}`);
      }
      // The line of the adjustments of the computed total, under its type.
      if (node.nature === 'computed' && node.role === 'direct' && node.line === '' && isAdjustmentCategory(a.rules, node.category)) return totals.has(`${node.type.toUpperCase()}|${month}`);
      return groups.some((off) => off.month === month && showsTarget(a.rules, node, off, isAllScope(a.rules, wanted) ? '' : wanted));
    },
  };
}

function mayChange(services: BudgetServices, a: AdjustContext, projectId: string, reading: ProjectReading, nature: ScenarioNature): string {
  const kit = textKit(services, a, projectId);
  const lock = services.store.readOnly();
  if (lock.on) return lock.reason ?? kit.say('GRP_LOCKED');
  if (isConverted(services, projectId)) return kit.say('GRP_LOCKED');
  return nature === 'computed' && reading.noRate ? kit.say('GRP_NO_RATE') : '';
}

function recalculateGroup(services: BudgetServices, a: AdjustContext, projectId: string, row: AdjustmentRow, reading: ProjectReading, w: Writer): boolean {
  const off = judged(a, row, reading);
  if (!off || row.month === null || row.target === null) return false;
  const amount = row.amount - (off.total - row.target);
  const line = rowLine(a, row);
  // What the lines now add up to is the total typed: the adjustment has nothing left to hold (R-BUD-57).
  writeGroupRow(services, w, a, projectId, { nature: row.nature, line, type: typeOf(a, row), category: categoryOf(a, row) }, row.month, amount === 0 ? null : amount, row.target, row.reason, [row.id]);
  // R-BUD-58: a closed month of the actuals keeps the change in the journal, under the reason of the adjustment.
  if (row.nature === 'actual' && a.ctx.options.corrections && needsReason(true, row.month, row.amount, amount, periodContext(services, a.ctx))) {
    const dims: Record<string, string> = {};
    for (const dimension of a.ctx.options.ledger.dimensions) {
      dims[dimension.key] = dimension.key === a.keys.type ? typeOf(a, row) : dimension.key === a.keys.category ? categoryOf(a, row) : dimension.key === a.keys.line ? journalLineOf(line)
        : dimension.key === a.keys.item ? journalKeyOf(a.rules, line) : '';
    }
    writeCorrection(services, a.ctx, w, { project: projectId, entry: { scenario: a.scenario.actual, dims }, month: row.month, old: row.amount, next: amount === 0 ? null : amount, reason: row.reason });
  }
  return true;
}

/** F-BUD-31 (improved): "recalculate": the adjustment takes what brings its place back to the total typed (its target and reason stay). */
export function recalculate(services: BudgetServices, projectId: string, id: string): AdjustOutcome<never> {
  const a = adjustContext(services);
  if (!a) return { kind: 'refused', message: services.i18n.t('adjust.ADJ_GONE') };
  const reading = readProject(services, a, projectId);
  const row = reading.rows.find((candidate) => candidate.id === id);
  if (!row || row.month === null) return { kind: 'refused', message: textKit(services, a, projectId).say('ADJ_GONE') };
  if (row.kind === 'total') return recalculateTotal(services, projectId, id);
  const locked = mayChange(services, a, projectId, reading, row.nature);
  if (locked) return { kind: 'refused', message: locked };
  const kit = textKit(services, a, projectId);
  let changed = false;
  const result = services.store.tryTx({ label: services.i18n.t('adjust.gesture.recalculate', { month: kit.month(row.month) }), command: ADJUST_COMMAND }, (w) => {
    const live = adjustContext(services, w) ?? a;
    changed = recalculateGroup(services, live, projectId, row, reading, w);
  });
  if (!result.ok) return { kind: 'refused', message: result.refusal.message };
  return changed ? { kind: 'done', changed: true } : { kind: 'done', changed: false, note: services.i18n.t('adjust.recalculate.none') };
}

/** F-BUD-31 (improved): every adjustment off target recalculated as ONE gesture; returns how many changed. */
export function recalculateAll(services: BudgetServices, projectId: string): AdjustOutcome<never> & { count?: number } {
  const a = adjustContext(services);
  if (!a) return { kind: 'refused', message: services.i18n.t('adjust.ADJ_GONE') };
  const reading = readProject(services, a, projectId);
  const off = adjustmentList(services, projectId).filter((line) => line.drift !== 0);
  if (off.length === 0) return { kind: 'done', changed: false, note: services.i18n.t('adjust.recalculate.none') };
  const locked = mayChange(services, a, projectId, reading, off.some((line) => line.nature === 'computed') ? 'computed' : 'actual');
  if (locked) return { kind: 'refused', message: locked };
  let count = 0;
  const result = services.store.tryTx({ label: services.i18n.t('adjust.gesture.recalculateAll', { count: off.length }), command: ADJUST_COMMAND }, (w) => {
    // One after the other, each on the workspace as the previous one left it: an adjustment may sit inside the total of another.
    for (const line of off) {
      const live = adjustContext(services, w) ?? a;
      const fresh = readProject(services, live, projectId);
      const row = fresh.rows.find((candidate) => candidate.id === line.id);
      if (!row) continue;
      if (row.kind === 'total') { if (recalculateTotal(services, projectId, row.id, w).kind === 'done') count += 1; } else if (recalculateGroup(services, live, projectId, row, fresh, w)) count += 1;
    }
  });
  return result.ok ? { kind: 'done', changed: count > 0, count } : { kind: 'refused', message: result.refusal.message };
}
