import { describe, expect, it } from 'vitest';
import { buildEdits, cellEditText, cellText, editableState, performGesture } from '../../../../src/ui/kit/grid/edits';
import type { EditBatch, GridColumn } from '../../../../src/ui/kit/grid/types';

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

  // A value that is already there is not written again.
  it('R-APP-31, R-SMX-42 writes nothing for a cell that already holds the value', () => {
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
    // The cells that read are still written (a refused cell used to refuse the whole paste): the report names the others.
    expect(batch.problems).toEqual(["Hours: 'many' is not a number.", "Hours: 'lots' is not a number."]);
    expect(batch.edits).toHaveLength(2);
  });

  it('does not read a locked cell: a text it could not read is not a problem', () => {
    const batch = buildEdits([{ row: C, column: HOURS, text: 'many' }], idOf);
    // The cell is refused with the reason of its column (it used to be only counted): the grid reports it.
    expect(batch).toEqual({ edits: [], problems: [], locked: 1, unchanged: 0, refusals: [{ rowId: 'c', columnId: 'hours', reason: 'This row is closed.' }] });
  });

  it('names every cell left out with its reason: the locked ones and the unreadable entries', () => {
    const batch = buildEdits([
      { row: A, column: ID, text: 'z' }, { row: A, column: HOURS, text: 'many' }, { row: B, column: HOURS, text: '3' },
    ], idOf, 'This cell cannot be changed.');
    expect(batch.refusals).toEqual([
      { rowId: 'a', columnId: 'id', reason: 'This cell cannot be changed.' },
      { rowId: 'a', columnId: 'hours', reason: "Hours: 'many' is not a number." },
    ]);
    expect(batch.edits.map((edit) => edit.rowId)).toEqual(['b']);
  });

  it('starts an editor from the edit text of the column, else from what the cell shows', () => {
    expect(cellEditText(HOURS, A)).toBe('4 h');
    expect(cellEditText({ ...HOURS, editText: (row) => String(row.hours ?? '') }, A)).toBe('4');
  });
});

describe('one gesture, one batch, one report', () => {
  const requests = [
    { row: A, column: HOURS, text: '9' }, { row: B, column: HOURS, text: '9' }, { row: C, column: HOURS, text: '9' },
    { row: A, column: NAME, text: 'Alpha' }, { row: B, column: HOURS, text: 'x' },
  ];

  it('sends every cell that can be written in ONE call and merges the refusals of both sides', () => {
    const calls: EditBatch<Row>[] = [];
    const report = performGesture(requests, 'paste', {
      rowId: idOf, lockedReason: 'Locked.', clipped: 2,
      onEdit: (batch) => {
        calls.push(batch);
        return { refusals: [{ rowId: 'b', columnId: 'hours', reason: 'Too many hours.' }] };
      },
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.kind).toBe('paste');
    expect(calls[0]!.edits.map((edit) => `${edit.rowId}.${edit.columnId}=${String(edit.value)}`)).toEqual(['a.hours=9', 'b.hours=9']);
    expect(report).toEqual({
      kind: 'paste', written: 1, unchanged: 1, refused: 3, clipped: 2, skipped: 0,
      groups: [{ reason: 'This row is closed.', count: 1 }, { reason: "Hours: 'x' is not a number.", count: 1 }, { reason: 'Too many hours.', count: 1 }],
    });
  });

  it('calls nobody when nothing can be written, and ignores an answer about a cell it did not send', () => {
    let calls = 0;
    const nothing = performGesture([{ row: C, column: HOURS, text: '1' }], 'edit', { rowId: idOf, lockedReason: 'Locked.', onEdit: () => void (calls += 1) });
    expect(calls).toBe(0);
    expect(nothing.refused).toBe(1);
    const stray = performGesture([{ row: A, column: HOURS, text: '1' }], 'edit', {
      rowId: idOf, lockedReason: 'Locked.', onEdit: () => ({ refusals: [{ rowId: 'zzz', columnId: 'hours', reason: 'Not mine.' }] }),
    });
    expect(stray).toMatchObject({ written: 1, refused: 0, groups: [] });
  });

  it('clears the cells that can be changed without a word for the others, unless none could be cleared', () => {
    const sent: string[] = [];
    const cleared = performGesture([{ row: A, column: HOURS, text: '' }, { row: C, column: HOURS, text: '' }, { row: A, column: ID, text: '' }], 'clear', {
      rowId: idOf, lockedReason: 'Locked.', onEdit: (batch) => void sent.push(...batch.edits.map((edit) => edit.rowId)),
    });
    expect(sent).toEqual(['a']);
    expect(cleared).toMatchObject({ written: 1, refused: 0 });
    const none = performGesture([{ row: C, column: HOURS, text: '' }, { row: A, column: ID, text: '' }], 'cut', { rowId: idOf, lockedReason: 'Locked.' });
    expect(none).toMatchObject({ written: 0, refused: 1, groups: [{ reason: 'This row is closed.', count: 1 }] });
  });
});
