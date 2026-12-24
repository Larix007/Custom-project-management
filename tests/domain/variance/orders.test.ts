// Committed against invoiced, the open commitments and the budget changes:
// oracles ported from tests/Tst_Variance.bas (TestCommitments, TestStatusLabels,
// TestForeignCurrency, TestUnknownOrder, TestCostMeasures, TestNegativeBase,
// TestIndicators) and tests/Tst_VarianceCommit.bas. Inventory: R-VAR-06, R-VAR-14, R-VAR-16..25.
import { describe, expect, it } from 'vitest';
import { baselineTotal, totalsOf, type VersionInfo } from '../../../src/domain/variance/entries';
import {
  approvedChanges, availableBudget, budgetChanges, changesWording, eacSpentShare, indicators, isAppliedVersion, leftToCommit, noBudgetChanges,
  originalVersion, revisionCount, shareOf, spentShare, vacShare,
} from '../../../src/domain/variance/cost';
import { fracNumber } from '../../../src/domain/variance/frac';
import { estimateToComplete, varianceAtCompletion } from '../../../src/domain/variance/lines';
import { buildCommitments, isOverInvoiced, openCommitments, orderStatus, orderTotals, remaining } from '../../../src/domain/variance/orders';
import { act, entry, LEVELS, order } from './support';

const orderFixture = () => [
  order('PO-1', 'S01', '', true, 1000, [['A100', 600], ['B200', 400]]),
  order('PO-2', 'S02', 'USD', false, 500),
];
const actualsFixture = () => [
  entry('actual', 'MANAGED', 'TOOLING', '', 'A100', 250, 'po-1'),
  entry('actual', 'MANAGED', 'QUALITY', act('A100', 'FAI'), '', 50, 'PO-1'),
  entry('actual', 'MANAGED', 'TOOLING', '', 'B200', 450, 'PO-1'),
  entry('actual', 'MANAGED', 'TOOLING', '', 'C300', 100, 'PO-1'),
  entry('actual', 'MANAGED', 'OTHER', '', '', 70, ''),
  entry('actual', 'MANAGED', 'OTHER', '', '', 200, 'PO-2'),
  entry('forecast', 'MANAGED', 'TOOLING', '', 'A100', 999, 'PO-1'),
];

describe('committed against invoiced (Tst_Variance.TestCommitments)', () => {
  it('R-VAR-21, R-VAR-22 one row per order: committed 1000, invoiced 850 by the actuals citing it in any case, 150 left; its lines and the remainder outside them', () => {
    const result = buildCommitments(actualsFixture(), orderFixture(), 'USD', true);
    expect(result.withoutOrder).toBe(7000);
    expect(result.rows).toHaveLength(2);
    const first = result.rows[0]!;
    expect(first).toMatchObject({ number: 'PO-1', committed: 100000, invoiced: 85000 });
    expect(remaining(first)).toBe(15000);
    expect(orderStatus(first)).toBe('inProgress');
    const children = first.children!;
    expect(children).toHaveLength(3);
    // The line and its activity: 250 + 50.
    expect(children[0]).toMatchObject({ line: 'A100', committed: 60000, invoiced: 30000 });
    expect(orderStatus(children[0]!)).toBe('inProgress');
    expect(children[1]).toMatchObject({ invoiced: 45000 });
    expect(orderStatus(children[1]!)).toBe('overInvoiced');
    expect(children[2]).toMatchObject({ outside: true, committed: null, invoiced: 10000 });
    expect(orderStatus(children[2]!)).toBe('notOnLine');
    // An order without lines keeps one row.
    expect(result.rows[1]!.children).toEqual([]);
    expect(orderStatus(result.rows[1]!)).toBe('closedLeft');
    expect(orderTotals(result.rows)).toEqual({ committed: 150000, invoiced: 105000 });
  });

  it('R-VAR-22 without the lines of the hierarchy: one honest row per order, invoiced unchanged', () => {
    const result = buildCommitments(actualsFixture(), orderFixture(), 'USD', false);
    expect(result.rows[0]!.children).toBeNull();
    expect(result.rows[0]!.invoiced).toBe(85000);
  });

  it('R-VAR-24 nothing invoiced, settled (a settled closed order too), never over-invoiced when settled', () => {
    const result = buildCommitments(
      [entry('actual', 'MANAGED', '', '', '', 100, 'B'), entry('actual', 'MANAGED', '', '', '', 100, 'C')],
      [order('A', '', '', true, 100), order('B', '', '', true, 100), order('C', '', '', false, 100)], 'USD', false,
    );
    expect(result.rows.map(orderStatus)).toEqual(['nothingInvoiced', 'settled', 'settled']);
    expect(isOverInvoiced(result.rows[1]!)).toBe(false);
  });

  it('R-VAR-16, R-VAR-25 an order in another currency is shown and stays out of the totals, its invoiced too', () => {
    const result = buildCommitments([entry('actual', 'MANAGED', '', '', '', 950, 'CA-1')], [order('US-1', '', 'usd', true, 1000), order('CA-1', '', 'CAD', true, 900)], 'USD', false);
    expect(result.rows.map((row) => row.comparable)).toEqual([true, false]);
    expect(orderStatus(result.rows[1]!)).toBe('otherCurrency');
    expect(result.rows[1]!.currency).toBe('CAD');
    expect(orderTotals(result.rows)).toEqual({ committed: 100000, invoiced: 0 });
  });

  it('R-VAR-23 an actual citing an order the project does not have is counted apart: 300, no row for it', () => {
    const result = buildCommitments([...actualsFixture(), entry('actual', 'MANAGED', 'TOOLING', '', 'A100', 300, 'PO-99')], orderFixture(), 'USD', true);
    expect(result.withoutOrder).toBe(7000);
    expect(result.unknownOrder).toBe(30000);
    expect(result.rows).toHaveLength(2);
  });

  it('R-VAR-23 no order table: only the actuals without order are known', () => {
    expect(buildCommitments(actualsFixture(), null, 'USD', true)).toEqual({ rows: [], withoutOrder: 7000, unknownOrder: 0 });
  });
});

