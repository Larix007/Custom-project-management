// Oracles of Tst_GroupAdjust and Tst_TotalAdjust (Dom_GroupAdjust): a
// subtotal or a total of the project typed for a month, to the cent.
import { describe, expect, it } from 'vitest';
import {
  adjustedType, adjustmentAmount, countedType, decision, isComputedTypeTotal, isPastedTotal, isTotalGroupRow, isTypedRollup, isTypedTotal, judge, lineHolds, nodeCategory, nodeLine, nodeTotal, offTargets,
  settledType, showsTarget, takesTyping, writeProblem, type AdjNode, type GroupTarget,
} from '../../../src/domain/budget-adjust/group';
import {
  TOTAL_LINE, entryLine, groupKey, isGroupEntry, isGroupRow, isTotalAdjustment, journalKeyOf, journalLineOf, resolveType, rowLine, scopeOfLine, storedType, type AdjEntry,
} from '../../../src/domain/budget-adjust/model';
import { factsText, figureText, nodeText, offTargetNotice, placeText, unknownText } from '../../../src/domain/budget-adjust/texts';
import { scopeTotal } from '../../../src/domain/budget-adjust/total';
import { KIT, M, RULES, c, entry, usd } from './support';

const nov = M(2026, 11);
const dec = M(2026, 12);
const line = (nature: 'actual' | 'computed', type: string, category: string, month: typeof nov, units: number): AdjEntry => entry(nature, type, category, 'PN1', month, units, undefined, 'item');
const adj = (nature: 'actual' | 'computed', type: string, category: string, at: string, month: typeof nov, units: number, id = ''): AdjEntry => ({ ...entry(nature, type, category, at, month, units, 'group'), id });
const target = (nature: 'actual' | 'computed', at: string, type: string, category: string, month: typeof nov, units: number): GroupTarget => ({ nature, line: at, type, category, month, target: c(units) });

/** Tst_GroupAdjust.ActualSample: two lines of TOOLING under PN1 (8,500), TOOLING typed to 10,000 (+1,500), MANAGED of PN1 adjusted by +200. */
const actualSample = (): AdjEntry[] => [
  line('actual', 'MANAGED', 'TOOLING', nov, 5000), line('actual', 'MANAGED', 'TOOLING', nov, 3500),
  adj('actual', 'MANAGED', 'TOOLING', 'PN1', nov, 1500, 'ID-CAT'), adj('actual', 'MANAGED', 'ADJUSTMENT', 'PN1', nov, 200, 'ID-TYPE'), line('actual', 'MANAGED', 'TOOLING', dec, 40),
];
/** Tst_GroupAdjust.ForecastSample: an item of Project level (100), the adjustment of the computed total (5) and that of MANAGED of Project level (7). */
const forecastSample = (): AdjEntry[] => [
  entry('computed', 'MANAGED', 'TOOLING', '', nov, 100, undefined, 'loose'), entry('computed', 'MANAGED', 'ADJUSTMENT', '', nov, 5, 'total'), adj('computed', 'MANAGED', 'ADJUSTMENT', '', nov, 7, 'ID-F'),
];
const lateInvoice = (): AdjEntry[] => [...actualSample(), line('actual', 'MANAGED', 'TOOLING', nov, 1500)];
const sampleTargets = (): GroupTarget[] => [target('actual', 'PN1', 'MANAGED', 'TOOLING', nov, 10000), target('actual', 'PN1', 'MANAGED', 'ADJUSTMENT', nov, 10200)];

const node = (role: AdjNode['role'], at: string, type = '', category = '', nature: AdjNode['nature'] = 'actual', typeDepth?: boolean): AdjNode => ({ nature, role, line: at, type, category, typeDepth });
// The rows of the sample: total, PN1, MANAGED, TOOLING, two lines, the Adjustment of TOOLING, that of MANAGED.
const ROWS: AdjNode[] = [
  node('total', ''), node('rollup', 'PN1'), node('rollup', 'PN1', 'MANAGED'), node('rollup', 'PN1', 'MANAGED', 'TOOLING'), node('direct', 'PN1', 'MANAGED', 'TOOLING'), node('direct', 'PN1', 'MANAGED', 'TOOLING'),
  node('adjust', 'PN1', 'MANAGED', 'TOOLING'), node('adjust', 'PN1', 'MANAGED', 'ADJUSTMENT'),
];
const marked = (rows: AdjNode[], off: ReturnType<typeof offTargets>): number[] => rows.map((row, index) => (off.some((one) => showsTarget(RULES, row, one, 'ALL')) ? index + 1 : 0)).filter((index) => index > 0);

