import { describe, expect, it } from 'vitest';
import {
  applyFilters, conditionTypeOf, distinctStates, filtersWithout, isFilterActive, passesFilter, type CellAccess, type ColumnFilter, type ConditionRule,
} from '../../../../src/ui/kit/grid/filter';

interface Row {
  id: string;
  name: string;
  hours: number | null;
  due: string | null;
  state?: string;
}

const ROWS: Row[] = [
  { id: 'a', name: 'Étude de sol', hours: 4, due: '2026-03-01', state: 'late' },
  { id: 'b', name: 'chantier', hours: null, due: '2026-01-15' },
  { id: 'c', name: '', hours: 12.5, due: null, state: 'done' },
  { id: 'd', name: 'Etude béton', hours: 0, due: '2025-12-31T08:00:00Z', state: 'late' },
];
const access: CellAccess<Row> = {
  value: (row, columnId) => row[columnId as keyof Row],
  text: (row, columnId) => String(row[columnId as keyof Row] ?? ''),
  state: (row, columnId) => (columnId === 'due' ? row.state : undefined),
};
const kept = (columnId: string, filter: ColumnFilter): string => applyFilters(ROWS, { [columnId]: filter }, access).map((row) => row.id).join('');
const text = (...rules: ConditionRule[]): ColumnFilter => ({ kind: 'condition', type: 'text', rules });
const number = (...rules: ConditionRule[]): ColumnFilter => ({ kind: 'condition', type: 'number', rules });
const date = (...rules: ConditionRule[]): ColumnFilter => ({ kind: 'condition', type: 'date', rules });

describe('conditions on a column', () => {
  it('offers text, number or date conditions after the kind of the column', () => {
    expect(['text', 'list', 'ref', 'code', 'bool'].map((kind) => conditionTypeOf(kind as never))).toEqual(['text', 'text', 'text', 'text', 'text']);
    expect(['integer', 'number', 'money', 'percent'].map((kind) => conditionTypeOf(kind as never))).toEqual(['number', 'number', 'number', 'number']);
    expect(['date', 'timestamp'].map((kind) => conditionTypeOf(kind as never))).toEqual(['date', 'date']);
  });

  it('compares texts case and accents aside', () => {
    expect(kept('name', text({ op: 'contains', value: 'etude' }))).toBe('ad');
    expect(kept('name', text({ op: 'startsWith', value: 'ÉTUDE' }))).toBe('ad');
    expect(kept('name', text({ op: 'endsWith', value: 'sol' }))).toBe('a');
    expect(kept('name', text({ op: 'equals', value: ' Chantier ' }))).toBe('b');
  });

  it('keeps the empty cells for "does not contain" and "is not", and only for them', () => {
    expect(kept('name', text({ op: 'notContains', value: 'etude' }))).toBe('bc');
    expect(kept('name', text({ op: 'notEquals', value: 'chantier' }))).toBe('acd');
    expect(kept('name', text({ op: 'contains', value: 'e' }))).toBe('abd');
  });

  it('compares numbers by value, with the decimal mark typed', () => {
    expect(kept('hours', number({ op: 'gt', value: '4' }))).toBe('c');
    expect(kept('hours', number({ op: 'ge', value: '4' }))).toBe('ac');
    expect(kept('hours', number({ op: 'lt', value: '4' }))).toBe('d');
    expect(kept('hours', number({ op: 'le', value: '12,5' }))).toBe('acd');
    expect(kept('hours', number({ op: 'eq', value: '0' }))).toBe('d');
    expect(kept('hours', number({ op: 'ne', value: '0' }))).toBe('abc');
    expect(kept('hours', number({ op: 'between', value: '1', value2: '12.5' }))).toBe('ac');
    // Something that is not a number keeps nothing rather than everything.
    expect(kept('hours', number({ op: 'gt', value: 'many' }))).toBe('');
  });

  it('compares dates by day, as typed in the cells', () => {
    expect(kept('due', date({ op: 'lt', value: '2026-01-15' }))).toBe('d');
    expect(kept('due', date({ op: 'le', value: '15/01/2026' }))).toBe('bd');
    expect(kept('due', date({ op: 'eq', value: '2025-12-31' }))).toBe('d');
    expect(kept('due', date({ op: 'between', value: '2026-01-01', value2: '2026-12-31' }))).toBe('ab');
    expect(kept('due', date({ op: 'gt', value: 'someday' }))).toBe('');
  });

  it('finds the empty cells and the filled ones', () => {
    expect(kept('hours', number({ op: 'blank' }))).toBe('b');
    expect(kept('hours', number({ op: 'notBlank' }))).toBe('acd');
    expect(kept('name', text({ op: 'blank' }))).toBe('c');
    expect(kept('due', date({ op: 'notBlank' }))).toBe('abd');
  });

  it('joins two conditions with "and" by default, with "or" when asked', () => {
    expect(kept('hours', number({ op: 'gt', value: '0' }, { op: 'lt', value: '10' }))).toBe('a');
    expect(kept('hours', { kind: 'condition', type: 'number', join: 'or', rules: [{ op: 'eq', value: '0' }, { op: 'gt', value: '10' }] })).toBe('cd');
    expect(kept('name', { kind: 'condition', type: 'text', join: 'or', rules: [{ op: 'blank' }, { op: 'contains', value: 'chant' }] })).toBe('bc');
  });

  it('ignores a condition whose value is still empty', () => {
    expect(isFilterActive(number({ op: 'gt', value: ' ' }))).toBe(false);
    expect(isFilterActive(number({ op: 'gt' }))).toBe(false);
    expect(isFilterActive(number({ op: 'blank' }))).toBe(true);
    expect(kept('hours', number({ op: 'gt', value: '' }))).toBe('abcd');
    expect(kept('hours', number({ op: 'gt', value: '' }, { op: 'lt', value: '1' }))).toBe('d');
    expect(passesFilter(number({ op: 'gt', value: '3' }), '4', 4)).toBe(true);
  });
});

describe('filter by state (what the colour of a cell means)', () => {
  it('lists the states of a column with their counts, "no state" first', () => {
    expect(distinctStates(ROWS, 'due', access)).toEqual([{ text: '', count: 1 }, { text: 'done', count: 1 }, { text: 'late', count: 2 }]);
    expect(distinctStates(ROWS, 'name', access)).toEqual([{ text: '', count: 4 }]);
  });

  it('keeps the cells in one of the states checked; "" keeps the cells without a state', () => {
    expect(kept('due', { kind: 'state', states: ['late'] })).toBe('ad');
    expect(kept('due', { kind: 'state', states: ['', 'done'] })).toBe('bc');
    expect(kept('due', { kind: 'state', states: [] })).toBe('');
    expect(isFilterActive({ kind: 'state', states: [] })).toBe(true);
  });

  it('combines with the filters of the other columns; the values a column offers come from the others', () => {
    const filters = { due: { kind: 'state', states: ['late'] } as ColumnFilter, hours: number({ op: 'gt', value: '0' }) };
    expect(applyFilters(ROWS, filters, access).map((row) => row.id)).toEqual(['a']);
    expect(Object.keys(filtersWithout(filters, 'due'))).toEqual(['hours']);
    expect(Object.keys(filters)).toEqual(['due', 'hours']);
  });
});
