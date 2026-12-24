// What the rows of the report offer and open, and what the Tracker pack says
// of its Budget Variance. Oracles: Var_Menu.bas (BuildRows, Var_MenuEnabled),
// Var_View.bas (Var_OnDoubleClick), ribbon/base.xml (the Variance tab).
import { beforeEach, describe, expect, it } from 'vitest';
import { openAction, rowActions } from '../../../src/application/variance/actions';
import { varianceReport, type VarianceResult } from '../../../src/application/variance/report';
import { readVarianceOptions, SECTION_IDS } from '../../../src/domain/variance/options';
import type { ReportRow } from '../../../src/domain/variance/report';
import { trackerPack as TRACKER_PACK } from '../../../src/packs/tracker';
import { varianceFixture, type VarianceFixture } from './support';

let f: VarianceFixture;
beforeEach(async () => {
  f = await varianceFixture();
  f.version(1, 'CURRENT');
  f.entry('BASELINE', 'MANAGED', 'TOOLING', '2026-11', 60000, { activity: f.a.id, baselineVersion: 1 });
  f.entry('ACTUAL', 'MANAGED', 'TOOLING', '2026-11', 25000, { transition: f.x1.id, poNumber: 'PO-1' });
  f.entry('ACTUAL', 'MANAGED', 'OTHER', '2026-10', 7000);
  f.insert('projectEvent', { project: f.project.id, eventDate: '2026-11-20', budgetMonth: '2026-11', description: 'Supplier late' });
});

const report = (): VarianceResult => varianceReport(f.services, f.project.id, { filters: { version: 0, showTotal: true, statusMonth: null } })!;
const row = (result: VarianceResult, section: string, label: string): ReportRow => result.report.sections.find((part) => part.id === section)!.rows.find((candidate) => candidate.label === label)!;
const ids = (result: VarianceResult, target: ReportRow | undefined, readOnly = false, back = true): string[] =>
  rowActions(result.ctx, target, { readOnly, back, eventMonths: result.data.events }).map((action) => action.id);

describe('the menu of a row (F-VAR-14, R-VAR-46)', () => {
  it('R-VAR-46, C-VAR-57 Edit Purchase Order only on a row whose order exists; Comment Variance only on a month; the rest always', () => {
    const result = report();
    expect(ids(result, row(result, 'orders', 'PO-1'))).toEqual(['order', 'events', 'project', 'back', 'filters']);
    // A PN Level of an order is the order: it opens the order, not the PN Level.
    expect(ids(result, row(result, 'orders', 'P/N 0332417130'))).toEqual(['order', 'events', 'project', 'back', 'filters']);
    expect(ids(result, row(result, 'orders', 'TOTAL UNDER ORDER'))).toEqual(['events', 'project', 'back', 'filters']);
    expect(ids(result, row(result, 'monthly', 'Nov 2026'))).toEqual(['comment', 'events', 'project', 'back', 'filters']);
    expect(ids(result, row(result, 'lines', 'P/N 0332417130'))).toEqual(['line', 'events', 'project', 'back', 'filters']);
    expect(ids(result, row(result, 'lines', 'PROJECT TOTAL'))).toEqual(['events', 'project', 'back', 'filters']);
    // Outside any row, and without a view to go back to.
    expect(ids(result, undefined, false, false)).toEqual(['events', 'project', 'filters']);
  });

  it('R-VAR-46 a workspace that cannot be written does not offer to comment; an order deleted since is no longer offered', () => {
    const result = report();
    expect(ids(result, row(result, 'monthly', 'Nov 2026'), true)).toEqual(['events', 'project', 'back', 'filters']);
    const stale = row(result, 'orders', 'PO-1');
    f.ws.store.tx({ label: 'Delete' }, (w) => { w.remove('purchaseOrder', f.order.id); });
    expect(ids(result, stale)).toEqual(['events', 'project', 'back', 'filters']);
    // F-VAR-09: "This purchase order no longer exists."
    expect(openAction(result.ctx, stale, { readOnly: false, back: true })).toEqual({ id: 'gone' });
  });

  it('F-VAR-09, F-VAR-12 the double click: the order of an order row or of one of its lines, the events of a month that has some, else its comment', () => {
    const result = report();
    const state = { readOnly: false, back: true, eventMonths: result.data.events };
    expect(openAction(result.ctx, row(result, 'orders', 'PO-1'), state)).toEqual({ id: 'order', target: f.order.id });
    expect(openAction(result.ctx, row(result, 'orders', 'P/N 0332417130'), state)).toEqual({ id: 'order', target: f.order.id });
    expect(openAction(result.ctx, row(result, 'monthly', 'Nov 2026'), state)).toEqual({ id: 'events', target: '2026-11' });
    expect(openAction(result.ctx, row(result, 'monthly', 'Oct 2026'), state)).toEqual({ id: 'comment', target: '2026-10' });
    // Read-only: nothing is begun; the (empty) list of the month is shown.
    expect(openAction(result.ctx, row(result, 'monthly', 'Oct 2026'), { ...state, readOnly: true })).toEqual({ id: 'events', target: '2026-10' });
    expect(openAction(result.ctx, row(result, 'lines', 'P/N 0332417130'), state)).toEqual({ id: 'line', target: f.x1.id });
    expect(openAction(result.ctx, row(result, 'lines', 'PROJECT TOTAL'), state)).toEqual({ id: 'project' });
    expect(openAction(result.ctx, row(result, 'orders', 'TOTAL UNDER ORDER'), state)).toBeUndefined();
  });

  it('F-VAR-17 the report is read-only: reading it, whatever the filters, writes nothing and adds no gesture to the history', () => {
    const before = { gestures: f.ws.store.undoStack().length, entries: f.entries().length };
    report();
    varianceReport(f.services, f.project.id, { filters: { version: 7, showTotal: false, statusMonth: '2026-09' } });
    expect({ gestures: f.ws.store.undoStack().length, entries: f.entries().length }).toEqual(before);
  });
});

