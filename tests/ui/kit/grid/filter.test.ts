import { describe, expect, it } from 'vitest';
import {
  applyFilters, distinctValues, isFilterActive, sortRows, toggleSort, withFilter, type CellAccess, type Filters, type GridSort,
} from '../../../../src/ui/kit/grid/filter';
import { headerBands, frozenOffsets, rowWindow, scrollToRow, totalsOf } from '../../../../src/ui/kit/grid/layout';

interface Row { name: string; due: string | null; cost: number | null; done: boolean }
const rows: Row[] = [
  { name: 'Étude', due: '2026-03-10', cost: 1200, done: false },
  { name: 'atelier 10', due: null, cost: null, done: true },
  { name: 'Atelier 2', due: '2026-01-05', cost: 300, done: false },
  { name: 'Livraison', due: '2026-06-30', cost: 300, done: true },
];
const access: CellAccess<Row> = {
  text: (row, id) => (id === 'done' ? (row.done ? 'Yes' : 'No') : String(row[id as keyof Row] ?? '')),
  value: (row, id) => row[id as keyof Row],
};
const names = (list: Row[]) => list.map((row) => row.name);

describe('column filters', () => {
  it('keeps the rows whose shown text is checked; "" stands for the empty cells', () => {
    expect(names(applyFilters(rows, { done: { kind: 'values', values: ['Yes'] } }, access))).toEqual(['atelier 10', 'Livraison']);
    expect(names(applyFilters(rows, { due: { kind: 'values', values: [''] } }, access))).toEqual(['atelier 10']);
    expect(applyFilters(rows, { done: { kind: 'values', values: [] } }, access)).toEqual([]);
  });

  it('filters dates by a range, bounds included, the empty dates left out of a range', () => {
    expect(names(applyFilters(rows, { due: { kind: 'date', from: '2026-01-05', to: '2026-03-10' } }, access)))
      .toEqual(['Étude', 'Atelier 2']);
    expect(names(applyFilters(rows, { due: { kind: 'date', from: '2026-04-01' } }, access))).toEqual(['Livraison']);
    expect(names(applyFilters(rows, { due: { kind: 'date', blanks: false } }, access))).toEqual(['Étude', 'Atelier 2', 'Livraison']);
  });

  it('combines the filters of several columns and ignores the inactive ones', () => {
    const filters: Filters = { name: { kind: 'text', contains: 'ATEL' }, done: { kind: 'values', values: ['No'] }, due: { kind: 'date' } };
    expect(names(applyFilters(rows, filters, access))).toEqual(['Atelier 2']);
    expect(isFilterActive({ kind: 'date' })).toBe(false);
    expect(isFilterActive({ kind: 'text', contains: '  ' })).toBe(false);
    expect(isFilterActive({ kind: 'values', values: [] })).toBe(true);
    expect(names(applyFilters(rows, { name: { kind: 'text', contains: 'etude' } }, access))).toEqual(['Étude']);
  });

  it('lists the distinct values with their counts, the empty one first, in natural order', () => {
    expect(distinctValues(rows, 'cost', access)).toEqual([
      { text: '', count: 1 }, { text: '300', count: 2 }, { text: '1200', count: 1 },
    ]);
  });
});

describe('changing a filter', () => {
  it('sets or removes the filter of one column without touching the filters given', () => {
    const before: Filters = { status: { kind: 'values', values: ['Open'] } };
    const added = withFilter(before, 'due', { kind: 'date', from: '2026-01-01' });
    expect(added).toEqual({ status: { kind: 'values', values: ['Open'] }, due: { kind: 'date', from: '2026-01-01' } });
    expect(withFilter(added, 'status', undefined)).toEqual({ due: { kind: 'date', from: '2026-01-01' } });
    expect(withFilter(before, 'missing', undefined)).toEqual(before);
    expect(before).toEqual({ status: { kind: 'values', values: ['Open'] } });
  });
});

describe('sort', () => {
  it('sorts numbers by value and texts in natural order, the empty cells last in both directions', () => {
    expect(names(sortRows(rows, [{ columnId: 'cost', dir: 'asc' }], access))).toEqual(['Atelier 2', 'Livraison', 'Étude', 'atelier 10']);
    expect(names(sortRows(rows, [{ columnId: 'cost', dir: 'desc' }], access))).toEqual(['Étude', 'Atelier 2', 'Livraison', 'atelier 10']);
    expect(names(sortRows(rows, [{ columnId: 'name', dir: 'asc' }], access))).toEqual(['Atelier 2', 'atelier 10', 'Étude', 'Livraison']);
  });

  it('sorts on several columns and keeps the given order for equal rows', () => {
    const sort: GridSort[] = [{ columnId: 'done', dir: 'asc' }, { columnId: 'cost', dir: 'asc' }];
    expect(names(sortRows(rows, sort, access))).toEqual(['Atelier 2', 'Étude', 'Livraison', 'atelier 10']);
    expect(sortRows(rows, [], access)).toEqual(rows);
  });

  it('a header click goes ascending, descending, then no sort; Shift adds the column', () => {
    let sort = toggleSort([], 'name', false);
    expect(sort).toEqual([{ columnId: 'name', dir: 'asc' }]);
    sort = toggleSort(sort, 'name', false);
    expect(sort).toEqual([{ columnId: 'name', dir: 'desc' }]);
    expect(toggleSort(sort, 'name', false)).toEqual([]);
    sort = toggleSort(sort, 'cost', true);
    expect(sort).toEqual([{ columnId: 'name', dir: 'desc' }, { columnId: 'cost', dir: 'asc' }]);
    expect(toggleSort(sort, 'due', false)).toEqual([{ columnId: 'due', dir: 'asc' }]);
  });
});

describe('grid layout', () => {
  it('draws only the rows in view, plus a margin, and stands for the others by their height', () => {
    expect(rowWindow(0, 340, 34, 10000, 5)).toEqual({ start: 0, end: 16, before: 0, after: (10000 - 16) * 34 });
    const middle = rowWindow(34000, 340, 34, 10000, 5);
    expect(middle).toEqual({ start: 995, end: 1016, before: 995 * 34, after: (10000 - 1016) * 34 });
    expect(rowWindow(999999, 340, 34, 20, 5)).toMatchObject({ end: 20, after: 0 });
    expect(rowWindow(0, 340, 34, 0)).toEqual({ start: 0, end: 0, before: 0, after: 0 });
  });

  it('scrolls just enough to show a row under the sticky header', () => {
    expect(scrollToRow(2, 0, 400, 34, 68)).toBeNull();
    expect(scrollToRow(0, 200, 400, 34, 68)).toBe(0);
    expect(scrollToRow(20, 0, 400, 34, 68)).toBe(21 * 34 - (400 - 68));
  });

  it('groups consecutive columns under one band', () => {
    const columns = [{ band: 'Plan' }, { band: 'Plan' }, {}, { band: 'Cost', bandColor: '#123456' }, { band: 'Plan' }];
    expect(headerBands(columns)).toEqual([
      { label: 'Plan', span: 2, color: undefined, start: 0 }, { label: '', span: 1, color: undefined, start: 2 },
      { label: 'Cost', span: 1, color: '#123456', start: 3 }, { label: 'Plan', span: 1, color: undefined, start: 4 },
    ]);
    expect(headerBands([{}, {}])).toEqual([]);
  });

  it('offsets the frozen columns and totals a selection', () => {
    expect(frozenOffsets([100, 150, 80], 2, 36)).toEqual([36, 136]);
    expect(totalsOf([10, null, 'x', 5.5, ''])).toEqual({ count: 3, numbers: 2, sum: 15.5 });
  });
});