describe('the cost measures and the indicators (TestCostMeasures, TestNegativeBase, TestIndicators)', () => {
  it('R-VAR-06 VAC = BAC - EAC, ETC = EAC - AC', () => {
    expect(varianceAtCompletion(10000, 12000)).toBe(-2000);
    expect(estimateToComplete(12000, 15000)).toBe(-3000);
  });

  it('R-VAR-14 a ratio keeps its sign; a denominator of 0 or less leaves it empty', () => {
    expect(shareOf(1, 0)).toBeNull();
    expect(fracNumber(shareOf(1, 4)!)).toBe(0.25);
    expect(fracNumber(shareOf(-2, 4)!)).toBe(-0.5);
    const negative = { baseline: -100000, forecast: -50000, actual: 10000 };
    expect([vacShare(negative), spentShare(negative), eacSpentShare(negative)]).toEqual([null, null, null]);
    const mixed = { baseline: 20000, forecast: -5000, actual: 2000 };
    expect(fracNumber(spentShare(mixed)!)).toBe(0.1);
    expect(fracNumber(vacShare(mixed)!)).toBe(1.25);
    expect(eacSpentShare(mixed)).toBeNull();
  });

  it('R-VAR-14, C-VAR-17 the project first — every entry, a type outside the vocabulary too — then each level of the list', () => {
    const levels = indicators([
      entry('baseline', 'MANAGED', 'QUALITY', '', '', 200), entry('forecast', 'MANAGED', 'QUALITY', act('A100', 'FAI'), '', 250),
      entry('actual', 'MANAGED', 'QUALITY', '', '', 50), entry('actual', 'CAPITAL', 'TOOLING', '', '', 10), entry('baseline', 'LEGACY', '', '', '', 40),
    ], 'type', LEVELS);
    expect(levels.map((level) => level.key)).toEqual(['', 'MANAGED', 'CAPITAL']);
    expect(levels[0]!.baseline).toBe(24000);
    expect(fracNumber(spentShare(levels[0]!)!)).toBe(0.25);
    expect(fracNumber(eacSpentShare(levels[0]!)!)).toBe(0.24);
    // -10 / 240, exactly.
    expect(vacShare(levels[0]!)).toEqual(shareOf(-1000, 24000));
    expect(fracNumber(eacSpentShare(levels[1]!)!)).toBe(0.2);
    expect(fracNumber(vacShare(levels[1]!)!)).toBe(-0.25);
    expect([spentShare(levels[2]!), eacSpentShare(levels[2]!), vacShare(levels[2]!)]).toEqual([null, null, null]);
    const none = indicators([], 'type', LEVELS);
    expect(none[0]).toMatchObject({ key: '', baseline: 0 });
    expect(spentShare(none[0]!)).toBeNull();
  });
});

