// Rows that form an outline (a tree of tasks, a pivot with its sub-totals, a
// report with its grand total) keep their shape under the sort and the
// filters of the shared grid (architecture § 8 bis B: every table has every
// feature, a tree included).
import { describe, expect, it } from 'vitest';
import { flatColumn, outlineRows } from '../../../../src/ui/kit/grid/outline';
import type { GridColumn } from '../../../../src/ui/kit/grid/types';

interface Row { id: string; depth: number; amount: number; total?: boolean }
const ROWS: Row[] = [
  { id: 'A', depth: 0, amount: 30 },
  { id: 'A.2', depth: 1, amount: 20 },
  { id: 'A.2.b', depth: 2, amount: 5 },
  { id: 'A.2.a', depth: 2, amount: 15 },
  { id: 'A.1', depth: 1, amount: 10 },
  { id: 'B', depth: 0, amount: 7 },
  { id: 'B.1', depth: 1, amount: 7 },
  { id: 'Total', depth: 0, amount: 37, total: true },
];
const OUTLINE = { depth: (row: Row) => row.depth, pinned: (row: Row) => (row.total ? 'bottom' as const : undefined) };
const ids = (rows: readonly Row[]): string[] => rows.map((row) => row.id);
const byAmount = (rows: readonly Row[]): Row[] => [...rows].sort((a, b) => a.amount - b.amount);
const byIdDesc = (rows: readonly Row[]): Row[] => [...rows].sort((a, b) => b.id.localeCompare(a.id));

describe('sort and filters of the shared grid on an outline (architecture § 8 bis B)', () => {
  it('nothing asked: the rows as they are', () => {
    expect(outlineRows(ROWS, OUTLINE, null, null)).toBe(ROWS);
  });

  it('a sort orders the siblings under their parent, at every depth; the grand total stays under the rest', () => {
    expect(ids(outlineRows(ROWS, OUTLINE, null, byAmount))).toEqual(['B', 'B.1', 'A', 'A.1', 'A.2', 'A.2.b', 'A.2.a', 'Total']);
    expect(ids(outlineRows(ROWS, OUTLINE, null, byIdDesc))).toEqual(['B', 'B.1', 'A', 'A.2', 'A.2.b', 'A.2.a', 'A.1', 'Total']);
  });

  it('a filter shows a match with the rows it sits under, and nothing else; a pinned row is never filtered out', () => {
    const small = (rows: readonly Row[]): Row[] => rows.filter((row) => row.amount <= 5);
    expect(ids(outlineRows(ROWS, OUTLINE, small, null))).toEqual(['A', 'A.2', 'A.2.b', 'Total']);
    const none = (): Row[] => [];
    expect(ids(outlineRows(ROWS, OUTLINE, none, null))).toEqual(['Total']);
  });

  it('a filter and a sort together: the matches, their path, siblings in the order asked', () => {
    const notB = (rows: readonly Row[]): Row[] => rows.filter((row) => !row.id.startsWith('B') && row.depth > 0);
    expect(ids(outlineRows(ROWS, OUTLINE, notB, byAmount))).toEqual(['A', 'A.1', 'A.2', 'A.2.b', 'A.2.a', 'Total']);
  });

  it('a row pinned on top stays first; a list without depth sorts like any list', () => {
    const top = { depth: () => 0, pinned: (row: Row) => (row.total ? 'top' as const : undefined) };
    expect(ids(outlineRows(ROWS, top, null, byAmount))).toEqual(['Total', 'A.2.b', 'B', 'B.1', 'A.1', 'A.2.a', 'A.2', 'A']);
  });

  it('a row deeper than the one before by more than one level still sits under it', () => {
    const rows: Row[] = [{ id: 'X', depth: 0, amount: 2 }, { id: 'X.deep', depth: 3, amount: 1 }, { id: 'Y', depth: 0, amount: 1 }];
    expect(ids(outlineRows(rows, { depth: (row) => row.depth }, null, byAmount))).toEqual(['Y', 'X', 'X.deep']);
  });
});

describe('an outline grouped by a column (architecture § 8 bis B)', () => {
  it('its rows are a flat list: no mark of child under a group, the tree back as soon as the grouping goes', () => {
    const column: GridColumn<Row> = { id: 'name', title: 'Name', kind: 'text', value: (row) => row.id, indent: (row) => row.depth };
    expect(flatColumn(column).indent).toBeUndefined();
    expect(column.indent?.(ROWS[1]!)).toBe(1);
    const plain: GridColumn<Row> = { id: 'amount', title: 'Amount', kind: 'number', value: (row) => row.amount };
    expect(flatColumn(plain)).toBe(plain);
  });
});