describe('the adjustment of a subtotal (R-BUD-53..61, Tst_GroupAdjust)', () => {
  it('R-BUD-53: what is one (TestWhatIsOne)', () => {
    expect(isGroupRow(RULES, 'actual', 'TOOLING', '', '')).toBe(true);
    expect(isGroupRow(RULES, 'actual', 'ADJUSTMENT', '', 'MANAGED')).toBe(true);
    expect(isGroupRow(RULES, 'computed', 'ADJUSTMENT', '', 'ALL')).toBe(false);
    expect(isGroupRow(RULES, 'computed', 'ADJUSTMENT', '', 'CAPITAL')).toBe(false);
    expect(isGroupRow(RULES, 'computed', 'ADJUSTMENT', '', 'GROUP')).toBe(true);
    expect(isGroupRow(RULES, 'computed', 'ADJUSTMENT', 'PN1', '')).toBe(true);
    expect(isGroupRow(RULES, 'computed', 'TOOLING', '', '')).toBe(true);
    expect(isGroupRow(RULES, 'snapshot', 'TOOLING', '', 'GROUP')).toBe(false);
    expect(isGroupEntry(adj('actual', 'MANAGED', 'TOOLING', '', nov, 1))).toBe(true);
    expect(isGroupEntry(line('actual', 'MANAGED', 'TOOLING', nov, 1))).toBe(false);
    expect(isTotalAdjustment(forecastSample()[1]!)).toBe(true);
    expect(isTotalAdjustment(adj('computed', 'MANAGED', 'ADJUSTMENT', '', nov, 1))).toBe(false);
  });

  it('R-BUD-57: the decision of a total typed (TestDecision)', () => {
    expect(decision(false, c(10000), c(8500), false)).toBe('write');
    expect(decision(false, c(9000), c(8500), true)).toBe('write');
    expect(decision(false, c(8500), c(8500), true)).toBe('remove');
    expect(decision(false, c(8500), c(8500), false)).toBe('notNeeded');
    expect(decision(true, 0, c(8500), true)).toBe('remove');
    expect(decision(true, 0, c(8500), false)).toBe('nothingToRemove');
    expect(decision(false, 0, c(8500), false)).toBe('write');
  });

  it('R-BUD-57: what a subtotal adds up to, and its adjustment (TestSums)', () => {
    let entries = actualSample();
    expect(nodeTotal(RULES, entries, 'actual', 'PN1', 'MANAGED', 'TOOLING', nov)).toBe(c(10000));
    expect(nodeTotal(RULES, entries, 'actual', 'PN1', 'MANAGED', '', nov)).toBe(c(10200));
    expect(nodeTotal(RULES, entries, 'actual', 'PN1', '', '', nov)).toBe(c(10200));
    expect(nodeTotal(RULES, entries, 'actual', 'PN1', '', '', dec)).toBe(c(40));
    expect(nodeTotal(RULES, entries, 'computed', 'PN1', '', '', nov)).toBe(0);
    expect(adjustmentAmount(RULES, entries, 'actual', 'PN1', 'MANAGED', 'TOOLING', nov)).toMatchObject({ found: true, amount: c(1500), ids: ['ID-CAT'] });
    expect(adjustmentAmount(RULES, entries, 'actual', 'PN1', 'MANAGED', 'ADJUSTMENT', nov).amount).toBe(c(200));
    expect(adjustmentAmount(RULES, entries, 'actual', 'PN1', 'MANAGED', 'TOOLING', dec).found).toBe(false);
    entries = forecastSample();
    expect(nodeTotal(RULES, entries, 'computed', '', 'MANAGED', '', nov)).toBe(c(107));
    expect(scopeTotal(RULES, entries, nov, 'ALL')).toBe(c(112));
    expect(scopeTotal(RULES, entries, nov, 'ALL', 'MANAGED')).toBe(c(107));
  });

  it('R-BUD-53: the Adjustment line holds its adjustment alone (TestCellsHold)', () => {
    const adjustment = actualSample()[2]!;
    expect(lineHolds(RULES, ROWS[6]!, adjustment, 'ALL')).toBe(true);
    expect(lineHolds(RULES, ROWS[7]!, adjustment, 'ALL')).toBe(false);
    expect(lineHolds(RULES, ROWS[5]!, adjustment, 'ALL')).toBe(false);
    expect(lineHolds(RULES, ROWS[6]!, adjustment, 'CAPITAL')).toBe(false);
    expect(lineHolds(RULES, node('adjust', '', 'MANAGED', 'ADJUSTMENT', 'computed'), forecastSample()[2]!, 'ALL')).toBe(true);
    expect(lineHolds(RULES, node('adjust', '', 'MANAGED', 'ADJUSTMENT', 'computed'), forecastSample()[1]!, 'ALL')).toBe(false);
  });

  it('R-BUD-56: the type a total typed into a line adjusts; nothing is deduced (TestBudgetTypeOfAPnLevel)', () => {
    const entries = actualSample();
    expect(adjustedType(RULES, ROWS[1]!, 'ALL', entries)).toEqual({ type: 'MANAGED' });
    expect(nodeCategory(RULES, ROWS[1]!)).toBe('ADJUSTMENT');
    expect(nodeCategory(RULES, ROWS[3]!)).toBe('TOOLING');
    expect(adjustedType(RULES, ROWS[3]!, 'ALL', entries).type).toBe('MANAGED');
    entries.push(line('actual', 'CAPITAL', 'TOOLING', M(2027, 1), 10));
    expect(adjustedType(RULES, ROWS[1]!, 'ALL', entries)).toEqual({ type: 'UNKNOWN' });
    expect(adjustedType(RULES, ROWS[1]!, 'ALL', [])).toEqual({ type: '', problem: 'GRP_NO_TYPE' });
    expect(KIT.say('GRP_NO_TYPE')).toBe('This PN Level holds no amount of this entry type yet: show one Budget Type alone in Budget Filters..., then type the total again (it is adjusted in that Budget Type).');
    expect(adjustedType(RULES, ROWS[1]!, 'MANAGED', [])).toEqual({ type: 'MANAGED' });
    expect(adjustedType(RULES, ROWS[1]!, 'CAPITAL', entries).type).toBe('CAPITAL');
    expect(countedType(RULES, ROWS[1]!, 'ALL')).toBe('');
    expect(countedType(RULES, ROWS[1]!, 'CAPITAL')).toBe('CAPITAL');
  });

  it('R-BUD-56 (Tst_TotalAdjust.TestTypeOfAPnLevel): one type on the line: its own; both: UNKNOWN, no refusal; an UNKNOWN adjustment there: still UNKNOWN; the filter tells the type', () => {
    const pn = node('rollup', 'PN1');
    const entries = [line('actual', 'MANAGED', 'TOOLING', nov, 5000)];
    expect(adjustedType(RULES, pn, 'ALL', entries)).toEqual({ type: 'MANAGED' });
    expect(adjustedType(RULES, pn, 'ALL', [...entries, line('actual', 'CAPITAL', 'QUALITY', nov, 1000)])).toEqual({ type: 'UNKNOWN' });
    const withUnknown = [...entries, adj('actual', 'UNKNOWN', 'ADJUSTMENT', 'PN1', dec, 10, 'ID-U')];
    expect(adjustedType(RULES, pn, 'ALL', withUnknown)).toEqual({ type: 'UNKNOWN' });
    expect(adjustedType(RULES, pn, 'CAPITAL', withUnknown)).toEqual({ type: 'CAPITAL' });
  });

  it('R-BUD-54 (Tst_TotalAdjust.TestForecastTotals): the FORECAST total keeps its own adjustment; a total by type of the block is that total; a category takes a total, its adjustment is one of a subtotal', () => {
    expect(isTypedTotal(RULES, node('total', '', '', '', 'computed'))).toBe(false);
    expect(isComputedTypeTotal(RULES, node('grouped', '', 'MANAGED', '', 'computed', true))).toBe(true);
    expect(isComputedTypeTotal(RULES, node('grouped', '', 'MANAGED', 'TOOLING', 'computed'))).toBe(false);
    expect(isTypedTotal(RULES, node('grouped', '', 'MANAGED', 'TOOLING', 'computed'))).toBe(true);
    const recorded = adj('computed', 'MANAGED', 'TOOLING', TOTAL_LINE, nov, 5);
    expect(isGroupEntry(recorded)).toBe(true);
    expect(isTotalAdjustment(recorded)).toBe(false);
  });

  it('R-BUD-60: a paste that reaches a subtotal or an Adjustment line is refused whole (TestPaste)', () => {
    expect(isPastedTotal(RULES, ROWS[3]!, c(10000), c(12000))).toBe(true);
    expect(isPastedTotal(RULES, ROWS[6]!, c(1500), c(10))).toBe(true);
    expect(isPastedTotal(RULES, ROWS[3]!, c(10000), c(10000))).toBe(false);
    expect(isPastedTotal(RULES, ROWS[3]!, c(10000), null)).toBe(false);
    expect(isPastedTotal(RULES, ROWS[4]!, c(5000), c(12000))).toBe(false);
    expect(isPastedTotal(RULES, ROWS[0]!, c(10200), c(12000))).toBe(true);
    expect(KIT.say('GRP_PASTE')).toBe('Nothing was written: this change reaches a subtotal (or an Adjustment line).\n\nA subtotal is typed one cell at a time: its Adjustment line takes the difference, with a reason.');
  });

  it('R-BUD-53: the checks of a write, in their order (TestWriteProblem)', () => {
    expect(writeProblem(RULES, 'actual', 'MANAGED', 'TOOLING', nov, 'Invoice', false)).toBeNull();
    expect(writeProblem(RULES, 'computed', 'CAPITAL', 'ADJUSTMENT', nov, 'Why', false)).toBeNull();
    expect(writeProblem(RULES, 'actual', 'MANAGED', 'TOOLING', nov, ' ', false)).toBe('ADJ_REASON_REQUIRED');
    expect(writeProblem(RULES, 'actual', 'MANAGED', 'TOOLING', nov, '', true)).toBeNull();
    expect(writeProblem(RULES, 'snapshot', 'MANAGED', 'TOOLING', nov, 'x', false)).toBe('GRP_NOT_ADJUSTABLE');
    expect(writeProblem(RULES, 'actual', 'OTHER', 'TOOLING', nov, 'x', false)).toBe('GRP_NEEDS_TYPE');
    expect(writeProblem(RULES, 'actual', 'MANAGED', 'NOPE', nov, 'x', false)).toBe('GRP_BAD_CATEGORY');
    expect(writeProblem(RULES, 'actual', 'MANAGED', 'TOOLING', null, 'x', false)).toBe('ADJ_NEEDS_MONTH');
    expect(KIT.say('GRP_NEEDS_TYPE')).toBe('An adjustment needs a Budget Type: MANAGED, CAPITAL or UNKNOWN.');
    expect(KIT.say('GRP_BAD_CATEGORY', { category: 'NOPE' })).toBe("The category 'NOPE' is not an Expense Category.");
  });

  it('R-BUD-59: where an adjustment is recorded, one key per place and month (TestTexts)', () => {
    expect(placeText(KIT, RULES, '', 'MANAGED', 'ADJUSTMENT')).toBe('Project level / MANAGED / Adjustment');
    expect(placeText(KIT, RULES, 'PN1', 'capital', 'tooling')).toBe('P/N PN1 / CAPITAL / TOOLING / Adjustment');
    expect(groupKey('p1', 'actual', 'managed', 'tooling', 'pn1', nov)).toBe(groupKey('P1', 'ACTUAL', 'MANAGED', 'TOOLING', 'PN1', nov));
    expect(groupKey('P1', 'ACTUAL', 'MANAGED', 'TOOLING', 'PN1', nov)).not.toBe(groupKey('P1', 'FORECAST', 'MANAGED', 'TOOLING', 'PN1', nov));
    expect(figureText(KIT, false, c(1500), false, 0)).toBe('Its Adjustment line holds the difference, 1,500.00 USD.');
    expect(figureText(KIT, false, c(1500), true, c(200))).toBe('Its Adjustment line holds the difference, 1,500.00 USD (now 200.00 USD).');
    expect(figureText(KIT, true, 0, true, c(200))).toBe('Its adjustment of 200.00 USD is removed.');
  });

  it('R-BUD-61: a total typed the subtotal no longer shows (TestOffTarget)', () => {
    expect(offTargets(RULES, sampleTargets(), actualSample())).toHaveLength(0);
    const off = offTargets(RULES, sampleTargets(), lateInvoice());
    expect(off).toHaveLength(2);
    expect(off[0]!.total).toBe(c(11500));
    expect(off[0]!.target).toBe(c(10000));
    expect(offTargets(RULES, [], lateInvoice())).toHaveLength(0);
    // To the cent, and by month.
    const entries = [line('actual', 'MANAGED', 'TOOLING', nov, 0.1), line('actual', 'MANAGED', 'TOOLING', nov, 0.2)];
    const targets = [target('actual', 'PN1', 'MANAGED', 'TOOLING', dec, 5), target('actual', 'PN1', 'MANAGED', 'TOOLING', nov, 0.3), target('actual', 'PN1', 'MANAGED', 'TOOLING', M(2026, 10), 7)];
    expect(offTargets(RULES, targets, entries).map((one) => one.month)).toEqual([M(2026, 10), dec]);
  });

  it('R-BUD-61: where a total was typed: a line or its type, a total of the project (TestOffTargetPlaces)', () => {
    const entries = [line('actual', 'MANAGED', 'TOOLING', nov, 100), line('actual', 'CAPITAL', 'TOOLING', nov, 50)];
    expect(judge(RULES, target('actual', 'PN1', 'MANAGED', 'ADJUSTMENT', nov, 100), entries)).toBeNull();
    expect(judge(RULES, target('actual', 'PN1', 'MANAGED', 'ADJUSTMENT', nov, 150), entries)).toBeNull();
    expect(judge(RULES, target('actual', 'PN1', 'MANAGED', 'ADJUSTMENT', nov, 120), entries)).toMatchObject({ total: c(100), lineTotal: c(150) });
    expect(judge(RULES, target('actual', 'PN1', 'UNKNOWN', 'ADJUSTMENT', nov, 120), entries)).toMatchObject({ total: c(150) });
    expect(judge(RULES, target('actual', TOTAL_LINE, 'UNKNOWN', 'ADJUSTMENT', nov, 150), entries)).toBeNull();
    expect(judge(RULES, target('actual', TOTAL_LINE, 'CAPITAL', 'TOOLING', nov, 150), entries)).toMatchObject({ total: c(50) });
    expect(judge(RULES, target('computed', '', 'MANAGED', 'ADJUSTMENT', nov, 107), forecastSample())).toBeNull();
  });

  it('F-BUD-31: the rows an adjustment off target marks (TestOffTargetMarks)', () => {
    const targets = sampleTargets();
    expect(marked(ROWS, [])).toEqual([]);
    expect(marked(ROWS, offTargets(RULES, [targets[0]!], lateInvoice()))).toEqual([4, 7]);
    expect(marked(ROWS, offTargets(RULES, [targets[1]!], lateInvoice()))).toEqual([2, 3, 8]);
    expect(marked(ROWS, offTargets(RULES, [target('actual', TOTAL_LINE, 'UNKNOWN', 'ADJUSTMENT', nov, 10200)], lateInvoice()))).toEqual([1]);
  });

  it('R-BUD-61, C-BUD-33: the notice names where, the total shown and the total typed, four at most (TestOffTargetNotice)', () => {
    const all = (): boolean => true;
    let off = offTargets(RULES, [sampleTargets()[0]!], lateInvoice());
    const expected = `Nov 2026 ACTUAL P/N PN1 / MANAGED / TOOLING (${usd(c(11500))}, typed ${usd(c(10000))})`;
    expect(offTargetNotice(KIT, RULES, '', off, all, 'All PN Levels')).toBe(`ADJUSTMENT OFF TARGET: ${expected}`);
    expect(offTargetNotice(KIT, RULES, 'ADJUSTMENT OFF TARGET: Mar', off, all, 'All PN Levels')).toBe(`ADJUSTMENT OFF TARGET: Mar; ${expected}`);
    expect(offTargetNotice(KIT, RULES, '', off, (nature) => nature === 'computed', 'All PN Levels')).toBe('');
    expect(offTargetNotice(KIT, RULES, '', [], all, 'All PN Levels')).toBe('');
    off = offTargets(RULES, [target('actual', TOTAL_LINE, 'UNKNOWN', 'ADJUSTMENT', nov, 1)], lateInvoice());
    expect(offTargetNotice(KIT, RULES, '', off, all, 'All PN Levels')).toContain(': Nov 2026 TOTAL ACTUAL (');
    off = offTargets(RULES, [target('actual', TOTAL_LINE, 'MANAGED', 'TOOLING', nov, 1)], lateInvoice());
    expect(offTargetNotice(KIT, RULES, '', off, all, 'All PN Levels')).toContain('ACTUAL All PN Levels / MANAGED / TOOLING (');
    const six = [1, 2, 3, 4, 5, 6].map((month) => target('actual', 'PN1', 'MANAGED', 'TOOLING', M(2027, month), 1));
    expect(offTargetNotice(KIT, RULES, '', offTargets(RULES, six, lateInvoice()), all, 'All PN Levels').endsWith('; ... and 2 other(s)')).toBe(true);
  });

  it('R-BUD-61: 150 typed into the line, then its type and the line both move (TestOffTargetOfALevel)', () => {
    const entries = [line('actual', 'MANAGED', 'TOOLING', nov, 100), adj('actual', 'MANAGED', 'ADJUSTMENT', 'PN1', nov, 20, 'ID-L'), line('actual', 'CAPITAL', 'TOOLING', nov, 30)];
    const targets = [target('actual', 'PN1', 'MANAGED', 'ADJUSTMENT', nov, 150)];
    expect(offTargets(RULES, targets, entries)).toHaveLength(0);
    entries.push(line('actual', 'MANAGED', 'QUALITY', nov, 10));
    const off = offTargets(RULES, targets, entries);
    expect(off).toHaveLength(1);
    expect(offTargetNotice(KIT, RULES, '', off, () => true, 'All PN Levels')).toBe(`ADJUSTMENT OFF TARGET: Nov 2026 ACTUAL P/N PN1 / MANAGED (${usd(c(130))}) or P/N PN1 (${usd(c(160))}), typed ${usd(c(150))}`);
    const rows = [node('total', ''), node('rollup', 'PN1'), node('rollup', 'PN1', 'MANAGED'), node('rollup', 'PN1', 'MANAGED', 'TOOLING'), node('rollup', 'PN1', 'MANAGED', 'QUALITY'),
      node('adjust', 'PN1', 'MANAGED', 'ADJUSTMENT'), node('rollup', 'PN1', 'CAPITAL'), node('rollup', 'PN1', 'CAPITAL', 'TOOLING')];
    expect(marked(rows, off)).toEqual([2, 3, 6]);
  });

  it('C-BUD-32: an amount beyond what cents count exactly is never judged (TestOffTargetOutOfRange)', () => {
    const entries = [...actualSample(), line('actual', 'MANAGED', 'TOOLING', nov, 1e15)];
    expect(offTargets(RULES, [...sampleTargets(), target('actual', TOTAL_LINE, 'UNKNOWN', 'ADJUSTMENT', nov, 1)], entries)).toHaveLength(0);
    expect(offTargets(RULES, [target('actual', 'PN1', 'MANAGED', 'TOOLING', nov, 1e30)], actualSample())).toHaveLength(0);
  });
});

