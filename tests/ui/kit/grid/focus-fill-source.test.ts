import { describe, expect, it } from 'vitest';
import { clipboardIsForCells, GRID_IGNORE, type FocusNode } from '../../../../src/ui/kit/grid/focus';
import { fillSourceText } from '../../../../src/ui/kit/grid/ops';
import type { GridColumn } from '../../../../src/ui/kit/grid/types';

/** An element reduced to what the rule reads: its ancestors and whether one of them is a zone the grid leaves alone. */
function node(parent: (FocusNode & { ignored?: boolean }) | null, ignored = false): FocusNode & { ignored: boolean; parent: unknown } {
  const self = {
    parent,
    ignored,
    contains(other: never): boolean {
      for (let at = other as { parent?: unknown } | null; at; at = (at.parent as { parent?: unknown } | null) ?? null) if (at === self) return true;
      return false;
    },
    closest(selector: string): unknown {
      if (selector !== GRID_IGNORE) throw new Error(`unexpected selector ${selector}`);
      for (let at: { ignored?: boolean; parent?: unknown } | null = self; at; at = (at.parent as typeof at) ?? null) if (at.ignored) return at;
      return null;
    },
  };
  return self;
}

describe('who a copy, a cut or a paste is for', () => {
  const grid = node(null);
  const cellBox = node(grid);
  const addLine = node(grid, true);
  const addInput = node(addLine);
  const outside = node(null);

  it('is for the cells when the focus is on the grid, wherever the text caret was left', () => {
    // Given the focus back on the grid after a cell editor closed (the caret then sits in the "add" line)
    expect(clipboardIsForCells(grid, grid)).toBe(true);
    // A check box of a cell holds the focus: still the cells
    expect(clipboardIsForCells(grid, cellBox)).toBe(true);
  });

  it('is left to the browser in a text zone of the grid and outside the grid', () => {
    expect(clipboardIsForCells(grid, addInput)).toBe(false);
    expect(clipboardIsForCells(grid, addLine)).toBe(false);
    expect(clipboardIsForCells(grid, outside)).toBe(false);
    expect(clipboardIsForCells(grid, null)).toBe(false);
    expect(clipboardIsForCells(null, grid)).toBe(false);
  });
});

describe('what a fill copies from a cell', () => {
  interface Row { status: string | null; tags: string[]; name: string; hours: number | null }
  const row: Row = { status: 'DONE', tags: ['A', 'B'], name: 'Alpha', hours: 4 };
  const status: GridColumn<Row> = {
    id: 'status', title: 'Status', kind: 'list', value: (r) => r.status, text: () => 'Terminée', editText: () => 'Terminée',
    choices: () => [{ value: 'DONE', label: 'Terminée' }],
  };
  const tags: GridColumn<Row> = { id: 'tags', title: 'Tags', kind: 'multilist', value: (r) => r.tags, choices: () => [] };
  const hours: GridColumn<Row> = { id: 'hours', title: 'Hours', kind: 'number', value: (r) => r.hours, text: () => '4 h', editText: () => '4' };
  const name: GridColumn<Row> = { id: 'name', title: 'Name', kind: 'text', value: (r) => r.name };

  it('takes the stored value of a cell with choices, not its label: two choices shown alike stay apart', () => {
    expect(fillSourceText(status, row)).toBe('DONE');
    expect(fillSourceText(status, { ...row, status: null })).toBe('');
    expect(fillSourceText(tags, row)).toBe('A; B');
  });

  it('takes the text of the editor everywhere else', () => {
    expect(fillSourceText(hours, row)).toBe('4');
    expect(fillSourceText(name, row)).toBe('Alpha');
  });
});
