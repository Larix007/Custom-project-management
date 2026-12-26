// The grid on paper (F-APP-06, C-APP-39 "Print this view"): the table written
// for the printer holds every row displayed and every column shown, whatever
// the part of them the screen draws, and nothing prints behind the host port.
import { describe, expect, it } from 'vitest';
import { printedGrid } from '../../../../src/ui/kit/grid/print';
import type { DisplayRow } from '../../../../src/ui/kit/grid/grouping';
import type { GridColumn } from '../../../../src/ui/kit/grid/types';

interface Task { id: string; title: string; cost: number; due: string; depth: number }
const column = (id: keyof Task, title: string, kind: GridColumn<Task>['kind'], more: Partial<GridColumn<Task>> = {}): GridColumn<Task> => ({ id, title, kind, value: (row) => row[id], ...more });
const columns = [column('title', 'Title', 'text', { indent: (row) => row.depth }), column('cost', 'Cost', 'number', { band: 'Money', bandColor: '#224466' }), column('due', 'Due', 'date', { band: 'Money' })];
const tasks = Array.from({ length: 313 }, (_, index): Task => ({ id: `t${index}`, title: `Task ${index}`, cost: index, due: '2027-01-01', depth: index % 2 }));
const data = (rows: readonly Task[]): DisplayRow<Task>[] => rows.map((row) => ({ kind: 'data', row }));
const print = (display: readonly DisplayRow<Task>[], shown = columns) => printedGrid<Task>({
  columns: shown, display, subtotals: [{ columnId: 'cost', aggregate: 'sum' }], titleOf: (id) => shown.find((one) => one.id === id)?.title, blank: '(empty)',
  format: (row, one) => (one.id === 'due' && row.cost > 300 ? { tone: 'bad', background: '#ffcdce' } : undefined), rowClass: (row) => (row.cost === 0 ? 'total' : undefined),
});

describe('F-APP-06 "Print this view": the grid written for the printer', () => {
  it('holds every row and every column, the titles and their bands, the indents, the colours and the alignment of the cells', () => {
    const paper = print(data(tasks));
    expect(paper.rows).toHaveLength(313);
    expect(paper.rows.every((row) => row.cells.length === 3)).toBe(true);
    expect(paper.titles.map((title) => title.text)).toEqual(['Title', 'Cost', 'Due']);
    expect(paper.bands).toEqual([{ text: '', span: 1 }, { text: 'Money', span: 2, color: '#224466' }]);
    expect(paper.rows[312]!.cells.map((cell) => cell.text)).toEqual(['Task 312', '312', '2027-01-01']);
    expect([paper.rows[1]!.cells[0]!.indent, paper.rows[0]!.cells[0]!.indent, paper.rows[0]!.cls]).toEqual([1, undefined, 'total']);
    expect([paper.rows[0]!.cells[1]!.align, paper.rows[312]!.cells[2]!.format?.background]).toEqual(['right', '#ffcdce']);
  });

  it('writes the header of a group with its count and its subtotals', () => {
    const [group] = print([{ kind: 'group', key: 'x', depth: 1, columnId: 'due', text: '', count: 2, collapsed: true, totals: { cost: 12 } }]).rows;
    expect(group).toMatchObject({ heading: true, cells: [{ text: 'Due: (empty) (2)', indent: 1 }, { text: '12' }, { text: '' }] });
  });

  it('shrinks its text with the number of columns, so that all of them stay on the page; no band row without a band', () => {
    const many = (count: number) => Array.from({ length: count }, (_, index) => ({ ...columns[0]!, id: `c${index}` }));
    expect([3, 12, 20, 40].map((count) => print([], many(count)).size)).toEqual(['normal', 'small', 'smaller', 'smallest']);
    expect(print([], many(3)).bands).toBeUndefined();
  });

  it('C-VAR-55 only the host port opens the printing: no view calls window.print', () => {
    const sources = import.meta.glob('../../../../src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    const callers = Object.entries(sources).filter(([, text]) => /window\.print\(/.test(text)).map(([path]) => path.replace(/^.*\/src\//, 'src/'));
    expect(callers).toEqual(['src/infrastructure/browser/host.ts']);
  });
});