describe('a total of the project typed, the unknown type (R-BUD-62, V-276, Tst_TotalAdjust)', () => {
  /** PN1: MANAGED TOOLING 5,000 and CAPITAL QUALITY 1,000; 300 typed into the ACTUAL total, 50 into the total of MANAGED / TOOLING. */
  const sample = (): AdjEntry[] => [
    line('actual', 'MANAGED', 'TOOLING', nov, 5000), line('actual', 'CAPITAL', 'QUALITY', nov, 1000),
    adj('actual', 'UNKNOWN', 'ADJUSTMENT', TOTAL_LINE, nov, 300, 'ID-T'), adj('actual', 'MANAGED', 'TOOLING', TOTAL_LINE, nov, 50, 'ID-G'),
  ];

  it('C-BUD-39, C-BUD-40: the stored form: the scope tells a total of the project, its line is never stored (TestStoredForm)', () => {
    expect(isGroupRow(RULES, 'actual', 'ADJUSTMENT', '', 'TOTAL')).toBe(true);
    expect(isGroupRow(RULES, 'computed', 'ADJUSTMENT', '', 'total ')).toBe(true);
    expect(isGroupRow(RULES, 'snapshot', 'ADJUSTMENT', '', 'TOTAL')).toBe(false);
    expect(entryLine(RULES, '', true, 'TOTAL')).toBe(TOTAL_LINE);
    expect(entryLine(RULES, '', false, 'TOTAL')).toBe('');
    expect(entryLine(RULES, 'PN1', true, 'GROUP')).toBe('PN1');
    expect(rowLine(RULES, '', 'TOTAL')).toBe(TOTAL_LINE);
    expect(scopeOfLine(RULES, TOTAL_LINE)).toBe('TOTAL');
    expect(scopeOfLine(RULES, 'PN1')).toBe('GROUP');
    expect(scopeOfLine(RULES, '')).toBe('GROUP');
    expect(groupKey('P1', 'ACTUAL', 'UNKNOWN', 'ADJUSTMENT', TOTAL_LINE, nov)).not.toBe(groupKey('P1', 'ACTUAL', 'UNKNOWN', 'ADJUSTMENT', '', nov));
  });

  it('R-BUD-56: the unknown type is stored, never chosen (TestUnknownType)', () => {
    expect(storedType(RULES, ' unknown ')).toBe('UNKNOWN');
    expect(storedType(RULES, 'managed')).toBe('MANAGED');
    expect(storedType(RULES, 'OTHER')).toBe('');
    expect(resolveType(RULES, 'UNKNOWN')).toBe('');
    expect(writeProblem(RULES, 'actual', 'UNKNOWN', 'ADJUSTMENT', nov, 'why', false)).toBeNull();
  });

  it('R-BUD-56: a line of two types adjusts the unknown; the adjustment already there keeps its type (TestKeptType)', () => {
    const pn = node('rollup', 'PN1');
    const entries = [line('actual', 'MANAGED', 'TOOLING', nov, 5000), adj('actual', 'MANAGED', 'ADJUSTMENT', 'PN1', nov, 200, 'ID-M'), line('actual', 'CAPITAL', 'QUALITY', nov, 1000)];
    const resolved = adjustedType(RULES, pn, 'ALL', entries).type;
    expect(resolved).toBe('UNKNOWN');
    const settled = settledType(RULES, pn, 'ALL', resolved, entries, 'ADJUSTMENT', nov);
    expect(settled).toEqual({ type: 'MANAGED', kept: true });
    const existing = adjustmentAmount(RULES, entries, 'actual', 'PN1', settled.type, 'ADJUSTMENT', nov);
    const base = nodeTotal(RULES, entries, 'actual', 'PN1', '', '', nov) - existing.amount;
    expect(base).toBe(c(6000));
    expect(decision(true, 0, base, existing.found)).toBe('remove');
    expect(decision(false, c(6000), base, existing.found)).toBe('remove');
    expect(decision(false, c(6500), base, existing.found)).toBe('write');
    expect(settledType(RULES, pn, 'ALL', resolved, entries, 'ADJUSTMENT', dec)).toEqual({ type: 'UNKNOWN', kept: false });
    expect(adjustedType(RULES, pn, 'CAPITAL', entries).type).toBe('CAPITAL');
    expect(settledType(RULES, pn, 'CAPITAL', 'CAPITAL', entries, 'ADJUSTMENT', nov)).toEqual({ type: 'CAPITAL', kept: false });
    // Two known types already adjusted: the cell does not tell which one.
    const both = [...entries, adj('actual', 'CAPITAL', 'ADJUSTMENT', 'PN1', nov, 30, 'ID-C')];
    const refused = settledType(RULES, pn, 'ALL', resolved, both, 'ADJUSTMENT', nov);
    expect(refused).toMatchObject({ type: '', several: ['MANAGED', 'CAPITAL'] });
    expect(KIT.say('GRP_SEVERAL_TYPES', { month: 'Nov 2026', types: refused.several!.join(', ') })).toBe(
      'This PN Level already holds adjustments of several Budget Types in Nov 2026 (MANAGED, CAPITAL): the cell does not tell which one to change.\n\nShow one Budget Type alone in Budget Filters..., or type into the row of that Budget Type.');
    // An unknown one among them is its own.
    expect(settledType(RULES, pn, 'ALL', resolved, [...both, adj('actual', 'UNKNOWN', 'ADJUSTMENT', 'PN1', nov, 5, 'ID-U')], 'ADJUSTMENT', nov)).toEqual({ type: 'UNKNOWN', kept: false });
    // The branch of the unknown type of the line.
    expect(adjustedType(RULES, node('rollup', 'PN1', 'UNKNOWN'), 'ALL', entries).type).toBe('UNKNOWN');
  });

  it('R-BUD-62: a total of the project adjusts the unknown type, never kept; the filter decides (TestKeptTypeOfTheTotal)', () => {
    const total = node('total', '');
    const entries = [...sample(), adj('actual', 'MANAGED', 'ADJUSTMENT', TOTAL_LINE, nov, 9, 'ID-X')];
    expect(nodeLine(total)).toBe(TOTAL_LINE);
    expect(adjustedType(RULES, total, 'ALL', entries).type).toBe('UNKNOWN');
    expect(settledType(RULES, total, 'ALL', 'UNKNOWN', entries, 'ADJUSTMENT', nov)).toEqual({ type: 'UNKNOWN', kept: false });
    expect(adjustedType(RULES, total, 'MANAGED', entries).type).toBe('MANAGED');
  });

  it('R-BUD-62: the total of the actual counts its adjustments, which belong to no line (TestActualTotal, TestGroupedTotals)', () => {
    const entries = sample();
    expect(nodeTotal(RULES, entries, 'actual', TOTAL_LINE, '', '', nov)).toBe(c(6350));
    expect(adjustmentAmount(RULES, entries, 'actual', TOTAL_LINE, 'UNKNOWN', 'ADJUSTMENT', nov)).toMatchObject({ found: true, amount: c(300) });
    expect(nodeTotal(RULES, entries, 'actual', 'PN1', '', '', nov)).toBe(c(6000));
    expect(nodeTotal(RULES, entries, 'actual', TOTAL_LINE, 'MANAGED', 'TOOLING', nov)).toBe(c(5050));
    expect(nodeTotal(RULES, entries, 'actual', TOTAL_LINE, 'MANAGED', '', nov)).toBe(c(5050));
    // Which rows take a total typed.
    expect(isTypedTotal(RULES, node('total', ''))).toBe(true);
    expect(isTypedTotal(RULES, node('total', '', '', '', 'computed'))).toBe(false);
    expect(isTypedTotal(RULES, node('grouped', '', 'MANAGED', '', 'actual', true))).toBe(true);
    expect(isTypedTotal(RULES, node('grouped', '', 'MANAGED', 'TOOLING'))).toBe(true);
    expect(isTypedTotal(RULES, node('grouped', '', 'UNKNOWN', 'ADJUSTMENT'))).toBe(false);
    expect(isTypedTotal(RULES, node('grouped', '', 'MANAGED', 'ADJUSTMENT'))).toBe(false);
    expect(takesTyping(RULES, node('grouped', '', 'UNKNOWN', 'ADJUSTMENT'))).toBe(true);
    expect(isTotalGroupRow(node('rollup', TOTAL_LINE))).toBe(true);
    expect(isTypedRollup(node('rollup', TOTAL_LINE))).toBe(false);
    expect(isTypedRollup(node('rollup', 'PN1', '', '', 'snapshot'))).toBe(false);
  });

  it('R-BUD-58, C-BUD-40: the journal names the adjustment of a total by its own key, on no line (TestJournal)', () => {
    expect(journalKeyOf(RULES, TOTAL_LINE)).toBe('#TOTAL-ADJUSTMENT');
    expect(journalKeyOf(RULES, 'PN1')).toBe('#ADJUSTMENT');
    expect(journalLineOf(TOTAL_LINE)).toBe('');
    expect(journalLineOf('PN1')).toBe('PN1');
  });

  it('R-BUD-59: the texts of a total: where it is recorded, what is not told (TestTexts)', () => {
    expect(placeText(KIT, RULES, TOTAL_LINE, 'UNKNOWN', 'ADJUSTMENT')).toBe('Unknown PN Level / UNKNOWN / Adjustment');
    expect(placeText(KIT, RULES, TOTAL_LINE, 'MANAGED', 'TOOLING')).toBe('Unknown PN Level / MANAGED / TOOLING / Adjustment');
    expect(nodeText(KIT, node('total', ''), '', 'All PN Levels')).toBe('TOTAL ACTUAL');
    expect(nodeText(KIT, node('grouped', '', 'MANAGED', 'TOOLING'), '', 'All PN Levels')).toBe('All PN Levels / MANAGED / TOOLING');
    expect(unknownText(KIT, RULES, TOTAL_LINE, 'UNKNOWN')).toBe(
      'This total adds up every PN Level: the difference is recorded under Unknown PN Level (nothing is deduced).\nThe cell does not tell MANAGED from CAPITAL: the difference is recorded as UNKNOWN (nothing is deduced).');
    expect(unknownText(KIT, RULES, 'PN1', 'MANAGED')).toBe('');
    expect(factsText(KIT, RULES, { nature: 'actual', line: TOTAL_LINE, type: 'UNKNOWN', category: 'ADJUSTMENT', month: nov, amount: c(300), target: c(6300), reason: 'Late invoice', author: '', stamp: '2026-11-20 14:05' })).toBe(
      'Unknown PN Level / UNKNOWN / Adjustment (ACTUAL), Nov 2026: 300.00 USD.\nTotal typed: 6,300.00 USD.\nBy (unknown) on 2026-11-20 14:05.\nReason: Late invoice\n\n'
      + 'To change it, type the new total of the month in the total it was typed into (TOTAL ACTUAL, or a total by Budget Type and Expense Category); a blank, or the total without it, removes it.');
  });
});
