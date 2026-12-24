// Restructuring the breakdown: indent, outdent, move, add in place, the cells of mixed rows and the
// dependencies typed by WBS code. Each gesture is one history entry, undone as a whole.
import { describe, expect, it } from 'vitest';
import { bulkEdit, writeOutlineCells } from '../../../src/application/outline/cells';
import { outlineModel } from '../../../src/application/outline/context';
import { addRow, indentRows, moveRows, outdentRows, stepRow } from '../../../src/application/outline/gestures';
import { predecessorCodes, readPredecessors, successorsOf } from '../../../src/domain/outline/deps';
import { LINKS_COLUMN } from '../../../src/domain/outline/rows';
import { trackerFixture } from '../work/support';
import { outlineFixture, type Fixture } from './support';

const G = { label: 'test' };
const key = (f: Fixture, title: string): string => f.node(title).key;

async function three(): Promise<Fixture> {
  const f = await outlineFixture();
  for (const title of ['A', 'B', 'C']) f.task(title);
  return f;
}

describe('the gestures of the breakdown', () => {
  it('indents a row under the row above it and outdents it after its parent, each in one undoable gesture', async () => {
    const f = await three();
    const before = f.ws.store.undoStack().length;
    expect(indentRows(f.ws, f.project.id, [key(f, 'B')], G).ok).toBe(true);
    expect(f.rows()).toEqual(['1 A', '1.1 B', '2 C']);
    expect(indentRows(f.ws, f.project.id, [key(f, 'C')], G).ok).toBe(true);
    expect(indentRows(f.ws, f.project.id, [key(f, 'C')], G).ok).toBe(true);
    expect(f.rows()).toEqual(['1 A', '1.1 B', '1.1.1 C']);
    expect(f.ws.store.undoStack().length).toBe(before + 3);
    expect(outdentRows(f.ws, f.project.id, [key(f, 'C')], G).ok).toBe(true);
    expect(f.rows()).toEqual(['1 A', '1.1 B', '1.2 C']);
    expect(f.ws.store.undo().ok).toBe(true);
    expect(f.rows()).toEqual(['1 A', '1.1 B', '1.1.1 C']);
  });

  it('says why a row cannot be indented or outdented', async () => {
    const f = await three();
    expect(indentRows(f.ws, f.project.id, [key(f, 'A')], G)).toMatchObject({ ok: false, refusal: { code: 'OUTLINE_INDENT_FIRST' } });
    expect(outdentRows(f.ws, f.project.id, [key(f, 'A')], G)).toMatchObject({ ok: false, refusal: { code: 'OUTLINE_OUTDENT_TOP' } });
    expect(indentRows(f.ws, f.project.id, [], G)).toMatchObject({ ok: false, refusal: { code: 'OUTLINE_NOTHING' } });
  });

  it('indents several selected rows together, a selected child moving with its parent', async () => {
    const f = await three();
    f.task('B1', { parent: f.id('B') });
    expect(indentRows(f.ws, f.project.id, [key(f, 'B'), key(f, 'B1'), key(f, 'C')], G).ok).toBe(true);
    expect(f.rows()).toEqual(['1 A', '1.1 B', '1.1.1 B1', '1.2 C']);
    expect(f.ws.store.undo().ok).toBe(true);
    expect(f.rows()).toEqual(['1 A', '2 B', '2.1 B1', '3 C']);
  });

  it('outdent keeps the rows that followed where they were: the row becomes the next sibling of its parent', async () => {
    const f = await outlineFixture();
    const a = f.task('A');
    f.task('A1', { parent: a });
    f.task('A2', { parent: a });
    f.task('B');
    expect(outdentRows(f.ws, f.project.id, [key(f, 'A1')], G).ok).toBe(true);
    expect(f.rows()).toEqual(['1 A', '1.1 A2', '2 A1', '3 B']);
  });

  it('moves rows by a drop before, after or inside another row, never under themselves', async () => {
    const f = await three();
    expect(moveRows(f.ws, f.project.id, [key(f, 'C')], key(f, 'A'), 'before', G).ok).toBe(true);
    expect(f.rows()).toEqual(['1 C', '2 A', '3 B']);
    expect(moveRows(f.ws, f.project.id, [key(f, 'C')], key(f, 'B'), 'inside', G).ok).toBe(true);
    expect(f.rows()).toEqual(['1 A', '2 B', '2.1 C']);
    expect(moveRows(f.ws, f.project.id, [key(f, 'B')], key(f, 'C'), 'inside', G)).toMatchObject({ ok: false, refusal: { code: 'OUTLINE_INTO_SELF' } });
    expect(moveRows(f.ws, f.project.id, [key(f, 'A')], key(f, 'C'), 'after', G).ok).toBe(true);
    expect(f.rows()).toEqual(['1 B', '1.1 C', '1.2 A']);
    expect(stepRow(f.ws, f.project.id, key(f, 'A'), -1, G).ok).toBe(true);
    expect(f.rows()).toEqual(['1 B', '1.1 A', '1.2 C']);
  });

  it('a drop on a phase gives the task (and its sub-tasks) that phase; phases are reordered, not re-parented', async () => {
    const f = await outlineFixture();
    f.phase('Cadrage', 10);
    f.phase('Conception', 20);
    const a = f.task('A');
    f.task('A1', { parent: a });
    expect(moveRows(f.ws, f.project.id, [key(f, 'A')], key(f, 'Conception'), 'inside', G).ok).toBe(true);
    expect(f.rows()).toEqual(['1 Cadrage', '2 Conception', '2.1 A', '2.1.1 A1']);
    expect(f.ws.store.table('workItem').get(f.id('A1'))!.phase).toBe(f.id('Conception'));
    expect(moveRows(f.ws, f.project.id, [key(f, 'Conception')], key(f, 'Cadrage'), 'before', G).ok).toBe(true);
    expect(f.rows()).toEqual(['1 Conception', '1.1 A', '1.1.1 A1', '2 Cadrage']);
    expect(moveRows(f.ws, f.project.id, [key(f, 'Cadrage')], key(f, 'A'), 'inside', G)).toMatchObject({ ok: false, refusal: { code: 'OUTLINE_NOT_MOVABLE' } });
  });

  it('adds a row in place: last of the project, under a row, or right after one - one gesture each', async () => {
    const f = await three();
    const added = addRow(f.ws, f.project.id, 'D', {}, G);
    expect(added).toMatchObject({ ok: true, value: { created: { entity: 'workItem' } } });
    expect(addRow(f.ws, f.project.id, 'A1', { parentKey: key(f, 'A') }, G).ok).toBe(true);
    expect(addRow(f.ws, f.project.id, 'A bis', { afterKey: key(f, 'A') }, G).ok).toBe(true);
    expect(f.rows()).toEqual(['1 A', '1.1 A1', '2 A bis', '3 B', '4 C', '5 D']);
    expect(f.ws.store.undo().ok).toBe(true);
    expect(f.rows()).toEqual(['1 A', '1.1 A1', '2 B', '3 C', '4 D']);
  });

  it('F-MAN-64 on the Tracker a new activity needs its type: the form is asked for; a row under an activity is a task of its checklist', async () => {
    const f = await trackerFixture();
    const activity = f.activity({ type: f.projectTypes[0]!.id });
    const model = outlineModel(f.ws, f.project.id)!;
    const node = model.outline.nodes.find((candidate) => candidate.id === activity.id)!;
    expect(addRow(f.ws, f.project.id, 'x', {}, G)).toMatchObject({ ok: true, value: { form: { entity: 'activity', values: { project: f.project.id } } } });
    const added = addRow(f.ws, f.project.id, 'Call the supplier', { parentKey: node.key }, G);
    expect(added).toMatchObject({ ok: true, value: { created: { entity: 'task' } } });
    // A checklist is flat: no indent, no row under a task.
    const task = outlineModel(f.ws, f.project.id)!.outline.nodes.find((candidate) => candidate.title === 'Call the supplier')!;
    expect(indentRows(f.ws, f.project.id, [node.key], G)).toMatchObject({ ok: false, refusal: { code: 'OUTLINE_FLAT' } });
    expect(addRow(f.ws, f.project.id, 'y', { parentKey: task.key }, G)).toMatchObject({ ok: false, refusal: { code: 'OUTLINE_FLAT' } });
  });
});

