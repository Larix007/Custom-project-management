// The notice, the line of filters, the list of a cell and the menu of a pivot
// view (Tracker Bmx_Text.NoticeText / FilterLines, Dom_BudgetFilters.FilterPart,
// Dom_ForecastEdit.ListEntries, Bmx_Menu).
import { describe, expect, it } from 'vitest';
import { buildColumns } from '../../../src/domain/budget/columns';
import { cellContributions, inColumn, withIdleItems, type Contribution } from '../../../src/domain/budget/pivot-list';
import { BAR_ACTIONS, barRows, menuRows, type MenuFacts } from '../../../src/domain/budget/pivot-menu';
import { cutSummary, filterPart, filterText, joinNotice, noticeGroups, type NoticeFacts } from '../../../src/domain/budget/pivot-text';
import type { MonthKey } from '../../../src/domain/util/dates';

const M = (year: number, month: number): MonthKey => `${year}-${String(month).padStart(2, '0')}` as MonthKey;

describe('the line of filters (Dom_BudgetFilters.FilterPart, FilterText)', () => {
  it('R-BUD-75 "Label: value", "(none)" for a blank; the parts joined by a bar between two spaces', () => {
    expect(filterPart('Project', '')).toBe('Project: (none)');
    expect(filterText([filterPart('Project', 'P-1 - Pump'), filterPart('View', 'FORECAST + ACTUAL'), '', undefined, filterPart('Currency', 'USD')]))
      .toBe('Project: P-1 - Pump  |  View: FORECAST + ACTUAL  |  Currency: USD');
  });

  it('C-BUD-33 a summary too long for its line is cut with an ellipsis; a short one is left alone', () => {
    expect(cutSummary('short', 20)).toEqual({ text: 'short', cut: false });
    const cut = cutSummary('Project: P-1  |  View: FORECAST  |  Currency: USD', 20);
    expect(cut).toEqual({ text: 'Project: P-1  |...', cut: true });
    expect(cut.text.length).toBeLessThanOrEqual(20);
  });
});

const facts = (more: Partial<NoticeFacts>): NoticeFacts => ({
  hasProject: true, currency: 'USD', shows: { computed: false, snapshot: false, typed: true }, multi: false, version: '', itemFiltered: false, status: 'all', noRate: '', totalHidden: false, ...more,
});
const keys = (more: Partial<NoticeFacts>): string => joinNotice(noticeGroups(facts(more)), (part) => part.key.replace('budget.pivot.notice.', ''));

describe('the notice of the view (Bmx_Text.NoticeText)', () => {
  it('R-BUD-75 a typed scenario: the currency, how to type, the outside columns', () => {
    expect(keys({})).toBe('amountsIn typed outside');
    // A pack whose projects name no currency: the notice does not say "Amounts in ."
    expect(keys({ currency: '' })).toBe('typed outside');
  });

  it('R-BUD-75 the computed scenario, the snapshot, every scenario, two scenarios: each its own sentences', () => {
    expect(keys({ shows: { computed: true, snapshot: false, typed: false } })).toBe('amountsIn locked computed outside');
    expect(keys({ shows: { computed: false, snapshot: true, typed: false } })).toBe('amountsIn locked snapshot outside');
    expect(keys({ multi: true, shows: { computed: true, snapshot: true, typed: true } })).toBe('amountsIn all computed snapshot outside');
    expect(keys({ multi: true, shows: { computed: true, snapshot: false, typed: true } })).toBe('amountsIn multi computed outside');
  });

  it('R-BUD-75 a version of the snapshot on display is said; the typed rows stay editable beside it', () => {
    expect(keys({ version: '3', shows: { computed: false, snapshot: true, typed: false } })).toBe('amountsIn version snapshot outside');
    expect(keys({ version: '3', multi: true, shows: { computed: true, snapshot: true, typed: true } })).toBe('amountsIn version versionTyped computed snapshot outside');
  });

  it('R-BUD-74 a converted view says READ-ONLY and nothing else of the basic notice', () => {
    expect(keys({ converted: { from: 'USD', to: 'EUR', factor: '0.9' } })).toBe('converted');
  });

  it('R-BUD-75 R-BUD-73 the notices come in order: no rate, the filter by work item, the basic notice, the total hidden (TestTotalHiddenHint)', () => {
    expect(keys({ noRate: '2 activities left out', itemFiltered: true, status: 'cancelled', totalHidden: true }))
      .toBe('text -- filtered cancelled -- amountsIn typed outside totalHidden');
    expect(keys({ itemFiltered: true, status: 'active' })).toBe('filtered -- amountsIn typed outside');
    expect(keys({ converted: { from: 'USD', to: 'EUR', factor: '0.9' }, totalHidden: true })).toBe('converted totalHidden');
  });

  it('R-BUD-75 without a project, the notice says neither the currency nor the outside columns', () => {
    expect(keys({ hasProject: false })).toBe('typed');
  });
});

