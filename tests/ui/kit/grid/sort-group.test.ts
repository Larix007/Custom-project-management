import { describe, expect, it } from 'vitest';
import { aggregateText, aggregatesOf, createAccumulator, defaultAggregate, pickAggregate } from '../../../../src/ui/kit/grid/aggregate';
import type { CellAccess } from '../../../../src/ui/kit/grid/filter';
import { allGroupKeys, groupRows, GROUP_KEY_SEPARATOR, type DisplayRow } from '../../../../src/ui/kit/grid/grouping';
import { compareTexts, sortRows, toggleSort, withSort } from '../../../../src/ui/kit/grid/sort';

interface Row {
  id: string;
  team: string;
  name: string;
  hours: number | null;
  due: string | null;
  done?: boolean;
}

const ROWS: Row[] = [
  { id: 'a', team: 'Nord', name: 'Lot 10', hours: 4, due: '2026-03-01', done: true },
  { id: 'b', team: 'Sud', name: 'lot 2', hours: null, due: '2026-01-15', done: false },
  { id: 'c', team: 'Nord', name: 'Étude', hours: 12, due: null, done: false },
  { id: 'd', team: '', name: 'etude', hours: 4, due: '2025-12-31', done: true },
  { id: 'e', team: 'Sud', name: 'Lot 1', hours: 0.5, due: '2026-01-15' },
];
const access: CellAccess<Row> = {
  value: (row, columnId) => row[columnId as keyof Row],
  text: (row, columnId) => {
    const value = row[columnId as keyof Row];
    return value === null || value === undefined ? '' : String(value);
  },
};
const ids = (rows: readonly Row[]): string => rows.map((row) => row.id).join('');

describe('the sort of the rows', () => {
  it('sorts numbers by value and puts the empty cells last in both directions', () => {
    expect(ids(sortRows(ROWS, [{ columnId: 'hours', dir: 'asc' }], access))).toBe('eadcb');
    expect(ids(sortRows(ROWS, [{ columnId: 'hours', dir: 'desc' }], access))).toBe('cadeb');
  });

  it('sorts texts in natural order, case and accents aside', () => {
    expect(ids(sortRows(ROWS, [{ columnId: 'name', dir: 'asc' }], access))).toBe('cdeba');
    expect(compareTexts('Lot 2', 'Lot 10')).toBeLessThan(0);
    expect(compareTexts('étude', 'Etude')).toBe(0);
  });

  it('sorts ISO dates in time order and booleans false first', () => {
    expect(ids(sortRows(ROWS, [{ columnId: 'due', dir: 'asc' }], access))).toBe('dbeac');
    expect(ids(sortRows(ROWS, [{ columnId: 'done', dir: 'asc' }], access))).toBe('bcade');
  });

  it('is stable and sorts on several columns, each with its direction', () => {
    expect(ids(sortRows(ROWS, [{ columnId: 'team', dir: 'asc' }, { columnId: 'hours', dir: 'desc' }], access))).toBe('caebd');
    // The rows that are equal keep the order they came in.
    expect(ids(sortRows(ROWS, [{ columnId: 'due', dir: 'desc' }], access))).toBe('abedc');
    expect(ids(sortRows(ROWS, [], access))).toBe('abcde');
  });

  it('does not change the rows it is given', () => {
    const before = ids(ROWS);
    sortRows(ROWS, [{ columnId: 'hours', dir: 'asc' }], access);
    expect(ids(ROWS)).toBe(before);
  });

  it('cycles a header click through ascending, descending, none; Shift adds a level', () => {
    expect(toggleSort([], 'name', false)).toEqual([{ columnId: 'name', dir: 'asc' }]);
    expect(toggleSort([{ columnId: 'name', dir: 'asc' }], 'name', false)).toEqual([{ columnId: 'name', dir: 'desc' }]);
    expect(toggleSort([{ columnId: 'name', dir: 'desc' }], 'name', false)).toEqual([]);
    expect(toggleSort([{ columnId: 'name', dir: 'asc' }], 'hours', false)).toEqual([{ columnId: 'hours', dir: 'asc' }]);
    const two = toggleSort([{ columnId: 'name', dir: 'asc' }], 'hours', true);
    expect(two).toEqual([{ columnId: 'name', dir: 'asc' }, { columnId: 'hours', dir: 'asc' }]);
    // A level keeps its rank when its direction changes.
    expect(toggleSort(two, 'name', true)).toEqual([{ columnId: 'name', dir: 'desc' }, { columnId: 'hours', dir: 'asc' }]);
    expect(toggleSort([{ columnId: 'name', dir: 'desc' }, { columnId: 'hours', dir: 'asc' }], 'name', true)).toEqual([{ columnId: 'hours', dir: 'asc' }]);
  });

  it('sets or removes the direction of one column from a menu', () => {
    expect(withSort([{ columnId: 'name', dir: 'asc' }], 'hours', 'desc')).toEqual([{ columnId: 'hours', dir: 'desc' }]);
    expect(withSort([{ columnId: 'name', dir: 'asc' }], 'hours', 'desc', true)).toEqual([{ columnId: 'name', dir: 'asc' }, { columnId: 'hours', dir: 'desc' }]);
    expect(withSort([{ columnId: 'name', dir: 'asc' }, { columnId: 'hours', dir: 'desc' }], 'name', null)).toEqual([{ columnId: 'hours', dir: 'desc' }]);
  });
});

