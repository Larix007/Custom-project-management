// The Budget Variance of the Tracker pack end to end: the report computed from
// the ledger, the forecast, the orders and the events of a project, with the
// words of the original. Oracles: tests/Tst_Variance.bas (TestReportRows,
// TestReportWithoutOrders, TestInfoLine, TestIndicatorRows, TestScopeLabels),
// tests/Tst_VarianceCommit.bas (TestSectionRows, TestSectionMissingData,
// TestExcludedCap), tests/Tst_VarianceAlert.bas (TestTexts).
import { beforeEach, describe, expect, it } from 'vitest';
import { setRate } from '../../../src/application/budget/currencies';
import { varianceContext } from '../../../src/application/variance/context';
import { reportTable } from '../../../src/application/variance/export';
import { itemsOfProject, progressIndex } from '../../../src/application/variance/reader';
import { varianceReport, type VarianceResult } from '../../../src/application/variance/report';
import { cellIsBad, cellText, type ReportRow, type ReportSection } from '../../../src/domain/variance/report';
import { varianceFixture, type VarianceFixture } from './support';

let f: VarianceFixture;
beforeEach(async () => { f = await varianceFixture(); });

const report = (): VarianceResult => varianceReport(f.services, f.project.id)!;
const section = (result: VarianceResult, id: string): ReportSection => result.report.sections.find((candidate) => candidate.id === id)!;
const texts = (part: ReportSection, row: ReportRow): string[] => part.columns.map((column) => cellText(column, row.cells[column.id]));
const table = (part: ReportSection): string[] => part.rows.map((row) => `${'  '.repeat(row.depth)}${row.label} | ${texts(part, row).join(' | ')}`);
const rowOf = (part: ReportSection, label: string): ReportRow => part.rows.find((row) => row.label === label)!;

/** Baseline v1 in force: 600.00 on the first activity (Nov), 200.00 on its PN Level (Oct); actuals 250.00 on PO-1 and 70.00 on no order. */
function seed(): void {
  f.version(1, 'CURRENT');
  f.entry('BASELINE', 'MANAGED', 'TOOLING', '2026-11', 60000, { activity: f.a.id, baselineVersion: 1 });
  f.entry('BASELINE', 'MANAGED', 'QUALITY', '2026-10', 20000, { transition: f.x1.id, baselineVersion: 1 });
  f.entry('ACTUAL', 'MANAGED', 'TOOLING', '2026-11', 25000, { transition: f.x1.id, poNumber: 'po-1' });
  f.entry('ACTUAL', 'MANAGED', 'OTHER', '2026-10', 7000);
}