describe('dependencies typed by WBS code', () => {
  it('reads codes into links and shows links as codes, whatever the order typed', async () => {
    const f = await three();
    f.task('A1', { parent: f.id('A') });
    const { ctx, outline } = f.model();
    expect(readPredecessors(ctx, outline, f.node('C'), '2; 1.1')).toEqual({ ok: true, value: [f.id('B'), f.id('A1')] });
    expect(writeOutlineCells(f.ws, f.project.id, [{ key: key(f, 'C'), column: LINKS_COLUMN, value: [f.id('B'), f.id('A1')] }], G)).toMatchObject({ ok: true, value: { written: 1 } });
    const after = f.model();
    expect(predecessorCodes(after.ctx, after.outline, f.node('C'))).toBe('1.1; 2');
    expect(successorsOf(after.ctx, after.outline, f.node('B')).map((node) => node.title)).toEqual(['C']);
    // The codes follow the tree: once B is moved under A, the same link reads 1.2.
    expect(indentRows(f.ws, f.project.id, [key(f, 'B')], G).ok).toBe(true);
    const moved = f.model();
    expect(predecessorCodes(moved.ctx, moved.outline, f.node('C'))).toBe('1.1; 1.2');
  });

  it('refuses an unknown code, a row waiting for itself, for its parent or its child, and a loop', async () => {
    const f = await three();
    f.task('A1', { parent: f.id('A') });
    const { ctx, outline } = f.model();
    expect(readPredecessors(ctx, outline, f.node('C'), '9')).toMatchObject({ ok: false, refusal: { code: 'OUTLINE_DEP_UNKNOWN', params: { code: '9' } } });
    expect(readPredecessors(ctx, outline, f.node('C'), '3')).toMatchObject({ ok: false, refusal: { code: 'OUTLINE_DEP_SELF' } });
    expect(readPredecessors(ctx, outline, f.node('A1'), '1')).toMatchObject({ ok: false, refusal: { code: 'OUTLINE_DEP_FAMILY' } });
    expect(readPredecessors(ctx, outline, f.node('A'), '1.1')).toMatchObject({ ok: false, refusal: { code: 'OUTLINE_DEP_FAMILY' } });
    f.ws.store.tx({ label: 'link' }, (w) => w.update('workItem', f.id('C'), { predecessors: [f.id('B')] }));
    const linked = f.model();
    expect(readPredecessors(linked.ctx, linked.outline, f.node('B'), '3')).toMatchObject({ ok: false, refusal: { code: 'OUTLINE_DEP_LOOP' } });
  });

  it('a paste of two rows that wait for each other writes the first and refuses the second, in one gesture', async () => {
    const f = await three();
    const before = f.ws.store.undoStack().length;
    const done = writeOutlineCells(f.ws, f.project.id, [
      { key: key(f, 'A'), column: LINKS_COLUMN, value: [f.id('B')] }, { key: key(f, 'B'), column: LINKS_COLUMN, value: [f.id('A')] },
    ], G);
    expect(done).toMatchObject({ ok: true, value: { written: 1, refusals: [{ key: key(f, 'B'), refusal: { code: 'OUTLINE_DEP_LOOP' } }] } });
    expect(f.ws.store.undoStack().length).toBe(before + 1);
  });
});