describe('aggregates', () => {
  it('counts what is filled and computes on the numbers only', () => {
    const result = aggregatesOf([4, null, 'text', 12, '', undefined, 0.5, [], true]);
    expect(result).toEqual({ count: 5, numbers: 3, sum: 16.5, min: 0.5, max: 12, average: 5.5 });
    expect(pickAggregate(result, 'sum')).toBe(16.5);
    expect(pickAggregate(result, 'count')).toBe(5);
    expect(pickAggregate(result, 'min')).toBe(0.5);
    expect(pickAggregate(result, 'max')).toBe(12);
    expect(pickAggregate(result, 'average')).toBe(5.5);
  });

  it('has no sum, average, minimum or maximum without a number', () => {
    const result = aggregatesOf(['a', 'b']);
    expect(pickAggregate(result, 'sum')).toBeNull();
    expect(pickAggregate(result, 'average')).toBeNull();
    expect(pickAggregate(result, 'min')).toBeNull();
    expect(pickAggregate(result, 'count')).toBe(2);
    expect(createAccumulator().result().count).toBe(0);
  });

  it('adds decimals without the noise of binary fractions', () => {
    expect(aggregatesOf([0.1, 0.2]).sum).toBe(0.3);
    expect(aggregatesOf([77.23, 119.22, 124.99, 3152.48]).sum).toBe(3473.92);
    expect(aggregatesOf([0.1, 0.2, 0.3]).average).toBe(0.2);
    expect(aggregatesOf([1e15, 1]).sum).toBe(1e15 + 1);
  });

  it('shows amounts as amounts, a count as a whole number, the rest rounded', () => {
    expect(aggregateText(123456, 'money', 'sum')).toBe('1 234.56');
    expect(aggregateText(10 / 3, 'number', 'average')).toBe('3.33');
    expect(aggregateText(3, 'money', 'count')).toBe('3');
    expect(aggregateText(12.5, 'percent', 'max')).toBe('12.5 %');
    expect(aggregateText(null, 'number', 'sum')).toBe('');
  });

  it('sums amounts and numbers by default in a group row, nothing else', () => {
    expect(defaultAggregate('money')).toBe('sum');
    expect(defaultAggregate('integer')).toBe('sum');
    expect(defaultAggregate('text')).toBeNull();
    expect(defaultAggregate('date')).toBeNull();
  });
});

describe('grouped rows', () => {
  const shape = (rows: readonly DisplayRow<Row>[]): string[] => rows.map((row) => (row.kind === 'group' ? `[${row.text}|${row.count}]` : row.row.id));

  it('is the plain list without a grouping', () => {
    expect(shape(groupRows(ROWS, [], new Set(), access))).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('puts a header before each group, groups in natural order, the empty one last, rows in the order given', () => {
    expect(shape(groupRows(ROWS, ['team'], new Set(), access))).toEqual(['[Nord|2]', 'a', 'c', '[Sud|2]', 'b', 'e', '[|1]', 'd']);
  });

  it('follows the direction of the sort of the grouping column', () => {
    expect(shape(groupRows(ROWS, ['team'], new Set(), access, [], [{ columnId: 'team', dir: 'desc' }]))).toEqual(['[Sud|2]', 'b', 'e', '[Nord|2]', 'a', 'c', '[|1]', 'd']);
  });

  it('shows only the header of a folded group', () => {
    const rows = groupRows(ROWS, ['team'], new Set(['Nord']), access);
    expect(shape(rows)).toEqual(['[Nord|2]', '[Sud|2]', 'b', 'e', '[|1]', 'd']);
    expect(rows[0]).toMatchObject({ kind: 'group', collapsed: true, key: 'Nord', depth: 0, columnId: 'team' });
  });

  it('carries the subtotals of each group, folded or not', () => {
    const rows = groupRows(ROWS, ['team'], new Set(['Sud']), access, [{ columnId: 'hours', aggregate: 'sum' }, { columnId: 'name', aggregate: 'count' }]);
    const groups = rows.filter((row) => row.kind === 'group');
    expect(groups.map((group) => group.totals)).toEqual([{ hours: 16, name: 2 }, { hours: 0.5, name: 2 }, { hours: 4, name: 1 }]);
  });

  it('nests the groups of several columns, each with the path of its parents as key', () => {
    const rows = groupRows(ROWS, ['team', 'hours'], new Set([`Nord${GROUP_KEY_SEPARATOR}4`]), access);
    expect(shape(rows)).toEqual(['[Nord|2]', '[4|1]', '[12|1]', 'c', '[Sud|2]', '[0.5|1]', 'e', '[|1]', 'b', '[|1]', '[4|1]', 'd']);
    expect(rows[1]).toMatchObject({ depth: 1, columnId: 'hours', key: `Nord${GROUP_KEY_SEPARATOR}4`, collapsed: true });
    expect(allGroupKeys(ROWS, ['team'], access)).toEqual(['Nord', 'Sud', '']);
  });
});