describe('the report of a project (F-VAR-01, R-VAR-45)', () => {
  it('R-VAR-10 the activities of a category follow their names (the part, then the type), upper case compared byte by byte, whatever their identifiers', async () => {
    // Created in every order, each time in a new workspace: the identifiers are random, the lines must not follow them.
    const found: string[][] = [];
    for (const order of [[1, 2, 3], [3, 2, 1], [2, 3, 1], [3, 1, 2], [1, 3, 2], [2, 1, 3]]) {
      f = await varianceFixture();
      for (const n of order) f.activity({ transition: f.x1.id, type: f.partTypes[n]!.id, forecastedTotalCost: 1000 * n, forecastedCompletionDate: '2027-01-20', leadTime: 0 });
      const lines = section(report(), 'lines');
      found.push(lines.rows.filter((row) => row.depth === 3 && row.label.startsWith('0332417130 - ')).map((row) => row.label));
    }
    expect(found[0]).toHaveLength(4);
    const sorted = [...found[0]!].sort((a, b) => (a.toUpperCase() < b.toUpperCase() ? -1 : a.toUpperCase() > b.toUpperCase() ? 1 : 0));
    for (const labels of found) expect(labels).toEqual(sorted);
  });

  it('F-VAR-01, R-VAR-45, C-VAR-56 the title, the information line and the six sections in the order of the original', () => {
    seed();
    const result = report();
    expect(result.report.title).toBe('Budget Variance');
    expect(result.report.info.join('  --  ')).toBe(
      'Project P-100  --  currency USD  --  reference: baseline v1  --  project total: hidden  --  status month: Nov 2026'
      + '  --  red gap: Forecast - Actual over 30,000.00 or 10% of the forecast: 1 month');
    expect(result.report.sections.map((part) => [part.id, part.title])).toEqual([
      ['lines', 'Budget Variance'], ['indicators', 'Cost indicators'], ['commitments', 'Commitments and budget changes'], ['earned', 'Earned value'],
      ['orders', 'Committed vs invoiced'], ['monthly', 'Monthly variance - Forecast (MML) vs Actual'],
    ]);
  });

  it('F-VAR-04, R-VAR-03, R-VAR-04, R-VAR-06, R-VAR-08, R-VAR-12, C-VAR-19, C-VAR-20, C-VAR-22 the lines: PN Level > Budget Type > Expense Category > activity, the three amounts side by side', () => {
    seed();
    const lines = section(report(), 'lines');
    expect([lines.labelTitle, ...lines.columns.map((column) => column.title)]).toEqual(
      ['Item', 'Budget (BAC)', 'Estimate at Completion (EAC)', 'Actual (AC)', 'Variance at Completion (VAC)', 'Estimate to Complete (ETC)']);
    expect(table(lines)).toEqual([
      'Project level | 0.00 | 0.00 | 70.00 | - | -70.00',
      '  MANAGED | 0.00 | 0.00 | 70.00 | - | -70.00',
      '    OTHER | 0.00 | 0.00 | 70.00 | - | -70.00',
      'P/N 0332417130 | 800.00 | 1,000.00 | 250.00 | -200.00 | 750.00',
      '  MANAGED | 800.00 | 1,000.00 | 250.00 | -200.00 | 750.00',
      '    OTHER | 0.00 | 1,000.00 | 0.00 | -1,000.00 | 1,000.00',
      '      0332417130 - CR / CRAM Created | 0.00 | 1,000.00 | 0.00 | -1,000.00 | 1,000.00',
      '    QUALITY | 200.00 | 0.00 | 0.00 | +200.00 | -',
      '    TOOLING | 600.00 | 0.00 | 250.00 | +600.00 | -250.00',
      '      Not broken down to activity | 0.00 | 0.00 | 250.00 | - | -250.00',
      '      0332417130 - CR / CRAM Created | 600.00 | 0.00 | 0.00 | +600.00 | -',
      'P/N 0332417131 | 0.00 | 400.00 | 0.00 | -400.00 | 400.00',
      '  MANAGED | 0.00 | 400.00 | 0.00 | -400.00 | 400.00',
      '    OTHER | 0.00 | 400.00 | 0.00 | -400.00 | 400.00',
      '      0332417131 - CR / CRAM Created | 0.00 | 400.00 | 0.00 | -400.00 | 400.00',
    ]);
    // C-VAR-48, C-VAR-49, C-VAR-53: an overrun and actuals above the estimate are in red; a favourable gap is not.
    const level = rowOf(lines, 'P/N 0332417130');
    const column = (id: string) => lines.columns.find((candidate) => candidate.id === id)!;
    expect(cellIsBad(column('vac'), level.cells.vac)).toBe(true);
    expect(cellIsBad(column('etc'), level.cells.etc)).toBe(false);
    expect(cellIsBad(column('etc'), rowOf(lines, 'Project level').cells.etc)).toBe(true);
    // F-VAR-14: a line of the hierarchy and a work item can be opened from their row.
    expect(level.targets).toEqual([{ kind: 'line', id: f.x1.id }]);
    expect(lines.rows[6]!.targets).toEqual([{ kind: 'item', id: f.a.id }]);
  });

  it('R-VAR-07, R-VAR-13, C-VAR-03 the total of the project is the first row when it is asked for', () => {
    seed();
    expect(f.ws.settings.set('Tracker_VarianceProjectTotal', true).ok).toBe(true);
    const result = report();
    const lines = section(result, 'lines');
    expect(table(lines)[0]).toBe('PROJECT TOTAL | 800.00 | 1,400.00 | 320.00 | -600.00 | 1,080.00');
    expect(lines.rows[0]).toMatchObject({ kind: 'total', bold: true, targets: [{ kind: 'project', id: f.project.id }] });
    expect(result.report.info).toContain('project total: shown');
  });

  it('F-VAR-05, R-VAR-14, R-VAR-15, C-VAR-17, C-VAR-24, C-VAR-51 the indicators: the project then each budget type that carries an amount; an empty cell without a denominator', () => {
    seed();
    const indicators = section(report(), 'indicators');
    expect([indicators.labelTitle, ...indicators.columns.map((column) => column.title)]).toEqual(['Level', '% spent (AC / BAC)', '% of EAC spent (AC / EAC)', 'VAC % (VAC / BAC)']);
    expect(table(indicators)).toEqual(['Project | 40.0% | 22.9% | -75.0%', 'MANAGED | 40.0% | 22.9% | -75.0%']);
    // A level without a budget: every share of it is empty (never a division by zero, never a sign that flips).
    f.entry('ACTUAL', 'CAPITAL', 'TOOLING', '2026-10', 1000);
    expect(table(section(report(), 'indicators'))[2]).toBe('CAPITAL |  |  | ');
    expect(indicators.notes).toEqual([
      'VAC = BAC - EAC: negative = overrun, in red. ETC = EAC - AC: negative = actuals above the estimate, in red.',
      'EAC = forecast of the activities (every month, not dated, adjustments) + actuals of cancelled activities (0.00).',
    ]);
  });

  it('F-VAR-06, R-VAR-17..20, C-VAR-30, C-VAR-49, C-VAR-50 the commitments: what is open, what is left, the original budget and its approved changes', () => {
    seed();
    const commitments = section(report(), 'commitments');
    expect([commitments.labelTitle, ...commitments.columns.map((column) => column.title)]).toEqual(['Measure', 'Amount', 'How it is computed']);
    expect(table(commitments)).toEqual([
      'Open commitments | 350.00 | Left to invoice on the open orders in USD (an over-invoiced order counts 0)',
      'Available | 130.00 | BAC - AC - open commitments',
      'Left to commit | 730.00 | EAC - AC - open commitments: negative = already above the EAC',
      'Original budget | 800.00 | BAC of baseline v1, the first version applied',
      'Approved changes | 0.00 | BAC of baseline v1 - original budget: 0 revisions',
    ]);
  });

  it('R-VAR-19, R-VAR-20, C-VAR-29 a revision applied: the original budget stays the one of the first version, the changes are signed', () => {
    f.version(1, 'SUPERSEDED');
    f.version(2, 'CURRENT');
    f.version(3, 'DRAFT');
    f.entry('BASELINE', 'MANAGED', 'TOOLING', '2026-11', 420000, { baselineVersion: 1 });
    f.entry('BASELINE', 'MANAGED', 'TOOLING', '2026-11', 500000, { baselineVersion: 2 });
    f.entry('BASELINE', 'MANAGED', 'TOOLING', '2026-11', 450000, { baselineVersion: 3 });
    const applied = section(report(), 'commitments');
    expect(table(applied).slice(3)).toEqual([
      'Original budget | 4,200.00 | BAC of baseline v1, the first version applied',
      'Approved changes | +800.00 | BAC of baseline v2 - original budget: 1 revision',
    ]);
    // C-VAR-50: the approved changes are never red.
    expect(cellIsBad(applied.columns[0]!, rowOf(applied, 'Approved changes').cells.amount)).toBe(false);
    expect(f.ws.settings.set('Tracker_BudgetBaselineVersion', 3).ok).toBe(true);
    expect(table(section(report(), 'commitments'))[4]).toBe('Approved changes | +300.00 | BAC of v3 (not applied yet) - original budget: 1 revision applied');
  });

  it('F-VAR-08, R-VAR-21..25, C-VAR-33, C-VAR-34 committed against invoiced: the order, its PN Levels, the total under order and the actuals outside', () => {
    seed();
    const orders = section(report(), 'orders');
    expect([orders.labelTitle, ...orders.columns.map((column) => column.title)]).toEqual(['Order', 'Committed', 'Invoiced', 'Left to invoice', 'Status', 'Supplier']);
    expect(table(orders)).toEqual([
      'PO-1 | 600.00 | 250.00 | 350.00 | IN PROGRESS | S01',
      '  P/N 0332417130 | 600.00 | 250.00 | 350.00 | IN PROGRESS | ',
      'TOTAL UNDER ORDER | 600.00 | 250.00 | 350.00 |  | ',
      'Actuals with no purchase order | 70.00 |  |  |  | ',
    ]);
    // F-VAR-09: the row of an order and the rows of its lines open the order.
    expect(orders.rows[0]!.targets).toEqual([{ kind: 'order', id: f.order.id }]);
    expect(orders.rows[1]!.targets).toEqual([{ kind: 'order', id: f.order.id }]);
  });

  it('R-VAR-16, R-VAR-22..25, C-VAR-28, C-VAR-33 every status of an order row: over-invoiced, outside its lines, closed with a remainder, another currency, unknown order', () => {
    seed();
    const supplier = f.ws.store.table('supplier').all()[0]!.id;
    f.entry('ACTUAL', 'MANAGED', 'TOOLING', '2026-11', 40000, { transition: f.x1.id, poNumber: 'PO-1' });
    f.entry('ACTUAL', 'MANAGED', 'TOOLING', '2026-11', 10000, { transition: f.x2.id, poNumber: 'PO-1' });
    f.insert('purchaseOrder', { project: f.project.id, number: 'PO-2', supplier, amount: 50000, status: 'CLOSED' });
    f.entry('ACTUAL', 'MANAGED', 'OTHER', '2026-10', 20000, { poNumber: 'PO-2' });
    expect(setRate(f.services, 'CAD', '0.74').ok).toBe(true);
    f.insert('purchaseOrder', { project: f.project.id, number: 'CA-1', supplier, amount: 90000, currency: 'CAD' });
    f.insert('purchaseOrder', { project: f.project.id, number: 'PO-3', supplier, amount: 10000 });
    f.entry('ACTUAL', 'MANAGED', 'OTHER', '2026-10', 30000, { poNumber: 'PO-99' });
    const result = report();
    expect(table(section(result, 'orders'))).toEqual([
      'PO-1 | 600.00 | 750.00 | -150.00 | OVER-INVOICED | S01',
      '  P/N 0332417130 | 600.00 | 650.00 | -50.00 | OVER-INVOICED | ',
      '  Outside its PN Levels |  | 100.00 |  | NOT ON A PO LINE | ',
      'PO-2 | 500.00 | 200.00 | 300.00 | CLOSED, LEFT TO INVOICE | S01',
      // The remainder of an order in another currency would subtract units: it is left empty.
      'CA-1 | 900.00 | 0.00 |  | OTHER CURRENCY (CAD) | S01',
      'PO-3 | 100.00 | 0.00 | 100.00 | NOTHING INVOICED | S01',
      'TOTAL UNDER ORDER | 1,200.00 | 950.00 | 250.00 |  | ',
      'Actuals with no purchase order | 70.00 |  |  |  | ',
      'Actuals citing an unknown purchase order | 300.00 |  |  |  | ',
    ]);
    // R-VAR-17, C-VAR-31: only PO-3 is open with something left in USD; the open order in CAD is named.
    const commitments = section(result, 'commitments');
    expect(table(commitments)[0]).toBe('Open commitments | 100.00 | Left to invoice on the open orders in USD (an over-invoiced order counts 0)');
    expect(commitments.notes).toEqual(['Open orders in another currency than USD, left out of the open commitments: CA-1 (CAD).']);
  });

  it('R-VAR-23, C-VAR-34 a project without an order says so, and states the actuals outside any order', () => {
    seed();
    f.ws.store.tx({ label: 'Delete' }, (w) => { w.remove('purchaseOrder', f.order.id); });
    expect(table(section(report(), 'orders'))).toEqual([
      'No purchase order on this project. |  |  |  |  | ',
      'TOTAL UNDER ORDER | 0.00 | 0.00 | 0.00 |  | ',
      'Actuals with no purchase order | 70.00 |  |  |  | ',
      'Actuals citing an unknown purchase order | 250.00 |  |  |  | ',
    ]);
  });

  it('F-VAR-07, R-VAR-35, R-VAR-37, C-VAR-36, C-VAR-37, C-VAR-52 the earned value at the status month, its indices and its notes', () => {
    seed();
    const earned = section(report(), 'earned');
    expect(earned.columns.map((column) => column.title)).toEqual([
      'Planned Value (PV)', 'Earned Value (EV)', 'AC to date', 'CV (EV - AC counted)', 'SV (EV - PV)', 'CPI (EV / AC counted)', 'SPI (EV / PV)',
      'TCPI ((BAC - EV) / (BAC - AC counted))', 'AC counted (progress known)',
    ]);
    expect(table(earned)).toEqual([
      'Project | 800.00 | 200.00 | 320.00 | -120.00 | -600.00 | 0.63 | 0.25 | 1.25 | 320.00',
      'MANAGED | 800.00 | 200.00 | 320.00 | -120.00 | -600.00 | 0.63 | 0.25 | 1.25 | 320.00',
    ]);
    const project = earned.rows[0]!;
    const bad = (id: string): boolean => cellIsBad(earned.columns.find((column) => column.id === id)!, project.cells[id]);
    // C-VAR-37: CV < 0, SV < 0, CPI < 1, SPI < 1 and TCPI > 1 are unfavourable.
    expect(['cv', 'sv', 'cpi', 'spi', 'tcpi', 'pv'].map(bad)).toEqual([true, true, true, true, true, false]);
    expect(earned.notes).toEqual([
      'Status month: Nov 2026 (default: the last full month). PV: baseline x the share of its planned window elapsed.',
      'AC to date: actuals up to the status month (AC above: every month). CV, CPI, TCPI use AC counted (progress known).',
      'Progress is ESTIMATED from time, not measured: 0% before the window (forecast date - lead time), 100% at its end.',
      'Completed: 100% (from its Completed On); cancelled: 0%. EV = baseline of each activity x its progress.',
      'Planned window: today\'s window moved by the months its baseline moved (Manual: the baseline months). On time: SV 0, SPI 1.',
      'Progress follows the dates alone: work running late goes unseen while the forecast dates hold.',
      'No forecast date (out of PV, EV, AC counted): 0 activities, baseline 0.00, actuals 0.00.',
      'Baseline tied to no activity (adjustments, amounts above an activity) is earned as planned: 200.00.',
    ]);
  });

  it('F-VAR-03, R-VAR-26, C-VAR-04, C-VAR-40 the status month chosen moves the earned value; without one it is the last full month', () => {
    seed();
    expect(f.ws.settings.set('Tracker_VarianceStatusMonth', '2026-10').ok).toBe(true);
    const result = report();
    expect(result.report.info).toContain('status month: Oct 2026');
    expect(table(section(result, 'earned'))[0]).toBe('Project | 200.00 | 200.00 | 70.00 | +130.00 | - | 2.86 | 1.00 | 0.82 | 70.00');
    expect(section(result, 'earned').notes[0]).toBe('Status month: Oct 2026 (chosen in Variance Filters...). PV: baseline x the share of its planned window elapsed.');
  });

  it('R-VAR-36 without a version of the baseline the earned value says why it is empty, and the indicators why every VAC is red', () => {
    f.entry('ACTUAL', 'MANAGED', 'OTHER', '2026-10', 7000);
    const result = report();
    expect(result.report.info[2]).toBe('reference: no baseline version on record');
    expect(section(result, 'indicators').notes[2]).toBe('No baseline version: Budget (BAC) is 0, so VAC shows the whole EAC as an overrun.');
    const earned = section(result, 'earned');
    expect(earned.rows.every((row) => row.cells.pv?.value == null && row.cells.ev?.value == null)).toBe(true);
    // Tst_VarianceCommit.TestSectionMissingData: no BAC, so no Available; no original budget.
    expect(table(section(result, 'commitments')).slice(1)).toEqual([
      'Available |  | BAC - AC - open commitments (no baseline version: no BAC)',
      'Left to commit | 730.00 | EAC - AC - open commitments: negative = already above the EAC',
      'Original budget |  | No baseline version applied yet',
      'Approved changes |  | BAC of the reference version - original budget',
    ]);
  });

  it('F-VAR-10, R-VAR-38..40, C-VAR-42..44, C-VAR-54 the months: budget, forecast, actual and gap; the month over a threshold is flagged, a month not judged yet is muted', () => {
    seed();
    const result = report();
    const monthly = section(result, 'monthly');
    expect([monthly.labelTitle, ...monthly.columns.map((column) => column.title)]).toEqual(['Month', 'Budget (BAC)', 'Forecast (MML)', 'Actual', 'Forecast - Actual', 'Events']);
    expect(table(monthly)).toEqual([
      'Oct 2026 | 200.00 | 400.00 | 70.00 | +330.00 | ',
      'Nov 2026 | 600.00 | 0.00 | 250.00 | -250.00 | ',
      'Jan 2027 | 0.00 | 61.22 | 0.00 | +61.22 | ',
      'Feb 2027 | 0.00 | 632.65 | 0.00 | +632.65 | ',
      'Mar 2027 | 0.00 | 306.13 | 0.00 | +306.13 | ',
    ]);
    // Oct: 330.00 is over 10 % of 400.00; Nov: no forecast, 250.00 is under 30,000.00; Jan is not judged yet.
    expect(monthly.rows.map((row) => row.cells.gap?.tone)).toEqual(['alert', undefined, 'muted', 'muted', 'muted']);
    expect(result.data.months.map((month) => month.flagged)).toEqual([true, false, false, false, false]);
  });

  it('C-VAR-43 (Dom_VarianceAlert.IsEligible) a month is judged once it is past, or when it is the current month AND carries an actual; a month to come never is', () => {
    seed();
    // Today is 2026-12-10. December carries a forecast only: not judged yet, however large its gap.
    f.activity({ transition: f.x1.id, type: f.partTypes[1]!.id, forecastedTotalCost: 900, forecastedCompletionDate: '2026-12-20', leadTime: 0 });
    const judged = (): [string, boolean, boolean][] => report().data.months.filter((month) => month.month >= '2026-11' && month.month <= '2027-01').map((month) => [month.month, month.eligible, month.flagged]);
    expect(judged()).toEqual([['2026-11', true, false], ['2026-12', false, false], ['2027-01', false, false]]);
    expect(rowOf(section(report(), 'monthly'), 'Dec 2026').cells.gap?.tone).toBe('muted');
    // An actual typed in the current month: December is judged, and its gap (900.00 against 10.00) is over 10 % of the forecast.
    f.entry('ACTUAL', 'MANAGED', 'OTHER', '2026-12', 1000);
    expect(judged()).toEqual([['2026-11', true, false], ['2026-12', true, true], ['2027-01', false, false]]);
    expect(rowOf(section(report(), 'monthly'), 'Dec 2026').cells.gap?.tone).toBe('alert');
    // The month after stays muted whatever it carries: an actual cannot be typed there, and a forecast alone is not judged.
    expect(rowOf(section(report(), 'monthly'), 'Jan 2027').muted).toBe(true);
    // The months are named as the Budget names them, whatever the language of the interface: words of the pack.
    expect(f.ws.config.pack().labels?.['variance.monthNames']).toBe(f.ws.config.pack().labels?.['budget.monthNames']);
  });

  it('F-VAR-18, R-VAR-41, C-VAR-05, C-VAR-06 the thresholds are settings of the workspace; 0 turns one off, both off is said', () => {
    seed();
    expect(f.ws.settings.set('Tracker_VarianceAlertPercent', 0).ok).toBe(true);
    expect(report().report.info.at(-1)).toBe('red gap: Forecast - Actual over 30,000.00: no month');
    expect(f.ws.settings.set('Tracker_VarianceAlertAmount', 10000).ok).toBe(true);
    expect(report().report.info.at(-1)).toBe('red gap: Forecast - Actual over 100.00: 2 months');
    expect(f.ws.settings.set('Tracker_VarianceAlertPercent', 12.5).ok).toBe(true);
    expect(f.ws.settings.set('Tracker_VarianceAlertAmount', 0).ok).toBe(true);
    expect(report().report.info.at(-1)).toBe('red gap: Forecast - Actual over 12.5% of the forecast: 1 month');
    expect(f.ws.settings.set('Tracker_VarianceAlertPercent', 0).ok).toBe(true);
    expect(report().report.info.at(-1)).toBe('monthly alerts: off (Settings...)');
  });

  it('R-VAR-05, R-VAR-38, C-VAR-25, C-VAR-26 the actuals of a cancelled activity stay in the estimate, in the total and in their month', () => {
    seed();
    f.entry('ACTUAL', 'MANAGED', 'TOOLING', '2026-09', 12000, { activity: f.b.id });
    f.ws.store.tx({ label: 'Cancel' }, (w) => { w.update('activity', f.b.id, { status: 'CANCELLED', cancellationJustification: 'dropped' }); });
    const result = report();
    // The forecast of the cancelled activity (400.00) is gone; its actuals (120.00) count instead.
    expect(result.data.totals).toEqual({ baseline: 80000, forecast: 112000, actual: 44000 });
    expect(section(result, 'indicators').notes[1]).toContain('actuals of cancelled activities (120.00).');
    expect(table(section(result, 'monthly'))[0]).toBe('Sep 2026 | 0.00 | 120.00 | 120.00 | - | ');
    expect(table(section(result, 'lines')).find((line) => line.includes('0332417131 - CR / CRAM Created'))).toBe('      0332417131 - CR / CRAM Created | 0.00 | 120.00 | 120.00 | -120.00 | -');
  });

  it('R-VAR-03 an entry of a deleted activity or PN Level is left out; a version that is not the reference is not read', () => {
    seed();
    f.version(2, 'DRAFT');
    f.entry('BASELINE', 'MANAGED', 'TOOLING', '2026-11', 999900, { baselineVersion: 2 });
    f.entry('ACTUAL', 'MANAGED', 'TOOLING', '2026-09', 12000, { activity: f.b.id });
    expect(report().data.totals).toMatchObject({ baseline: 80000, actual: 44000 });
    f.ws.store.softDelete('activity', [f.b.id], { label: 'Delete' });
    expect(report().data.totals).toEqual({ baseline: 80000, forecast: 100000, actual: 32000 });
  });

  it('R-VAR-02 a version the project does not have: the version in force is shown and the report says which was asked', () => {
    seed();
    expect(f.ws.settings.set('Tracker_BudgetBaselineVersion', 7).ok).toBe(true);
    const result = report();
    expect(result.reference).toEqual({ version: 1, unknown: 7 });
    expect(f.ws.i18n.t('variance.unknownVersion', { project: result.data.project.label, version: 7 })).toBe('Project P-100 has no baseline v7.\nShowing the active version instead.');
  });

  it('R-VAR-47, R-VAR-48, C-VAR-32 the report is in the currency of the project; an activity left out for want of a rate is named in the information line', () => {
    seed();
    f.activity({ transition: f.x2.id, type: f.partTypes[1]!.id, forecastedTotalCost: 50000, forecastedCompletionDate: '2027-02-15', currency: 'CAD' });
    const without = report();
    expect(without.data.currency).toBe('USD');
    expect(without.data.totals.forecast).toBe(140000);
    const note = without.report.info.find((part) => part.startsWith('NOT COUNTED (no rate): '))!;
    expect(note).toContain('(CAD)');
    expect(note.endsWith('. Set the rates in Setup > Settings > Currencies...')).toBe(true);
    // R-VAR-61: with a rate the forecast is converted to the cent into the currency of the project.
    expect(setRate(f.services, 'CAD', '0.74').ok).toBe(true);
    const converted = report();
    expect(converted.data.totals.forecast).toBe(140000 + 37000);
    expect(converted.report.info.some((part) => part.startsWith('NOT COUNTED'))).toBe(false);
  });

  it('R-VAR-44 the report is computed again each time it is read: it follows the data without a refresh', () => {
    seed();
    const before = report().data.totals.actual;
    f.entry('ACTUAL', 'MANAGED', 'OTHER', '2026-12', 5000);
    expect(report().data.totals.actual).toBe(before + 5000);
  });

  it('the S-curve stops the earned value and the actual at the status month; the bars compare the expense categories', () => {
    seed();
    const result = report();
    expect(result.curve).toEqual([
      { month: '2026-10', pv: 20000, ev: 20000, ac: 7000 },
      { month: '2026-11', pv: 80000, ev: 20000, ac: 32000 },
    ]);
    expect(result.bars.map((bar) => [bar.label, bar.baseline, bar.forecast, bar.actual, bar.variance])).toEqual([
      ['QUALITY', 20000, 0, 0, 20000], ['TOOLING', 60000, 0, 25000, 60000], ['OTHER', 0, 140000, 7000, -140000],
    ]);
  });

  it('C-VAR-47, C-VAR-55 the whole report goes to one sheet: titles, headers, amounts as numbers, notes', () => {
    seed();
    const sheet = reportTable(report().report, 'Budget Variance');
    expect(sheet.columns[0]!.title).toBe('Budget Variance');
    expect(sheet.rows[0]!.cells[0]).toContain('Project P-100  --  currency USD');
    const lines = sheet.rows.findIndex((row) => row.cells[0] === 'Item');
    expect(sheet.rows[lines]).toMatchObject({ heading: true });
    expect(sheet.rows[lines + 4]!.cells).toEqual(['P/N 0332417130', 800, 1000, 250, -200, 750, null, null, null, null]);
    expect(sheet.rows.some((row) => row.cells[0] === 'Project' && row.cells[1] === '40.0%')).toBe(true);
    expect(sheet.rows.some((row) => typeof row.cells[0] === 'string' && row.cells[0].startsWith('VAC = BAC - EAC'))).toBe(true);
  });
});