describe('what a cell adds up (Dom_ForecastEdit.ListEntries, Bmx_CellList)', () => {
  const columns = buildColumns({ from: M(2026, 11), to: M(2027, 12), detailed: 3, pastByYear: false, current: M(2026, 11) });
  const entries: Contribution[] = [
    { item: 'a', month: M(2026, 11), amount: 5000 }, { item: 'b', month: M(2026, 11), amount: 12000 }, { item: 'c', month: M(2026, 12), amount: 700 },
    { item: 'd', month: M(2026, 11), amount: 0 }, { item: 'e', month: M(2027, 6), amount: 900 }, { item: 'f', month: M(2029, 1), amount: 400 }, { item: 'g', month: null, amount: 100 },
  ];

  it('R-BUD-46 the entries of the month that are not 0, the largest amount first', () => {
    expect(cellContributions(entries, columns[0]!, columns).map((entry) => entry.item)).toEqual(['b', 'a']);
    expect(cellContributions(entries, columns[1]!, columns).map((entry) => entry.item)).toEqual(['c']);
  });

  it('R-BUD-46 a column of several months, the outside columns and the total list what they count', () => {
    const remaining = columns.find((column) => column.kind === 'annual')!;
    expect(cellContributions(entries, remaining, columns).map((entry) => entry.item)).toEqual(['e']);
    expect(cellContributions(entries, { kind: 'after', year: 0, start: null, end: null }, columns).map((entry) => entry.item)).toEqual(['f']);
    expect(cellContributions(entries, { kind: 'notDated', year: 0, start: null, end: null }, columns).map((entry) => entry.item)).toEqual(['g']);
    expect(cellContributions(entries, null, columns).map((entry) => entry.item)).toEqual(['b', 'a', 'e', 'c', 'f', 'g']);
    expect(inColumn(M(2025, 1), { kind: 'before', year: 0, start: null, end: null }, columns)).toBe(true);
    expect(inColumn(M(2026, 11), { kind: 'before', year: 0, start: null, end: null }, columns)).toBe(false);
  });

  it('R-BUD-46 equal amounts keep the order of the entries (a stable sort)', () => {
    const same: Contribution[] = [{ item: 'x', month: M(2026, 11), amount: 100 }, { item: 'y', month: M(2026, 11), amount: 100 }, { item: 'z', month: M(2026, 11), amount: 100 }];
    expect(cellContributions(same, columns[0]!, columns).map((entry) => entry.item)).toEqual(['x', 'y', 'z']);
  });

  it('R-BUD-46 for a month, the items of the row with nothing that month follow at 0, each once, so that each can be opened', () => {
    const listed = cellContributions(entries, columns[0]!, columns);
    const all = withIdleItems(listed, entries, columns[0]!);
    expect(all.map((entry) => `${entry.item}:${entry.amount}`)).toEqual(['b:12000', 'a:5000', 'c:0', 'd:0', 'e:0', 'f:0', 'g:0']);
    const remaining = columns.find((column) => column.kind === 'annual')!;
    expect(withIdleItems(cellContributions(entries, remaining, columns), entries, remaining)).toHaveLength(1);
  });
});

const cellFacts = (more: Partial<MenuFacts>): MenuFacts => ({
  cell: true, role: 'direct', nature: 'actual', column: 'month', readOnly: false, converted: false, filtered: false, items: 1, hasLine: true, directEntries: 1, journal: true, folded: 0, foldable: 4, ...more,
});
const state = (more: Partial<MenuFacts>): Record<string, string> => Object.fromEntries(menuRows(cellFacts(more)).map((row) => [row.action, row.enabled ? 'on' : row.reason ?? '']));

