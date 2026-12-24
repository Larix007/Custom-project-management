import { describe, expect, it } from 'vitest';
import {
  arrangeColumns, EMPTY_VIEW, freezeUpTo, GRID_VIEW_VERSION, isDefaultView, moveColumn, readFilter, resolveColumns, sanitizeViewState, setColumnHidden,
  setColumnPin, setColumnWidth, setFrozenRows, toggleCollapsed, toggleGroupBy, type ColumnSeed, type GridViewState,
} from '../../../../src/ui/kit/grid/view-state';

const COLUMNS: ColumnSeed[] = [{ id: 'code', pin: 'left', width: 90 }, { id: 'name' }, { id: 'due' }, { id: 'hours' }, { id: 'note', hidden: true }];
const order = (state: GridViewState): string => arrangeColumns(COLUMNS, state).all.map((column) => column.id).join(',');

describe('the columns of a view', () => {
  it('shows the columns as they are declared when the view says nothing', () => {
    const arranged = arrangeColumns(COLUMNS, EMPTY_VIEW);
    expect(arranged.left.map((column) => column.id)).toEqual(['code']);
    expect(arranged.center.map((column) => column.id)).toEqual(['name', 'due', 'hours']);
    expect(arranged.right).toEqual([]);
    expect(arranged.hidden.map((column) => column.id)).toEqual(['note']);
    expect(arranged.widths.get('code')).toBe(90);
    expect(isDefaultView(EMPTY_VIEW)).toBe(true);
  });

  it('resizes within limits, hides, shows again a column declared hidden, and never hides the last one', () => {
    const wide = setColumnWidth(COLUMNS, EMPTY_VIEW, 'name', 5000);
    expect(arrangeColumns(COLUMNS, wide).widths.get('name')).toBe(1200);
    expect(arrangeColumns(COLUMNS, setColumnWidth(COLUMNS, EMPTY_VIEW, 'name', 3)).widths.get('name')).toBe(48);
    expect(isDefaultView(wide)).toBe(false);
    expect(order(setColumnHidden(COLUMNS, EMPTY_VIEW, 'due', true))).toBe('code,name,hours');
    expect(order(setColumnHidden(COLUMNS, EMPTY_VIEW, 'note', false))).toBe('code,name,due,hours,note');
    let state = EMPTY_VIEW;
    for (const id of ['code', 'name', 'due', 'hours']) state = setColumnHidden(COLUMNS, state, id, true);
    expect(order(state)).toBe('hours');
    expect(setColumnWidth(COLUMNS, EMPTY_VIEW, 'nope', 100)).toBe(EMPTY_VIEW);
  });

  it('freezes on either side, frees a column frozen by default, freezes up to a column', () => {
    const right = arrangeColumns(COLUMNS, setColumnPin(COLUMNS, EMPTY_VIEW, 'hours', 'right'));
    expect(right.right.map((column) => column.id)).toEqual(['hours']);
    expect(right.all.map((column) => column.id)).toEqual(['code', 'name', 'due', 'hours']);
    expect(arrangeColumns(COLUMNS, setColumnPin(COLUMNS, EMPTY_VIEW, 'code', null)).left).toEqual([]);
    const upTo = arrangeColumns(COLUMNS, freezeUpTo(COLUMNS, EMPTY_VIEW, 'due'));
    expect(upTo.left.map((column) => column.id)).toEqual(['code', 'name', 'due']);
    expect(arrangeColumns(COLUMNS, freezeUpTo(COLUMNS, freezeUpTo(COLUMNS, EMPTY_VIEW, 'due'), null)).left).toEqual([]);
  });

  it('moves a column before or after another, taking its frozen side', () => {
    expect(order(moveColumn(COLUMNS, EMPTY_VIEW, 'hours', 'name', 'before'))).toBe('code,hours,name,due');
    expect(order(moveColumn(COLUMNS, EMPTY_VIEW, 'name', 'hours', 'after'))).toBe('code,due,hours,name');
    const frozen = arrangeColumns(COLUMNS, moveColumn(COLUMNS, EMPTY_VIEW, 'due', 'code', 'before'));
    expect(frozen.left.map((column) => column.id)).toEqual(['due', 'code']);
    expect(moveColumn(COLUMNS, EMPTY_VIEW, 'due', 'due', 'before')).toBe(EMPTY_VIEW);
    expect(moveColumn(COLUMNS, EMPTY_VIEW, 'due', 'nope', 'before')).toBe(EMPTY_VIEW);
  });

  it('places a column the view does not know after its declared neighbour', () => {
    const state: GridViewState = { ...EMPTY_VIEW, columns: [{ id: 'hours' }, { id: 'code' }] };
    expect(resolveColumns(COLUMNS, state).map((column) => column.id)).toEqual(['hours', 'note', 'code', 'name', 'due']);
    const first: GridViewState = { ...EMPTY_VIEW, columns: [{ id: 'due' }] };
    expect(resolveColumns(COLUMNS, first).map((column) => column.id)).toEqual(['code', 'name', 'due', 'hours', 'note']);
  });

  it('groups, folds and freezes rows', () => {
    const grouped = toggleGroupBy(toggleGroupBy(EMPTY_VIEW, 'name'), 'due');
    expect(grouped.groupBy).toEqual(['name', 'due']);
    const folded = toggleCollapsed(grouped, 'A');
    expect(folded.collapsed).toEqual(['A']);
    expect(toggleCollapsed(folded, 'A').collapsed).toEqual([]);
    // Another grouping: the folded keys mean nothing any more.
    expect(toggleGroupBy(folded, 'name')).toMatchObject({ groupBy: ['due'], collapsed: [] });
    expect(setFrozenRows(EMPTY_VIEW, 3).frozenRows).toBe(3);
    expect(setFrozenRows(EMPTY_VIEW, -2).frozenRows).toBe(0);
    expect(setFrozenRows(EMPTY_VIEW, 999).frozenRows).toBe(20);
    expect(setFrozenRows(EMPTY_VIEW, Number.NaN).frozenRows).toBe(0);
  });
});