describe('what the report reads of the adjustments and of the activities', () => {
  it('R-VAR-04, R-VAR-09, C-VAR-18, C-VAR-21 every adjustment of the forecast is on the ADJUSTMENT line of its budget type, last; the adjustment of a total of the project has no PN Level: "Unknown PN Level", after the PN Levels', () => {
    seed();
    f.entry('FORECAST', 'MANAGED', 'ADJUSTMENT', '2027-01', 10000, { sourceType: 'ADJUSTMENT', sourceReference: 'MANAGED', targetAmount: 16122 });
    f.entry('ACTUAL', 'MANAGED', 'OTHER', '2026-11', 5000, { sourceType: 'ADJUSTMENT', sourceReference: 'TOTAL', targetAmount: 30000 });
    // An ACTUAL adjustment of a subtotal keeps its PN Level, on the line of the reserved category.
    f.entry('ACTUAL', 'MANAGED', 'ADJUSTMENT', '2026-11', 300, { sourceType: 'ADJUSTMENT', sourceReference: 'GROUP', transition: f.x1.id, targetAmount: 25300 });
    const result = report();
    expect(result.data.totals).toEqual({ baseline: 80000, forecast: 150000, actual: 37300 });
    const lines = table(section(result, 'lines'));
    expect(lines.slice(-4)).toEqual([
      'Unknown PN Level | 0.00 | 0.00 | 50.00 | - | -50.00',
      '  MANAGED | 0.00 | 0.00 | 50.00 | - | -50.00',
      '    OTHER | 0.00 | 0.00 | 50.00 | - | -50.00',
      // Dom_VarianceLines: what carries the reserved category is on this line, whatever its PN Level.
      'ADJUSTMENT / MANAGED | 0.00 | 100.00 | 3.00 | -100.00 | 97.00',
    ]);
    // R-VAR-38: the adjustment of the forecast is in its month.
    expect(table(section(result, 'monthly')).find((line) => line.startsWith('Jan 2027'))).toBe('Jan 2027 | 0.00 | 161.22 | 0.00 | +161.22 | ');
  });

  it('C-VAR-23 VAC = BAC - EAC and ETC = EAC - AC on every row: an overrun and actuals above the estimate are negative', () => {
    seed();
    const lines = section(report(), 'lines');
    for (const row of lines.rows) {
      const cents = (id: string): number => row.cells[id]!.value as number;
      expect([row.label, cents('vac'), cents('etc')]).toEqual([row.label, cents('bac') - cents('eac'), cents('eac') - cents('ac')]);
    }
  });

  it('R-VAR-29, C-VAR-27 a completed activity has earned its whole baseline, from its Completed On', () => {
    seed();
    const before = report().data.earned!.levels[0]!;
    expect(before.ev).toBe(20000);
    f.ws.store.tx({ label: 'Complete' }, (w) => { w.update('activity', f.a.id, { status: 'COMPLETED', completedOn: '2026-11-05' }); });
    const after = report().data.earned!.levels[0]!;
    expect(after.ev).toBe(80000);
    // At an earlier status month its progress is the share elapsed of the window that ends on its Completed On
    // (45 days of lead time: 2026-09-21 to 2026-11-05, 41 days of 46 at the end of October): 600.00 x 41 / 46 = 534.78.
    expect(f.ws.settings.set('Tracker_VarianceStatusMonth', '2026-10').ok).toBe(true);
    expect(report().data.earned!.levels[0]!.ev).toBe(20000 + 53478);
  });

  it('R-VAR-27, C-VAR-38, C-VAR-39 the window of an activity: its own lead time, else the default of its type, else 0; an empty spread mode is Even', () => {
    seed();
    const type = f.partTypes[1]!;
    f.ws.store.tx({ label: 'Type' }, (w) => { w.update('activityType', type.id, { defaultLeadTime: 30 }); });
    const byType = f.activity({ transition: f.x2.id, type: type.id, forecastedCompletionDate: '2027-03-31' });
    const own = f.activity({ transition: f.x1.id, type: type.id, forecastedCompletionDate: '2027-03-31', leadTime: 10, spreadMode: 'End' });
    const ctx = varianceContext(f.services)!;
    const index = progressIndex(ctx, itemsOfProject(ctx, f.project.id), '2026-11', false);
    expect(index.items.get(byType.id)).toMatchObject({ window: { start: '2027-03-01', end: '2027-03-31' }, mode: 'even' });
    expect(index.items.get(own.id)).toMatchObject({ window: { start: '2027-03-21', end: '2027-03-31' }, mode: 'end' });
    // The fixture: 45 days before 2027-03-15, and no lead time at all (the window is the day itself).
    expect(index.items.get(f.a.id)!.window).toEqual({ start: '2027-01-29', end: '2027-03-15' });
    expect(index.items.get(f.b.id)!.window).toEqual({ start: '2026-10-20', end: '2026-10-20' });
  });
});