describe('the context menu and the action bar, declared (Bmx_Menu)', () => {
  it('F-BUD-46 R-BUD-94 the same rows whatever the cell, in order; a row that cannot run stays, greyed, with its reason', () => {
    const actions = menuRows(cellFacts({})).map((row) => row.action);
    expect(actions).toEqual(['editEntry', 'addEntry', 'deleteLine', 'openItem', 'listCell', 'corrections', 'openLine', 'openProject', 'entries', 'filters', 'expandAll', 'collapseAll']);
    expect(menuRows(cellFacts({ role: 'total', nature: 'computed', column: 'annual', items: 0, hasLine: false })).map((row) => row.action)).toEqual(actions);
    expect(menuRows(cellFacts({ journal: false })).map((row) => row.action)).not.toContain('corrections');
  });

  it('R-BUD-94 on a month of a line of the actuals everything of the cell runs', () => {
    expect(state({})).toMatchObject({ editEntry: 'on', addEntry: 'on', deleteLine: 'on', openItem: 'on', listCell: 'on', corrections: 'on', openLine: 'on', openProject: 'on', filters: 'on' });
  });

  it('R-BUD-94 R-BUD-95 the reasons: a consolidation, a scenario that is not typed, a column that is no month, no work item, no line', () => {
    expect(state({ role: 'rollup' })).toMatchObject({ editEntry: 'consolidation', deleteLine: 'noEntryLine', corrections: 'notTyped' });
    expect(state({ role: 'structure', nature: null })).toMatchObject({ editEntry: 'structure', listCell: 'noCell' });
    expect(state({ nature: 'computed' })).toMatchObject({ editEntry: 'notTyped', deleteLine: 'noEntryLine', corrections: 'notTyped', listCell: 'on' });
    expect(state({ column: 'annual' })).toMatchObject({ editEntry: 'noMonth', corrections: 'noMonth' });
    expect(state({ items: 0, hasLine: false, directEntries: 0 })).toMatchObject({ openItem: 'noItem', openLine: 'noLine', deleteLine: 'noEntryLine' });
    expect(state({ column: 'label' })).toMatchObject({ listCell: 'noCell' });
  });

  it('R-BUD-74 R-BUD-94 a converted view and a read-only workspace grey what writes, with that reason; what reads still runs', () => {
    expect(state({ converted: true })).toMatchObject({ editEntry: 'converted', addEntry: 'converted', deleteLine: 'converted', listCell: 'on', openItem: 'on', filters: 'on' });
    expect(state({ readOnly: true, converted: true })).toMatchObject({ editEntry: 'readOnly', addEntry: 'readOnly', deleteLine: 'readOnly' });
  });

  it('F-BUD-44 the read-only list of the entries of the project is offered whatever the cell, even in a converted or read-only view', () => {
    for (const facts of [cellFacts({}), cellFacts({ converted: true }), cellFacts({ readOnly: true }), cellFacts({ cell: false, role: null })]) expect(menuRows(facts).find((row) => row.action === 'entries')).toMatchObject({ enabled: true });
  });

  it('R-BUD-94 with no cell selected, the gestures of a cell are greyed; the view ones run', () => {
    expect(state({ cell: false, role: null, nature: null, column: null })).toMatchObject({ editEntry: 'noCell', deleteLine: 'noCell', openItem: 'noCell', listCell: 'noCell', addEntry: 'on', filters: 'on', openProject: 'on' });
  });

  it('F-BUD-10 expand all runs when something is folded; collapse all until everything is', () => {
    expect(state({ folded: 0 })).toMatchObject({ expandAll: 'nothingFolded', collapseAll: 'on' });
    expect(state({ folded: 4 })).toMatchObject({ expandAll: 'on', collapseAll: 'allFolded' });
    expect(state({ foldable: 0 })).toMatchObject({ collapseAll: 'allFolded' });
  });

  it('C-BUD-52 C-BUD-53 the action bar holds what is done often, in its order, with the same reasons as the menu', () => {
    expect(barRows(cellFacts({})).map((row) => row.action)).toEqual([...BAR_ACTIONS]);
    expect(barRows(cellFacts({ converted: true })).filter((row) => !row.enabled).map((row) => row.reason)).toEqual(['converted', 'converted', 'converted']);
  });
});