describe('a stored view made safe', () => {
  const ids = COLUMNS.map((column) => column.id);

  it('keeps a valid view as it is', () => {
    const state: GridViewState = {
      version: GRID_VIEW_VERSION,
      columns: [{ id: 'name', width: 300, hidden: false, pin: 'left' }, { id: 'code', pin: null }],
      sort: [{ columnId: 'due', dir: 'desc' }, { columnId: 'name', dir: 'asc' }],
      filters: {
        name: { kind: 'values', values: ['A', 'B'] },
        hours: { kind: 'condition', type: 'number', rules: [{ op: 'gt', value: '3' }, { op: 'between', value: '1', value2: '2' }], join: 'or' },
        due: { kind: 'state', states: ['late'] },
      },
      groupBy: ['name'], collapsed: ['A'], subtotals: { hours: 'average', code: 'none' }, frozenRows: 2, density: 'compact',
    };
    const cleaned = sanitizeViewState(JSON.parse(JSON.stringify(state)), ids);
    expect(cleaned.state).toEqual(state);
    expect(cleaned.dropped).toEqual([]);
  });

  it('drops the columns the grid no longer has, everywhere, and reports each once', () => {
    const cleaned = sanitizeViewState({
      columns: [{ id: 'gone', width: 100 }, { id: 'name' }, { id: 'name', width: 10 }],
      sort: [{ columnId: 'gone', dir: 'asc' }, { columnId: 'due', dir: 'sideways' }, { columnId: 'due', dir: 'desc' }],
      filters: { old: { kind: 'values', values: ['x'] }, name: { kind: 'values', values: ['x', 'x', 3] } },
      groupBy: ['gone', 'name'], collapsed: ['k'], subtotals: { old: 'sum', hours: 'median', due: 'count' },
    }, ids);
    expect(cleaned.dropped).toEqual(['gone', 'old']);
    expect(cleaned.state).toEqual({
      version: GRID_VIEW_VERSION, columns: [{ id: 'name' }], sort: [{ columnId: 'due', dir: 'asc' }],
      filters: { name: { kind: 'values', values: ['x'] } }, groupBy: ['name'],
      // The grouping changed: the folded groups of the old one are forgotten.
      collapsed: [], subtotals: { due: 'count' }, frozenRows: 0, density: 'normal',
    });
  });

  it('falls back to the default for anything it cannot read, without throwing', () => {
    for (const raw of [null, undefined, 'view', 42, [], { columns: 'x', sort: 3, filters: [], groupBy: {}, frozenRows: 'many', density: 'huge' }]) {
      expect(sanitizeViewState(raw, ids)).toEqual({ state: { ...EMPTY_VIEW }, dropped: [] });
    }
    const odd = sanitizeViewState({ columns: [null, 3, { id: '' }, { id: 'name', width: 'wide', hidden: 'yes', pin: 'top' }], frozenRows: 7.9, version: 99 }, ids);
    expect(odd.state.columns).toEqual([{ id: 'name' }]);
    expect(odd.state.frozenRows).toBe(7);
    expect(odd.state.version).toBe(GRID_VIEW_VERSION);
  });

  it('reads the filters of this version and leaves the others out', () => {
    expect(readFilter({ kind: 'text', contains: 'ab' })).toEqual({ kind: 'text', contains: 'ab' });
    expect(readFilter({ kind: 'date', from: '2026-01-01', to: '', blanks: true })).toEqual({ kind: 'date', from: '2026-01-01', blanks: true });
    expect(readFilter({ kind: 'condition', type: 'text', rules: [{ op: 'contains', value: 'a' }, { op: 'regex', value: '.' }] }))
      .toEqual({ kind: 'condition', type: 'text', rules: [{ op: 'contains', value: 'a' }] });
    expect(readFilter({ kind: 'condition', type: 'text', rules: [] })).toBeNull();
    expect(readFilter({ kind: 'condition', type: 'colour', rules: [{ op: 'eq', value: '1' }] })).toBeNull();
    expect(readFilter({ kind: 'formula', text: '=A1' })).toBeNull();
    expect(readFilter('x')).toBeNull();
  });
});