describe('the cells of the Tasks grid', () => {
  it('writes cells of rows of several entities as one gesture, and names the cells that mean nothing for a row', async () => {
    const f = await outlineFixture();
    f.phase('Cadrage', 10);
    f.task('A', { phase: f.id('Cadrage') });
    const before = f.ws.store.undoStack().length;
    const done = writeOutlineCells(f.ws, f.project.id, [
      { key: key(f, 'A'), column: 'title', value: 'Alpha' }, { key: key(f, 'Cadrage'), column: 'title', value: 'Lancement' },
      { key: key(f, 'Cadrage'), column: 'priority', value: 'HIGH' },
    ], G);
    expect(done).toMatchObject({ ok: true, value: { written: 2, refusals: [{ column: 'priority', refusal: { code: 'OUTLINE_NO_FIELD' } }] } });
    expect(f.rows()).toEqual(['1 Lancement', '1.1 Alpha']);
    expect(f.ws.store.undoStack().length).toBe(before + 1);
    expect(f.ws.store.undo().ok).toBe(true);
    expect(f.rows()).toEqual(['1 Cadrage', '1.1 A']);
  });

  it('refuses to type a value the breakdown computes, and changes a column of every selected row at once', async () => {
    const f = await three();
    f.task('A1', { parent: f.id('A'), due: '2027-03-01' });
    expect(writeOutlineCells(f.ws, f.project.id, [{ key: key(f, 'A'), column: 'due', value: '2027-09-09' }], G))
      .toMatchObject({ ok: true, value: { written: 0, refusals: [{ refusal: { code: 'OUTLINE_COMPUTED' } }] } });
    const done = bulkEdit(f.ws, f.project.id, [key(f, 'B'), key(f, 'C'), key(f, 'A1')], 'status', 'IN_PROGRESS', G);
    expect(done).toMatchObject({ ok: true, value: { written: 3, refusals: [] } });
    expect(['B', 'C', 'A1'].map((title) => f.ws.store.table('workItem').get(f.id(title))!.status)).toEqual(['IN_PROGRESS', 'IN_PROGRESS', 'IN_PROGRESS']);
    expect(f.ws.store.undo().ok).toBe(true);
    expect(f.ws.store.table('workItem').get(f.id('B'))!.status).toBe('TODO');
    expect(bulkEdit(f.ws, f.project.id, [], 'status', 'DONE', G)).toMatchObject({ ok: false, refusal: { code: 'OUTLINE_NOTHING' } });
  });

  it('F-MAN-64 on the Tracker the status and the date of a task of a checklist are typed under the columns of the activities', async () => {
    const f = await trackerFixture();
    const activity = f.activity({ type: f.projectTypes[0]!.id });
    f.ws.store.tx({ label: 'New Task' }, (w) => w.insert('task', { activity: activity.id, title: 'Call' }));
    const task = outlineModel(f.ws, f.project.id)!.outline.nodes.find((node) => node.title === 'Call')!;
    const done = writeOutlineCells(f.ws, f.project.id, [{ key: task.key, column: 'forecastedCompletionDate', value: '2027-04-02' }, { key: task.key, column: '_name', value: 'Call back' }], G);
    expect(done).toMatchObject({ ok: true, value: { written: 2, refusals: [] } });
    expect(f.get('task', task.id)).toMatchObject({ forecastDate: '2027-04-02', title: 'Call back' });
  });
});
