import { describe, expect, it } from 'vitest';
import { createRecord } from '../../../src/application/records/actions';
import { writeCells } from '../../../src/application/records/cell-edits';
import { fixture } from '../../support/records';

function withProjects() {
  const fx = fixture();
  const ids: string[] = [];
  for (const [code, name] of [['P1', 'One'], ['P2', 'Two'], ['P3', 'Three']] as const) {
    const created = createRecord(fx.store, 'project', { code, name, progress: 10 });
    if (!created.ok) throw new Error(created.refusal.message);
    ids.push(created.value.id);
  }
  const read = (field: string): unknown[] => ids.map((id) => fx.store.table('project').get(id)?.[field]);
  return { ...fx, ids, read };
}

describe('the cells of one gesture of a grid', () => {
  it('writes every cell in ONE transaction: one history entry, one undo', () => {
    const { store, ids, read } = withProjects();
    const before = store.undoStack().length;
    const result = writeCells(store, 'project', [
      { id: ids[0]!, field: 'name', value: 'Uno' }, { id: ids[0]!, field: 'progress', value: 20 },
      { id: ids[1]!, field: 'progress', value: 30 }, { id: ids[2]!, field: 'progress', value: 40 },
    ], { label: 'Paste into Projects' });
    expect(result.ok && result.value).toMatchObject({ written: 4, refusals: [] });
    expect(result.ok && result.value.gestureId).toBeTruthy();
    expect(read('progress')).toEqual([20, 30, 40]);
    expect(store.undoStack().length).toBe(before + 1);
    expect(store.undoStack().filter((gesture) => gesture.label === 'Paste into Projects')).toHaveLength(1);
    store.undo();
    expect(read('progress')).toEqual([10, 10, 10]);
    expect(read('name')).toEqual(['One', 'Two', 'Three']);
  });

  // R-SMX-60: the cells the rules refuse are left out and named, the others are written.
  it('writes a paste of 1,000 cells as ONE gesture: one history entry, taken back by one undo (§ 8 bis B)', () => {
    // Given 500 projects
    const { store } = fixture();
    const ids: string[] = [];
    for (let index = 0; index < 500; index++) {
      const created = createRecord(store, 'project', { code: `P${index}`, name: `Project ${index}`, progress: 0 });
      if (!created.ok) throw new Error(created.refusal.message);
      ids.push(created.value.id);
    }
    const before = store.undoStack().length;
    // When a block of 2 columns x 500 rows is pasted
    const edits = ids.flatMap((id, index) => [{ id, field: 'name', value: `Pasted ${index}` }, { id, field: 'progress', value: index % 100 }]);
    const result = writeCells(store, 'project', edits, { label: 'Paste into Projects' });
    // Then the 1,000 cells are written under one entry
    expect(result.ok && result.value).toMatchObject({ written: 1000, refusals: [] });
    expect(store.undoStack().length).toBe(before + 1);
    expect(store.table('project').get(ids[499]!)).toMatchObject({ name: 'Pasted 499', progress: 99 });
    // and one undo takes all of them back, one redo writes them again
    expect(store.undo().ok).toBe(true);
    expect(store.table('project').get(ids[0]!)).toMatchObject({ name: 'Project 0', progress: 0 });
    expect(store.table('project').get(ids[499]!)).toMatchObject({ name: 'Project 499', progress: 0 });
    expect(store.redo().ok).toBe(true);
    expect(store.table('project').get(ids[250]!)).toMatchObject({ name: 'Pasted 250', progress: 50 });
  });

  it('leaves out the cells the kernel refuses, with the reason of each, and still writes the others as one gesture', () => {
    const { store, ids, read } = withProjects();
    const before = store.undoStack().length;
    const result = writeCells(store, 'project', [
      { id: ids[0]!, field: 'progress', value: 50 }, { id: ids[1]!, field: 'progress', value: 500 },
      { id: ids[1]!, field: 'name', value: 'Deux' }, { id: ids[2]!, field: 'name', value: '' },
    ]);
    if (!result.ok) throw new Error(result.refusal.message);
    expect(result.value.refusals.map((refused) => [refused.id, refused.field])).toEqual([[ids[1], 'progress'], [ids[2], 'name']]);
    for (const refused of result.value.refusals) expect(refused.refusal.message.length).toBeGreaterThan(0);
    expect(result.value.written).toBe(2);
    expect(read('progress')).toEqual([50, 10, 10]);
    expect(read('name')).toEqual(['One', 'Deux', 'Three']);
    expect(store.undoStack().length).toBe(before + 1);
  });

  it('records nothing in the history when every cell is refused', () => {
    const { store, ids, read } = withProjects();
    const before = store.undoStack().length;
    const result = writeCells(store, 'project', [{ id: ids[0]!, field: 'progress', value: -5 }, { id: ids[1]!, field: 'name', value: '' }]);
    expect(result.ok && result.value.written).toBe(0);
    expect(result.ok && result.value.refusals).toHaveLength(2);
    expect(result.ok && result.value.gestureId).toBeUndefined();
    expect(read('progress')).toEqual([10, 10, 10]);
    expect(store.undoStack().length).toBe(before);
  });

  it('refuses the cells of a record that is not there and writes the rest', () => {
    const { store, ids, read } = withProjects();
    const result = writeCells(store, 'project', [{ id: 'nope', field: 'name', value: 'x' }, { id: ids[0]!, field: 'name', value: 'Uno' }]);
    expect(result.ok && result.value.written).toBe(1);
    expect(result.ok && result.value.refusals.map((refused) => refused.id)).toEqual(['nope']);
    expect(read('name')[0]).toBe('Uno');
  });

  it('keeps the last value given for a cell named twice, and does nothing for no cell', () => {
    const { store, ids, read } = withProjects();
    const before = store.undoStack().length;
    expect(writeCells(store, 'project', [])).toEqual({ ok: true, value: { written: 0, refusals: [] } });
    expect(store.undoStack().length).toBe(before);
    const twice = writeCells(store, 'project', [{ id: ids[0]!, field: 'progress', value: 1 }, { id: ids[0]!, field: 'progress', value: 2 }]);
    expect(twice.ok && twice.value.written).toBe(1);
    expect(read('progress')[0]).toBe(2);
  });

  it('refuses an entity it does not know', () => {
    const { store } = withProjects();
    const result = writeCells(store, 'nothing', [{ id: 'a', field: 'b', value: 1 }]);
    expect(result.ok).toBe(false);
  });
});
