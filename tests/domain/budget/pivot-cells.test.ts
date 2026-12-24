// What a cell of a pivot view takes, the analysis of a gesture and where a
// double click leads (Tracker Bmx_Edit.HandleChange / HandlePaste /
// HandleDoubleClick; Tst_BudgetActual: TestPasteCells, TestPasteRefusal,
// TestPasteReport; Tst_BudgetFilters.TestFilterLockedRows).
import { describe, expect, it } from 'vitest';
import { analyseTyped, cellRule, openAction, reportFamily, skipGroups, skipReport, type CellFacts, type TypedCell } from '../../../src/domain/budget/pivot-cells';
import { isAmountChange } from '../../../src/domain/budget/actuals';
import { parseMoney } from '../../../src/domain/util/money';
import type { MonthKey } from '../../../src/domain/util/dates';

const M = (year: number, month: number): MonthKey => `${year}-${String(month).padStart(2, '0')}` as MonthKey;
const facts = (more: Partial<CellFacts>): CellFacts => ({ role: 'direct', nature: 'actual', column: 'month', readOnly: false, converted: false, filtered: false, heldElsewhere: false, ...more });
const code = (more: Partial<CellFacts>): string => { const rule = cellRule(facts(more)); return rule.mode === 'locked' ? rule.code : rule.mode; };

describe('what a cell takes (Bmx_Edit.HandleChange)', () => {
  it('R-BUD-69 a month of a line of the typed scenario is written; a month of the computed scenario edits its work item (R-BUD-43)', () => {
    expect(code({})).toBe('write');
    expect(code({ nature: 'plain' })).toBe('write');
    expect(code({ nature: 'computed' })).toBe('computed');
  });

  it('R-BUD-69 R-BUD-76 every cell that takes nothing says why: label, consolidation, total, block of totals', () => {
    expect(code({ role: 'structure', nature: null })).toBe('structure');
    expect(code({ role: 'rollup' })).toBe('consolidation');
    expect(code({ role: 'total' })).toBe('consolidation');
    expect(code({ role: 'grouped' })).toBe('consolidation');
    expect(code({ role: 'rollup', nature: 'computed' })).toBe('computedRollup');
  });

  it('R-BUD-69 R-BUD-19 the columns that hold no single month: a year, a total of year, the past, outside, not dated', () => {
    expect(code({ column: 'annual' })).toBe('severalMonths');
    expect(code({ column: 'yearTotal' })).toBe('severalMonths');
    expect(code({ column: 'past' })).toBe('severalMonths');
    expect(code({ column: 'before' })).toBe('outside');
    expect(code({ column: 'after' })).toBe('outside');
    expect(code({ column: 'notDated' })).toBe('notDated');
    expect(code({ nature: 'computed', column: 'annual' })).toBe('computedColumn');
    expect(code({ nature: 'computed', column: 'notDated' })).toBe('computedNotDated');
    expect(code({ nature: 'computed', column: 'after' })).toBe('outside');
  });

  it('R-BUD-69 the snapshot scenario takes nothing here; a slot another level holds is refused (R-BUD-07)', () => {
    expect(code({ nature: 'snapshot' })).toBe('snapshot');
    expect(code({ heldElsewhere: true })).toBe('heldElsewhere');
  });

  it('R-BUD-74 a converted view and a read-only workspace lock every cell, whatever the row', () => {
    for (const nature of ['actual', 'computed', 'snapshot', 'plain'] as const) {
      expect(code({ nature, converted: true })).toBe('converted');
      expect(code({ nature, readOnly: true })).toBe('readOnly');
    }
    expect(code({ role: 'structure', nature: null, converted: true })).toBe('structure');
  });

  it('R-BUD-73 under a filter by work item, only a month of a line of the actuals stays open (TestFilterLockedRows)', () => {
    expect(code({ filtered: true })).toBe('write');
    expect(code({ filtered: true, nature: 'computed' })).toBe('filtered');
    expect(code({ filtered: true, nature: 'plain' })).toBe('filtered');
    expect(code({ filtered: true, role: 'total' })).toBe('filtered');
    expect(code({ filtered: true, role: 'rollup' })).toBe('filtered');
    expect(code({ filtered: true, column: 'annual' })).toBe('severalMonths');
  });
});