describe('the Budget Variance of the Tracker pack', () => {
  const options = readVarianceOptions(TRACKER_PACK.features?.variance)!;

  it('F-VAR-01, C-VAR-56 the report is a view of the project named Budget Variance, of the generic kind "report"', () => {
    expect(TRACKER_PACK.views.find((view) => view.kind === 'report')).toMatchObject({ id: 'budgetVariance', label: 'Budget Variance', scope: 'project' });
    expect(TRACKER_PACK.labels?.['variance.title']).toBe('Budget Variance');
  });

  it('R-VAR-45, C-VAR-16..19, C-VAR-31, C-VAR-32, C-VAR-46 the sections in the order of the original, the levels, the tree and the caps are data of the pack', () => {
    expect(options.sections).toEqual([...SECTION_IDS]);
    expect(options.levelDimension).toBe('type');
    expect(options.tree).toEqual({ levels: ['line', 'type', 'category', 'item'], gateDimension: 'type', listOrder: ['type'], adjustment: { dimension: 'category', role: 'reserved', by: 'type' } });
    expect(options.caps).toEqual({ excludedOrders: 10, noRate: 15, eventNote: 2000 });
    // C-VAR-35: the progress of the Tracker is estimated from time: no entered % complete.
    expect(options.progressField).toBeUndefined();
  });

  it('C-VAR-01..06, R-VAR-41 the filters and the thresholds are settings: 30,000.00 and 10 % as delivered, shared for the workspace', () => {
    expect(options.filters).toEqual({ projectSetting: 'Tracker_BudgetProject', versionSetting: 'Tracker_BudgetBaselineVersion', totalSetting: 'Tracker_VarianceProjectTotal', statusMonthSetting: 'Tracker_VarianceStatusMonth' });
    expect(options.alerts).toEqual({ amountSetting: 'Tracker_VarianceAlertAmount', percentSetting: 'Tracker_VarianceAlertPercent', amount: 3000000, percent: 10 });
    const setting = (key: string) => TRACKER_PACK.settings.find((candidate) => candidate.key === key);
    expect(setting('Tracker_VarianceAlertAmount')).toMatchObject({ scope: 'workspace', default: 3000000 });
    expect(setting('Tracker_VarianceAlertPercent')).toMatchObject({ scope: 'workspace', default: 10 });
    expect(setting('Tracker_VarianceProjectTotal')).toMatchObject({ scope: 'user' });
    expect(setting('Tracker_VarianceStatusMonth')).toMatchObject({ scope: 'user' });
  });

  it('F-VAR-15, F-VAR-16, C-VAR-58 Back returns to the Budget; Compare Versions is the command of the budget versions, offered from the report', () => {
    expect(options.backView).toBe('budget');
    expect(TRACKER_PACK.views.find((view) => view.id === options.backView)).toMatchObject({ label: 'Budget' });
    expect(options.links).toEqual(['budget.versions.compare']);
  });

  it('C-VAR-61 the notes and the messages of the original are said word for word (the wording of the engine, or a label of the pack over it)', () => {
    const say = (key: string, params?: Record<string, unknown>): string => f.ws.i18n.t(key, params);
    varianceReport(f.services, f.project.id);
    expect(say('variance.note.noBaseline')).toBe('No baseline version: Budget (BAC) is 0, so VAC shows the whole EAC as an overrun.');
    expect(say('variance.unknownVersion', { project: 'P1', version: 7 })).toBe('Project P1 has no baseline v7.\nShowing the active version instead.');
    expect(say('variance.menu.orderGone')).toBe('This purchase order no longer exists: refresh the variance.');
    expect(say('variance.row.own')).toBe('Not broken down to activity');
    expect(say('variance.row.outside')).toBe('Outside its PN Levels');
    expect(say('variance.info.noRate', { names: 'P/N 123 - Design (CAD)', others: say('variance.info.noRateOthers', { count: 2 }) }))
      .toBe('NOT COUNTED (no rate): P/N 123 - Design (CAD) ... and 2 other(s). Set the rates in Setup > Settings > Currencies...');
    expect(say('refusal.VAR_VERSION')).toBe('Baseline Version: leave it empty for the active version, or type a version number from 1 to 9999.');
  });
});
