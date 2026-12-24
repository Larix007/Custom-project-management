import { describe, expect, it } from 'vitest';
import { buildSheet, sheetTypeOf, sheetValue } from '../../../../src/ui/kit/grid/export';
import { groupRows } from '../../../../src/ui/kit/grid/grouping';
import { createGridHub } from '../../../../src/ui/kit/grid/hub';
import { addCell, extendTo, selectAll, selectCell } from '../../../../src/ui/kit/grid/selection';
import type { GridApi, GridColumn } from '../../../../src/ui/kit/grid/types';
import { totalsOfSelection } from '../../../../src/ui/kit/grid/use-aggregates';

interface Row {
  code: string;
  phase: string;
  cost: number | null;
  hours: number | null;
  due: string | null;
  done: boolean;
}

const ROWS: Row[] = [
  { code: '001', phase: 'Design', cost: 125050, hours: 4, due: '2026-02-01', done: true },
  { code: '002', phase: 'Build', cost: null, hours: 2.5, due: null, done: false },
  { code: '003', phase: 'Design', cost: 50, hours: null, due: '2026-03-15T10:00:00Z', done: false },
];
const COLUMNS: GridColumn<Row>[] = [
  { id: 'code', title: 'Code', kind: 'code', value: (row) => row.code },
  { id: 'phase', title: 'Phase', kind: 'list', value: (row) => row.phase, text: (row) => row.phase.toUpperCase(), band: 'Plan' },
  { id: 'cost', title: 'Cost', kind: 'money', value: (row) => row.cost, band: 'Plan' },
  { id: 'hours', title: 'Hours', kind: 'number', value: (row) => row.hours },
  { id: 'due', title: 'Due', kind: 'date', value: (row) => row.due },
  { id: 'done', title: 'Done', kind: 'bool', value: (row) => row.done },
];
const groupLabel = (title: string, text: string, count: number): string => `${title}: ${text} (${count})`;

describe('the sheet exported from what the grid shows', () => {
  it('types each column and each value: amounts in units, dates as days, the shown text for lists', () => {
    expect(COLUMNS.map((column) => sheetTypeOf(column.kind))).toEqual(['text', 'text', 'money', 'number', 'date', 'bool']);
    expect(COLUMNS.map((column) => sheetValue(column, ROWS[0]!))).toEqual(['001', 'DESIGN', 1250.5, 4, '2026-02-01', true]);
    expect(COLUMNS.map((column) => sheetValue(column, ROWS[1]!))).toEqual(['002', 'BUILD', null, 2.5, null, false]);
    expect(sheetValue(COLUMNS[4]!, ROWS[2]!)).toBe('2026-03-15');
    // A value that is not of the type of its column goes out as the text shown.
    expect(sheetValue({ id: 'x', title: 'X', kind: 'number', value: () => 'n/a' }, ROWS[0]!)).toBe('n/a');
  });

  it('writes the rows displayed, in their order, with the widths, the bands and what is frozen', () => {
    const sheet = buildSheet({
      name: 'Tasks', columns: COLUMNS, widths: [80, 120, 100, 90, 110, 60], frozenColumns: 1, frozenRows: 2, groupLabel,
      display: [ROWS[2]!, ROWS[0]!].map((row) => ({ kind: 'data' as const, row })),
    });
    expect(sheet.name).toBe('Tasks');
    expect(sheet.columns[1]).toEqual({ title: 'Phase', type: 'text', width: 120, band: 'Plan' });
    expect(sheet.columns[0]).toEqual({ title: 'Code', type: 'text', width: 80 });
    expect(sheet.rows).toEqual([
      { cells: ['003', 'DESIGN', 0.5, null, '2026-03-15', false] },
      { cells: ['001', 'DESIGN', 1250.5, 4, '2026-02-01', true] },
    ]);
    expect(sheet.frozenColumns).toBe(1);
    expect(sheet.frozenRows).toBe(2);
  });

  it('writes the group headers with their subtotals and the level of each row', () => {
    const access = { value: (row: Row, id: string): unknown => row[id as keyof Row], text: (row: Row, id: string): string => String(row[id as keyof Row] ?? '') };
    const display = groupRows(ROWS, ['phase'], new Set(['Build']), access, [{ columnId: 'cost', aggregate: 'sum' }, { columnId: 'hours', aggregate: 'max' }]);
    const numbersFirst = [COLUMNS[3]!, COLUMNS[2]!, COLUMNS[0]!];
    // The column grouped by is not exported here (hidden): its title comes from the grid.
    const sheet = buildSheet({ name: 'Tasks', columns: numbersFirst, display, groupLabel, titleOf: (id) => COLUMNS.find((column) => column.id === id)?.title });
    expect(sheet.columns[0]!.type).toBe('text');
    expect(sheet.rows).toEqual([
      { cells: ['Phase: Build (1)', null, null], heading: true, level: 0 },
      { cells: ['Phase: Design (2)', 1251, null], heading: true, level: 0 },
      { cells: ['4', 1250.5, '001'], level: 1 },
      { cells: [null, 0.5, '003'], level: 1 },
    ]);
    expect(sheet.frozenColumns).toBeUndefined();
  });
});