const typed = (text: string): number | null => { const parsed = parseMoney(text); return parsed.ok ? parsed.cents : null; };

describe('the cells a gesture really changes (Dom_BudgetActual.IsActualCellWrite, PasteRefusal)', () => {
  it('R-BUD-77 a number over nothing, another amount, a blank over an amount: changes; the same amount to the cent: none (TestPasteCells)', () => {
    const stored = 9000;
    expect(isAmountChange(null, typed('40'))).toBe(true);
    expect(isAmountChange(stored, typed('12.5'))).toBe(true);
    expect(isAmountChange(stored, null)).toBe(true);
    expect(isAmountChange(stored, typed('91'))).toBe(true);
    expect(isAmountChange(stored, typed('90'))).toBe(false);
    expect(isAmountChange(stored, typed('90.004'))).toBe(false);
    expect(isAmountChange(stored, typed('90.006'))).toBe(true);
    expect(isAmountChange(null, null)).toBe(false);
  });

  const cell = (rowKey: string, month: MonthKey, storedAmount: number | null, typedAmount: number | null, more: Partial<TypedCell> = {}): TypedCell =>
    ({ rowKey, month, oneMonth: true, stored: storedAmount, typed: typedAmount, state: 'open', entries: storedAmount === null ? 0 : 1, ...more });

  it('R-BUD-19 R-BUD-77 one month, on one line or several: accepted; two months: refused whole (TestPasteRefusal)', () => {
    expect(analyseTyped([])).toEqual({ kind: 'ready', changed: [], closed: [] });
    const one = analyseTyped([cell('a', M(2026, 11), null, 100), cell('b', M(2026, 11), 200, 300)]);
    expect(one.kind).toBe('ready');
    expect(one.kind === 'ready' && one.changed).toHaveLength(2);
    expect(analyseTyped([cell('a', M(2026, 11), null, 100), cell('a', M(2026, 12), null, 100)])).toEqual({ kind: 'refused', code: 'severalMonths' });
  });

  it('R-BUD-77 a cell left as it is does not count: a fill over its own source, two months of which one unchanged', () => {
    const analysis = analyseTyped([cell('a', M(2026, 11), 9000, 9000), cell('a', M(2026, 12), null, 9000)]);
    expect(analysis).toMatchObject({ kind: 'ready', closed: [] });
    expect(analysis.kind === 'ready' && analysis.changed.map((changed) => changed.month)).toEqual([M(2026, 12)]);
  });

  it('R-BUD-22 a month to come takes nothing new; the deletion of what it holds passes', () => {
    expect(analyseTyped([cell('a', M(2027, 3), null, 100, { state: 'future' })])).toMatchObject({ kind: 'refused', code: 'future' });
    expect(analyseTyped([cell('a', M(2027, 3), 100, null, { state: 'future' })]).kind).toBe('ready');
  });

  it('R-BUD-17 a cell that holds several entries is changed through the form, never in place', () => {
    expect(analyseTyped([cell('a', M(2026, 11), 300, 500, { entries: 2 })])).toMatchObject({ kind: 'refused', code: 'split' });
  });

  it('R-BUD-25 the closed months a gesture changes ask for ONE reason for them all', () => {
    const analysis = analyseTyped([cell('a', M(2026, 10), 100, 200, { state: 'closed' }), cell('b', M(2026, 10), null, 300, { state: 'closed' })]);
    expect(analysis).toMatchObject({ kind: 'ready', closed: [M(2026, 10)] });
  });

  it('R-BUD-77 the cells of a scenario typed over several months are changed as they come (no one-month rule)', () => {
    const analysis = analyseTyped([cell('a', M(2026, 11), null, 100, { oneMonth: false }), cell('a', M(2027, 5), null, 100, { oneMonth: false, state: 'future' })]);
    expect(analysis).toMatchObject({ kind: 'ready', closed: [] });
    expect(analysis.kind === 'ready' && analysis.changed).toHaveLength(2);
  });
});

