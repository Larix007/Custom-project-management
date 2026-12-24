import { describe, expect, it } from 'vitest';
import { EMPTY_LAB, labBaseValue, labColumns, labKey, labUndo, labWrite, LAB_STATES, scramble } from '../../../../src/ui/views/records/grid-lab-data';

describe('the generated table of the grid workbench', () => {
  it('has as many columns as asked, with distinct ids, the numbered ones under bands of ten', () => {
    const columns = labColumns(200);
    expect(columns).toHaveLength(200);
    expect(new Set(columns.map((column) => column.id)).size).toBe(200);
    expect(columns.slice(0, 4).map((column) => column.id)).toEqual(['id', 'name', 'state', 'due']);
    expect(columns[0]!.locked).toBe(true);
    const bands = new Set(columns.filter((column) => column.band).map((column) => column.band));
    expect(bands.size).toBe(Math.ceil((200 - columns.filter((column) => !column.band).length) / 10));
    expect(labColumns(3).map((column) => column.id)).toEqual(['id', 'name', 'state']);
  });

  it('gives each cell a value of the kind of its column that only depends on where it is', () => {
    const columns = labColumns(40);
    for (const row of [0, 1, 49_999]) {
      columns.forEach((column, col) => {
        const value = labBaseValue(row, column, col);
        expect(labBaseValue(row, column, col)).toEqual(value);
        if (column.kind === 'money' || column.kind === 'integer' || column.kind === 'number' || column.kind === 'percent') expect(typeof value).toBe('number');
        if (column.kind === 'date') expect(value).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        if (column.kind === 'bool') expect(typeof value).toBe('boolean');
        if (column.id === 'state') expect(LAB_STATES).toContain(value);
      });
    }
    expect(labBaseValue(41, columns[0]!, 0)).toBe(42);
    expect(labBaseValue(41, columns[1]!, 1)).toBe('Item 00042');
    expect(scramble(3, 4)).toBe(scramble(3, 4));
    expect(scramble(3, 4)).not.toBe(scramble(4, 3));
  });

  it('keeps one history entry per gesture, whatever the number of cells, and takes a gesture back whole', () => {
    const paste = labWrite(EMPTY_LAB, 'paste', [
      { row: 0, columnId: 'qty', before: 5, after: 1 }, { row: 1, columnId: 'qty', before: 6, after: 2 }, { row: 2, columnId: 'qty', before: 7, after: 3 },
    ]);
    expect(paste.history).toHaveLength(1);
    expect(paste.values.get(labKey(1, 'qty'))).toBe(2);
    const typed = labWrite(paste, 'edit', [{ row: 1, columnId: 'qty', before: 2, after: 9 }]);
    expect(typed.history.map((gesture) => gesture.label)).toEqual(['paste', 'edit']);
    const back = labUndo(typed);
    expect(back.values.get(labKey(1, 'qty'))).toBe(2);
    const start = labUndo(back);
    expect([0, 1, 2].map((row) => start.values.get(labKey(row, 'qty')))).toEqual([5, 6, 7]);
    expect(start.history).toEqual([]);
    expect(labUndo(start)).toBe(start);
    // A gesture that changes nothing leaves no entry.
    expect(labWrite(EMPTY_LAB, 'nothing', [])).toBe(EMPTY_LAB);
    expect(EMPTY_LAB.values.size).toBe(0);
  });
});