describe('the open commitments and the budget changes (Tst_VarianceCommit)', () => {
  const versions = (...pairs: [number, VersionInfo['state']][]): VersionInfo[] => pairs.map(([number, state]) => ({ number, state }));
  const list = versions([1, 'superseded'], [2, 'superseded'], [3, 'current'], [4, 'draft']);
  const one = (slot: 'baseline' | 'forecast' | 'actual', amount: number, po = '') => entry(slot, 'MANAGED', 'TOOLING', '', '', amount, po);
  // BAC 5000, EAC 4000, AC 1450 (400 on PO-A, 700 on PO-B, 100 on PO-C, 250 on no order).
  const entries = [one('baseline', 5000), one('forecast', 4000), one('actual', 400, 'PO-A'), one('actual', 700, 'po-b'), one('actual', 100, 'PO-C'), one('actual', 250)];
  // Open and partly invoiced, open and over-invoiced, closed, cancelled, open in EUR, closed in CAD.
  const orders = [
    order('PO-A', 'S01', 'USD', true, 1000), order('PO-B', 'S02', '', true, 500), order('PO-C', 'S03', 'usd', false, 800),
    order('PO-D', 'S04', 'USD', false, 300), order('PO-E', 'S05', 'EUR', true, 900), order('PO-F', 'S06', 'CAD', false, 200),
  ];

  it('R-VAR-17 only what is left on the open orders in the currency of the budget: 1000 - 400 = 600; the open order in another currency is named, not the closed one', () => {
    const open = openCommitments(buildCommitments(entries, orders, 'USD', false).rows, '(no number)');
    expect(open).toEqual({ total: 60000, excluded: ['PO-E (EUR)'] });
    expect(openCommitments([], '(no number)')).toEqual({ total: 0, excluded: [] });
  });

  it('R-VAR-17 the orders left out are named in table order, the one without number by its stand-in', () => {
    const many = [...Array.from({ length: 12 }, (_, index) => order(`X${index + 1}`, '', 'EUR', true, 10)), order('', '', 'CAD', true, 10)];
    const open = openCommitments(buildCommitments([], many, 'USD', false).rows, '(no PO number)');
    expect(open.total).toBe(0);
    expect(open.excluded).toHaveLength(13);
    expect(open.excluded.slice(0, 2)).toEqual(['X1 (EUR)', 'X2 (EUR)']);
    expect(open.excluded[12]).toBe('(no PO number) (CAD)');
  });

  it('R-VAR-18 Available = BAC - AC - open; Left to commit = EAC - AC - open, negative when already above the EAC', () => {
    expect(availableBudget(500000, 145000, 60000)).toBe(295000);
    expect(leftToCommit(400000, 145000, 60000)).toBe(195000);
    expect(leftToCommit(150000, 145000, 60000)).toBe(-55000);
    expect(totalsOf(entries).actual).toBe(145000);
  });

  it('R-VAR-19 the original version is the lowest one applied, by number; a draft never was, version 0 is no version', () => {
    expect(originalVersion(list)).toBe(1);
    expect(originalVersion(versions([3, 'current'], [2, 'superseded']))).toBe(2);
    expect(originalVersion(versions([1, 'draft']))).toBe(0);
    expect(originalVersion(versions([0, 'current']))).toBe(0);
    expect(originalVersion([])).toBe(0);
    expect(isAppliedVersion(versions([2, 'current']), 2)).toBe(true);
    expect(isAppliedVersion(versions([2, 'draft']), 2)).toBe(false);
    expect(isAppliedVersion(versions([2, 'current']), 3)).toBe(false);
  });

  it('R-VAR-20 the revisions: the versions applied after the original, up to the reference; the draft is not counted', () => {
    expect(revisionCount(list, 1, 3)).toBe(2);
    expect(revisionCount(list, 1, 4)).toBe(2);
    expect(revisionCount(list, 1, 2)).toBe(1);
    expect(revisionCount(list, 1, 1)).toBe(0);
    expect(revisionCount(list, 0, 3)).toBe(0);
  });

  it('R-VAR-19, R-VAR-20 approved changes = BAC of the reference - original budget: 5000 - 4200 = 800; the draft against the original; empty without an original', () => {
    let changes = budgetChanges(list, 3, 420000);
    expect(changes).toMatchObject({ originalVersion: 1, originalBudget: 420000, revisions: 2, referenceApplied: true });
    expect(approvedChanges(changes, 500000)).toBe(80000);
    expect(changesWording(changes)).toBe('applied');
    expect(budgetChanges(list, 2, 420000).revisions).toBe(1);
    expect(approvedChanges(budgetChanges(list, 1, 420000), 420000)).toBe(0);
    changes = budgetChanges(list, 4, 420000);
    expect(changes.referenceApplied).toBe(false);
    expect(approvedChanges(changes, 450000)).toBe(30000);
    expect(changesWording(changes)).toBe('draft');
    changes = budgetChanges(versions([1, 'draft']), 1, 420000);
    expect(changes.originalBudget).toBeNull();
    expect(approvedChanges(changes, 420000)).toBeNull();
    expect(changesWording(changes)).toBe('none');
    expect(approvedChanges(budgetChanges(versions([1, 'superseded']), 0, 420000), 0)).toBeNull();
    expect(noBudgetChanges().originalBudget).toBeNull();
  });

  it('R-VAR-19 the total of the budget of reference: the baseline entries only', () => {
    expect(baselineTotal(entries)).toBe(500000);
    expect(baselineTotal([])).toBe(0);
  });
});