describe('the report of a gesture (Bmx_Text.PasteReport)', () => {
  it('R-BUD-77 the cells left out are counted by family, in the order of the report of the Tracker; the first reason met is kept', () => {
    const groups = skipGroups([
      { code: 'rules', reason: 'a rule' }, { code: 'severalMonths', reason: 'a yearly column' }, { code: 'consolidation', reason: 'a subtotal' }, { code: 'heldElsewhere', reason: 'held' },
      { code: 'severalMonths', reason: 'a yearly column' }, { code: 'computedRollup', reason: 'computed' }, { code: 'converted', reason: 'converted' }, { code: 'notDated', reason: 'no date' },
    ]);
    expect(groups).toEqual([
      { code: 'computed', count: 1, reason: 'computed' }, { code: 'severalMonths', count: 2, reason: 'a yearly column' }, { code: 'locked', count: 2, reason: 'a subtotal' },
      { code: 'outside', count: 1, reason: 'no date' }, { code: 'rules', count: 1, reason: 'a rule' }, { code: 'converted', count: 1, reason: 'converted' },
    ]);
    expect(reportFamily('snapshot')).toBe('snapshot');
    expect(reportFamily('underOrder')).toBe('underOrder');
  });

  it('R-BUD-77 "N cell(s) updated." alone when nothing was left out; else one line per reason (TestPasteReport)', () => {
    expect(skipReport(3, [])).toBe('3 cell(s) updated.');
    const groups = skipGroups([{ code: 'severalMonths', reason: 'x' }, { code: 'severalMonths', reason: 'x' }]);
    const report = skipReport(0, groups, undefined, (group) => (group.code === 'severalMonths' ? `- ${group.count} in a yearly column: an ACTUAL is entered one month at a time` : undefined));
    expect(report).toBe('0 cell(s) updated.\nCells skipped:\n- 2 in a yearly column: an ACTUAL is entered one month at a time');
    expect(skipReport(1, [{ code: 'other', count: 4, reason: 'why' }])).toBe('1 cell(s) updated.\nCells skipped:\n- 4: why');
  });
});

describe('where a double click on a cell leads (Bmx_Edit.HandleDoubleClick)', () => {
  const open = (more: Partial<CellFacts>, items = 0): string => { const action = openAction({ ...facts(more), items }); return action.kind === 'message' ? action.code : action.kind; };

  it('R-BUD-78 a month of a line of the typed scenario opens the entry form (F-BUD-14)', () => {
    expect(open({})).toBe('entry');
    expect(open({ nature: 'plain' })).toBe('entry');
  });

  it('R-BUD-78 R-BUD-46 a cell of the computed scenario opens its work item; several, or a row that adds up: the list', () => {
    expect(open({ nature: 'computed' }, 1)).toBe('item');
    expect(open({ nature: 'computed' }, 3)).toBe('list');
    expect(open({ nature: 'computed', role: 'rollup' }, 1)).toBe('list');
    expect(open({ nature: 'computed', role: 'total' }, 0)).toBe('list');
  });

  it('R-BUD-78 everything else says its message: labels, the block of totals, the snapshot, the conversion, the columns outside', () => {
    expect(open({ role: 'structure', nature: null })).toBe('structure');
    expect(open({ role: 'grouped' })).toBe('consolidation');
    expect(open({ nature: 'snapshot' })).toBe('snapshot');
    expect(open({ converted: true })).toBe('converted');
    expect(open({ role: 'rollup' })).toBe('consolidation');
    expect(open({ column: 'before' })).toBe('outside');
    expect(open({ column: 'notDated' })).toBe('notDated');
    expect(open({ column: 'annual' })).toBe('severalMonths');
    expect(open({ readOnly: true })).toBe('readOnly');
  });
});
