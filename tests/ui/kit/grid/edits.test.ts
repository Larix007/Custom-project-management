import { describe, expect, it } from 'vitest';
import { buildEdits, cellText, editableState } from '../../../../src/ui/kit/grid/edits';
import type { GridColumn } from '../../../../src/ui/kit/grid/types';

interface Row {
  id: string;
  name: string;
  hours: number | null;
  locked?: boolean;
}

const NAME: GridColumn<Row> = { id: 'name', title: 'Name', kind: 'text', value: (row) => row.name, editable: true };
const HOURS: GridColumn<Row> = {
  id: 'hours', title: 'Hours', kind: 'number', value: (row) => row.hours,
  text: (row) => (row.hours === null ? '' : `${row.hours} h`),
  editable: (row) => (row.locked ? 'This row is closed.' : true),
  parse: (typed) => {
    if (typed.trim() === '') return { ok: true, value: null };
    const value = Number(typed.replace(',', '.'));
    return Number.isFinite(value) ? { ok: true, value } : { ok: false, problem: `Hours: '${typed}' is not a number.` };
  },
};
const ID: GridColumn<Row> = { id: 'id', title: 'Id', kind: 'text', value: (row) => row.id };

const A: Row = { id: 'a', name: 'Alpha', hours: 4 };
const B: Row = { id: 'b', name: 'Beta', hours: null };
const C: Row = { id: 'c', name: 'Closed', hours: 2, locked: true };
const idOf = (row: Row): string => row.id;

describe('what a cell accepts', () => {
  it('is read-only unless its column says otherwise, with the reason when there is one', () => {
    expect(editableState(ID, A)).toBe('');
    expect(editableState(NAME, A)).toBe(true);
    expect(editableState(HOURS, A)).toBe(true);
    expect(editableState(HOURS, C)).toBe('This row is closed.');
  });

  it('shows the text of the column, else the value, an empty cell for nothing', () => {
    expect(cellText(HOURS, A)).toBe('4 h');
    expect(cellText(HOURS, B)).toBe('');
    expect(cellText(NAME, A)).toBe('Alpha');
    expect(cellText({ ...HOURS, text: undefined }, B)).toBe('');
  });
});

describe('texts typed or pasted into cells', () => {
  it('reads each text by its column', () => {
    const batch = buildEdits([{ row: A, column: HOURS, text: '7,5' }, { row: B, column: NAME, text: 'Beta 2' }], idOf);
    expect(batch.problems).toEqual([]);
    expect(batch.edits).toEqual([
      { row: A, rowId: 'a', columnId: 'hours', value: 7.5 },
      { row: B, rowId: 'b', columnId: 'name', value: 'Beta 2' },
    ]);
  });

  // R-APP-31: a value that is already there is not written again.
  it('writes nothing for a cell that already holds the value', () => {
    const batch = buildEdits([{ row: A, column: HOURS, text: '4' }, { row: A, column: NAME, text: 'Alpha' }, { row: B, column: HOURS, text: '' }], idOf);
    expect(batch.edits).toEqual([]);
    expect(batch.unchanged).toBe(3);
  });

  it('leaves the cells that cannot be changed and counts them', () => {
    const batch = buildEdits([{ row: C, column: HOURS, text: '9' }, { row: A, column: ID, text: 'z' }, { row: A, column: HOURS, text: '9' }], idOf);
    expect(batch.locked).toBe(2);
    expect(batch.edits.map((edit) => [edit.rowId, edit.columnId, edit.value])).toEqual([['a', 'hours', 9]]);
  });

  it('reports every entry that cannot be read, next to the ones that can', () => {
    const batch = buildEdits([
      { row: A, column: HOURS, text: 'many' }, { row: B, column: HOURS, text: '3' }, { row: B, column: NAME, text: 'x' },
      { row: A, column: HOURS, text: 'lots' },
    ], idOf);
    // The caller writes nothing when there is a problem: a paste is one gesture.
    expect(batch.problems).toEqual(["Hours: 'many' is not a number.", "Hours: 'lots' is not a number."]);
    expect(batch.edits).toHaveLength(2);
  });

  it('does not read a locked cell: a text it could not read is not a problem', () => {
    const batch = buildEdits([{ row: C, column: HOURS, text: 'many' }], idOf);
    expect(batch).toEqual({ edits: [], problems: [], locked: 1, unchanged: 0 });
  });
});