describe('the figures of the status bar', () => {
  const kinds = COLUMNS.map((column) => column.kind);
  const source = { valueAt: (row: number, col: number): unknown => COLUMNS[col]!.value(ROWS[row]!), kindAt: (col: number) => kinds[col]! };
  const bounds = { rows: ROWS.length, cols: COLUMNS.length };

  it('sums, averages and bounds the numbers of one column', () => {
    const totals = totalsOfSelection(extendTo(selectCell({ row: 0, col: 3 }), { row: 2, col: 3 }), bounds, source);
    expect(totals.cells).toBe(3);
    expect(totals.kind).toBe('number');
    expect(totals.aggregates).toEqual({ count: 2, numbers: 2, sum: 6.5, min: 2.5, max: 4, average: 3.25 });
  });

  it('names no kind when amounts are mixed with other numbers: their sum would mean nothing', () => {
    const totals = totalsOfSelection(extendTo(selectCell({ row: 0, col: 2 }), { row: 2, col: 3 }), bounds, source);
    expect(totals.kind).toBeNull();
    expect(totals.aggregates.count).toBe(4);
  });

  it('counts a cell once across overlapping ranges, and the whole table', () => {
    const overlap = extendTo(addCell(extendTo(selectCell({ row: 0, col: 3 }), { row: 1, col: 3 }), { row: 1, col: 3 }), { row: 2, col: 3 });
    expect(totalsOfSelection(overlap, bounds, source).aggregates.sum).toBe(6.5);
    const all = totalsOfSelection(selectAll(bounds), bounds, source);
    expect(all.cells).toBe(18);
    // Codes, lists, dates and check boxes are counted, never summed.
    expect(all.aggregates.numbers).toBe(4);
  });

  it('does not take a number typed in a text column for a number', () => {
    const texts = { valueAt: (): unknown => 2026, kindAt: () => 'text' as const };
    expect(totalsOfSelection(selectCell({ row: 0, col: 0 }), { rows: 1, cols: 1 }, texts).aggregates).toMatchObject({ count: 1, numbers: 0 });
  });
});

describe('the grid the commands act on', () => {
  const api = (): GridApi => ({ can: () => true, run: () => undefined, focus: () => undefined });

  it('is the last one the user worked in, none once it is gone', () => {
    const hub = createGridHub();
    expect(hub.active()).toBeNull();
    const first = api();
    const second = api();
    hub.activate(first);
    hub.activate(second);
    expect(hub.active()).toBe(second);
    hub.release(first);
    expect(hub.active()).toBe(second);
    hub.release(second);
    expect(hub.active()).toBeNull();
  });
});
