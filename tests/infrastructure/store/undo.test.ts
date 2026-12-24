import { describe, expect, it } from 'vitest';
import { DEFAULT_UNDO_LIMIT, MAX_GESTURE_LABEL } from '../../../src/domain/data/undo';
import { harness } from '../../support/store';

const labels = (stack: { label: string }[]) => stack.map((g) => g.label);

describe('undo and redo by gesture — R-APP-20..27', () => {
  it('undoes a creation, a change and a removal, then redoes them', () => {
    const h = harness();
    const id = h.project('P1');
    h.store.tx({ label: 'Rename' }, (w) => w.update('project', id, { name: 'Renamed', budget: 500 }));
    const type = h.store.tx({ label: 'Add type' }, (w) => w.insert('taskType', { code: 'DEV' }).id);
    h.store.tx({ label: 'Remove type' }, (w) => w.remove('taskType', type));
    expect(labels(h.store.undoStack())).toEqual(['Add P1', 'Rename', 'Add type', 'Remove type']);

    expect(h.store.undo()).toMatchObject({ ok: true, gesture: { label: 'Remove type' } });
    expect(h.store.table('taskType').get(type)?.code).toBe('DEV');
    expect(h.store.undo()).toMatchObject({ ok: true, gesture: { label: 'Add type' } });
    expect(h.store.table('taskType').get(type)).toBeUndefined();
    h.store.undo();
    expect(h.store.table('project').get(id)).toMatchObject({ name: 'Project P1' });
    expect(h.store.table('project').get(id)?.budget).toBeUndefined();
    h.store.undo();
    expect(h.store.table('project').count({ includeDeleted: true })).toBe(0);
    expect(h.store.undoStack()).toEqual([]);
    expect(labels(h.store.redoStack())).toEqual(['Remove type', 'Add type', 'Rename', 'Add P1']);

    expect(h.store.redo()).toMatchObject({ ok: true, gesture: { label: 'Add P1' } });
    h.store.redo();
    expect(h.store.table('project').get(id)).toMatchObject({ name: 'Renamed', budget: 500 });
    h.store.redo();
    h.store.redo();
    expect(h.store.table('taskType').count()).toBe(0);
    expect(h.store.redoStack()).toEqual([]);
    expect(labels(h.store.undoStack())).toEqual(['Add P1', 'Rename', 'Add type', 'Remove type']);
  });

  it('undoes a whole gesture at once, however many records it wrote', () => {
    const h = harness();
    h.store.tx({ label: 'Create project' }, (w) => {
      const project = w.insert('project', { code: 'P1', name: 'One' });
      for (const name of ['A', 'B', 'C']) w.insert('task', { project: project.id, name });
    });
    expect(h.store.undoStack()).toHaveLength(1);
    h.store.undo();
    expect(h.store.table('project').count({ includeDeleted: true })).toBe(0);
    expect(h.store.table('task').count({ includeDeleted: true })).toBe(0);
    h.store.redo();
    expect(h.store.table('task').count()).toBe(3);
  });

  it('writes a new version and new stamps: an undo is a write', () => {
    const h = harness();
    const id = h.project('P1');
    h.store.tx({ label: 'Rename' }, (w) => w.update('project', id, { name: 'Renamed' }));
    h.setUser('sam');
    h.store.undo();
    const rec = h.store.table('project').get(id)!;
    expect(rec.name).toBe('Project P1');
    expect(rec._v).toBe(3);
    expect(rec.updatedBy).toBe('sam');
    expect(rec.updatedOn).toBe(h.now());
    expect(rec.createdBy).toBe('alex');
  });

  it('keeps every gesture by default', () => {
    expect(DEFAULT_UNDO_LIMIT).toBe(Number.POSITIVE_INFINITY);
    const h = harness();
    for (let i = 1; i <= 12; i++) h.project(`P${i}`);
    expect(h.store.undoStack()).toHaveLength(12);
  });

  it('keeps the 10 last gestures and drops the oldest when the history is capped at the depth of the Tracker', () => {
    // Adapted: the cap is no longer a pack option (R-APP-20 is replaced, § 8 bis A); a setting may still cap the history.
    const h = harness({ undoLimit: 10 });
    for (let i = 1; i <= 12; i++) h.project(`P${i}`);
    expect(labels(h.store.undoStack())).toEqual(Array.from({ length: 10 }, (_, i) => `Add P${i + 3}`));
    for (let i = 0; i < 10; i++) expect(h.store.undo().ok).toBe(true);
    expect(h.store.undo()).toMatchObject({ ok: false, removed: false, refusal: { code: 'NOTHING_TO_UNDO' } });
    expect(h.store.table('project').count()).toBe(2);
  });

  it('follows a changed limit', () => {
    const h = harness({ undoLimit: 3 });
    for (let i = 1; i <= 5; i++) h.project(`P${i}`);
    expect(labels(h.store.undoStack())).toEqual(['Add P3', 'Add P4', 'Add P5']);
    h.store.setUndoLimit(1);
    expect(labels(h.store.undoStack())).toEqual(['Add P5']);
    h.store.setUndoLimit(0);
    h.project('P6');
    expect(h.store.undoStack()).toEqual([]);
  });

  it('forgets what was undone as soon as a new gesture is made', () => {
    const h = harness();
    h.project('P1');
    h.project('P2');
    h.store.undo();
    expect(labels(h.store.redoStack())).toEqual(['Add P2']);
    h.project('P3');
    expect(h.store.redoStack()).toEqual([]);
    expect(h.store.redo()).toMatchObject({ ok: false, refusal: { code: 'NOTHING_TO_UNDO', message: 'Nothing to redo.' } });
  });

  it('says so when there is nothing to undo', () => {
    const h = harness();
    expect(h.store.undo()).toEqual({
      ok: false, removed: false, refusal: { code: 'NOTHING_TO_UNDO', message: 'Nothing to undo.' },
    });
  });
});

describe('refused undo — R-APP-24', () => {
  it('refuses when a field the gesture changed has changed since, and takes the gesture off the list', () => {
    const h = harness();
    const id = h.project('P1');
    h.store.tx({ label: 'Rename' }, (w) => w.update('project', id, { name: 'Mine' }));
    // Another change that is not on the list (an import, another session…).
    h.store.tx({ label: 'Import', undoable: false }, (w) => w.update('project', id, { name: 'Theirs' }));
    const before = h.store.table('project').get(id);
    const result = h.store.undo();
    expect(result).toMatchObject({ ok: false, removed: true, gesture: { label: 'Rename' } });
    expect(result.ok ? '' : result.refusal.code).toBe('UNDO_REFUSED');
    expect(result.ok ? '' : result.refusal.message).toBe(
      'Undo Rename refused: the Name of this project has changed since.\n\n' +
      'Nothing was changed. This change has been taken off the Undo list.',
    );
    expect(h.store.table('project').get(id)).toBe(before);
    expect(labels(h.store.undoStack())).toEqual(['Add P1']);
    expect(h.store.redoStack()).toEqual([]);
  });

  it('accepts when only other fields have changed, and keeps them', () => {
    const h = harness();
    const id = h.project('P1');
    h.store.tx({ label: 'Rename' }, (w) => w.update('project', id, { name: 'Mine' }));
    h.store.tx({ label: 'Import', undoable: false }, (w) => w.update('project', id, { status: 'ON_HOLD', budget: 900 }));
    expect(h.store.undo().ok).toBe(true);
    expect(h.store.table('project').get(id)).toMatchObject({ name: 'Project P1', status: 'ON_HOLD', budget: 900 });
    // Redo puts the name back and still keeps the other fields.
    expect(h.store.redo().ok).toBe(true);
    expect(h.store.table('project').get(id)).toMatchObject({ name: 'Mine', status: 'ON_HOLD', budget: 900 });
  });

  it('refuses when the record no longer exists', () => {
    const h = harness();
    const id = h.project('P1');
    h.store.tx({ label: 'Rename' }, (w) => w.update('project', id, { name: 'Mine' }));
    h.store.softDelete('project', [id], { label: 'Cleanup', undoable: false });
    const result = h.store.undo();
    expect(result.ok ? '' : result.refusal.message).toContain('Undo Rename refused: this project no longer exists.');
    const type = h.store.tx({ label: 'Add type' }, (w) => w.insert('taskType', { code: 'DEV' }).id);
    h.store.tx({ label: 'Label' }, (w) => w.update('taskType', type, { label: 'Dev' }));
    h.store.tx({ label: 'Purge', undoable: false }, (w) => w.remove('taskType', type));
    const gone = h.store.undo();
    expect(gone.ok ? '' : gone.refusal.message).toContain('this task type no longer exists');
  });

  it('refuses to remove a created record that has changed or is now linked', () => {
    const h = harness();
    const id = h.project('P1');
    h.store.tx({ label: 'Import', undoable: false }, (w) => w.update('project', id, { name: 'Edited' }));
    const changed = h.store.undo();
    expect(changed.ok ? '' : changed.refusal.message).toContain('Undo Add P1 refused: the project it created has changed since.');
    expect(h.store.table('project').get(id)?.name).toBe('Edited');

    const other = h.project('P2');
    h.store.tx({ label: 'Import', undoable: false }, (w) => {
      w.insert('task', { project: other, name: 'A' });
      w.insert('task', { project: other, name: 'B' });
    });
    const linked = h.store.undo();
    expect(linked.ok ? '' : linked.refusal.message).toContain(
      'Undo Add P2 refused: the project it created now has 2 linked record(s) (Tasks).',
    );
    expect(h.store.table('project').get(other)).toBeDefined();
    expect(h.store.undoStack()).toEqual([]);
  });

  it('refuses to bring back a removed record whose id is taken again', () => {
    const h = harness();
    h.store.tx({ label: 'Add CA' }, (w) => w.insert('country', { id: 'CA', name: 'Canada' }));
    h.store.tx({ label: 'Remove CA' }, (w) => w.remove('country', 'CA'));
    h.store.tx({ label: 'Import', undoable: false }, (w) => w.insert('country', { id: 'CA', name: 'California' }));
    const result = h.store.undo();
    expect(result.ok ? '' : result.refusal.message).toContain('Undo Remove CA refused: this Country exists again.');
    expect(h.store.table('country').get('CA')?.name).toBe('California');
  });

  it('refuses a redo the same way', () => {
    const h = harness();
    const id = h.project('P1');
    h.store.tx({ label: 'Rename' }, (w) => w.update('project', id, { name: 'Mine' }));
    h.store.undo();
    h.store.tx({ label: 'Import', undoable: false }, (w) => w.update('project', id, { name: 'Theirs' }));
    // A change outside the list that touches journaled data empties what could be redone.
    expect(h.store.redoStack()).toEqual([]);
    expect(h.store.redo().ok).toBe(false);
    expect(h.store.table('project').get(id)?.name).toBe('Theirs');
  });

  it('cuts the label of the gesture at 60 characters in the message', () => {
    const h = harness();
    const long = 'L'.repeat(80);
    const id = h.project('P1');
    h.store.tx({ label: long }, (w) => w.update('project', id, { name: 'Mine' }));
    h.store.tx({ label: 'Import', undoable: false }, (w) => w.update('project', id, { name: 'Theirs' }));
    const result = h.store.undo();
    expect(MAX_GESTURE_LABEL).toBe(60);
    expect(result.ok ? '' : result.refusal.message.startsWith(`Undo ${'L'.repeat(60)} refused:`)).toBe(true);
  });

  it('changes nothing in read-only mode and keeps the list', () => {
    const h = harness();
    const id = h.project('P1');
    h.store.setReadOnly('the workspace was written by a newer version');
    const result = h.store.undo();
    expect(result).toMatchObject({
      ok: false, removed: false,
      refusal: { code: 'READ_ONLY', message: 'Nothing can be undone: the workspace was written by a newer version' },
    });
    expect(h.store.table('project').get(id)).toBeDefined();
    expect(h.store.undoStack()).toHaveLength(1);
  });
});

describe('what enters the undo list — R-DAT-31, R-APP-26', () => {
  it('leaves out the tables that are not journaled', () => {
    const h = harness();
    h.store.tx({ label: 'Log only' }, (w) => w.insert('log', { text: 'opened' }));
    expect(h.store.undoStack()).toEqual([]);
    h.store.tx({ label: 'Both' }, (w) => {
      w.insert('log', { text: 'created' });
      w.insert('project', { code: 'P1', name: 'One' });
    });
    expect(labels(h.store.undoStack())).toEqual(['Both']);
    h.store.undo();
    expect(h.store.table('project').count()).toBe(0);
    expect(h.store.table('log').count()).toBe(2); // the log is never rewound
  });

  it('bypasses the list for a gesture that is not undoable', () => {
    const h = harness();
    h.project('P1');
    h.store.tx({ label: 'Setting', undoable: false }, (w) => w.insert('log', { text: 'x' }));
    expect(labels(h.store.undoStack())).toEqual(['Add P1']);
    h.store.tx({ label: 'Import', undoable: false }, (w) => w.insert('project', { code: 'P2', name: 'Two' }));
    expect(labels(h.store.undoStack())).toEqual(['Add P1']);
  });

  it('never empties the list: no gesture clears the history any more (archive, import, reset)', () => {
    // Adapted: `undoStack: 'clear'` is gone (§ 8 bis A). An irreversible gesture only stays out of the list
    // and closes the way back over it (what was undone before it can no longer be redone).
    const h = harness();
    h.project('P1');
    h.project('P2');
    h.store.undo();
    h.store.tx({ label: 'Erase attachment', undoable: false }, (w) => w.insert('person', { name: 'Sam' }));
    expect(labels(h.store.undoStack())).toEqual(['Add P1']);
    expect(h.store.redoStack()).toEqual([]);
  });

  it('keeps a deletion out of the list only when the gesture says so', () => {
    const h = harness();
    const id = h.project('P1');
    h.store.softDelete('project', [id], { label: 'Purge old data', undoable: false });
    expect(labels(h.store.undoStack())).toEqual(['Add P1']);
  });

  it('forgets everything on demand and on load', () => {
    const h = harness();
    h.project('P1');
    h.store.clearUndo();
    expect(h.store.undoStack()).toEqual([]);
    h.project('P2');
    h.store.load(h.store.exportTables());
    expect(h.store.undoStack()).toEqual([]);
  });

  it('ignores derived fields when it compares', () => {
    const h = harness();
    let suffix = 'v1';
    h.store.registerDerivation('projectLabel', (rec) => `${String(rec.name)} ${suffix}`);
    const id = h.project('P1');
    h.store.tx({ label: 'Rename' }, (w) => w.update('project', id, { name: 'Mine' }));
    suffix = 'v2';
    h.store.tx({ label: 'Recompute', undoable: false }, (w) => w.update('project', id, { status: 'X' }));
    expect(h.store.table('project').get(id)?.label).toBe('Mine v2');
    expect(h.store.undo().ok).toBe(true);
    expect(h.store.table('project').get(id)?.name).toBe('Project P1');
  });
});

describe('nothing Excel imposed — architecture § 8 bis A', () => {
  it('undoes a deletion with everything it took along, and redoes it', () => {
    const h = harness();
    const project = h.project('P1');
    const a = h.task(project, 'A');
    const b = h.task(project, 'B');
    const early = h.store.softDelete('task', [b], { label: 'Delete Task' });
    const report = h.store.softDelete('project', [project], { label: 'Delete Project' });
    expect(labels(h.store.undoStack()).slice(-2)).toEqual(['Delete Task', 'Delete Project']);
    expect(h.store.undo()).toMatchObject({ ok: true, gesture: { label: 'Delete Project' } });
    const back = h.store.table('project').get(project)!;
    expect(back._deletedOn).toBeUndefined();
    expect(back._deletedBatch).toBeUndefined();
    expect(h.store.table('task').all().map((t) => t.id)).toEqual([a]);
    // What was deleted before keeps its own mark, exactly as before the gesture.
    expect(h.store.table('task').get(b)?._deletedBatch).toBe(early.batchId);
    expect(h.store.redo().ok).toBe(true);
    expect(h.store.table('project').get(project)?._deletedBatch).toBe(report.batchId);
    expect(h.store.table('task').count()).toBe(0);
    // The batch can still be brought back by Restore Deleted.
    expect(h.store.restore(report.batchId)).toMatchObject({ ok: true, restored: 2 });
  });

  it('refuses to undo a deletion when a living record took the place', () => {
    const h = harness();
    h.store.tx({ label: 'Add template' }, (w) => w.insert('template', { name: 'Std' }));
    const gate = h.store.tx({ label: 'Add gate' }, (w) => w.insert('gate', { template: 'TPL-01', name: 'G1' }).id);
    h.store.softDelete('gate', [gate], { label: 'Delete Gate' });
    h.store.tx({ label: 'Import', undoable: false }, (w) => w.insert('gate', { template: 'TPL-01', name: 'g1' }));
    const result = h.store.undo();
    expect(result).toMatchObject({ ok: false, removed: true });
    expect(result.ok ? '' : result.refusal.message).toContain(
      "Undo Delete Gate refused: Template / Name 'TPL-01 / G1' is already used by another Gate.",
    );
    expect(h.store.table('gate').get(gate)?._deletedOn).toBeDefined();
    expect(h.store.table('gate').count()).toBe(1);
  });

  it('refuses to undo a deletion when the parent was deleted since', () => {
    const h = harness();
    const project = h.project('P2');
    const task = h.task(project, 'A');
    const report = h.store.softDelete('task', [task], { label: 'Delete Task' });
    h.store.softDelete('project', [project], { label: 'Cleanup', undoable: false });
    const result = h.store.undo();
    expect(result.ok ? '' : result.refusal.message).toContain('Undo Delete Task refused: the project of this task is deleted.');
    expect(h.store.table('task').get(task)?._deletedBatch).toBe(report.batchId);
  });

  it('refuses to undo a deletion that was already brought back another way', () => {
    const h = harness();
    const project = h.project('P3');
    const report = h.store.softDelete('project', [project], { label: 'Delete Project' });
    const history = h.store.exportHistory();
    h.store.restore(report.batchId);
    h.store.loadHistory(history); // as another session would see it
    const result = h.store.undo();
    expect(result.ok ? '' : result.refusal.message).toContain(
      'Undo Delete Project refused: this project has been deleted or restored since.',
    );
    expect(h.store.table('project').get(project)?._deletedOn).toBeUndefined();
  });

  it('says who made each gesture, when, and on how many records', () => {
    const h = harness();
    const project = h.project('P1');
    h.setUser('sam');
    h.store.tx({ label: 'Add tasks' }, (w) => {
      for (const name of ['A', 'B', 'C']) w.insert('task', { project, name });
    });
    const [first, second] = h.store.undoStack();
    expect(first).toMatchObject({ label: 'Add P1', by: 'alex', records: 1, at: '2026-01-01T12:00:00Z' });
    expect(second).toMatchObject({ label: 'Add tasks', by: 'sam', records: 3, at: h.now() });
    expect(typeof second!.id).toBe('string');
    expect(first!.id).not.toBe(second!.id);
  });

  it('goes back to a chosen point of the history', () => {
    const h = harness();
    for (const code of ['A', 'B', 'C', 'D']) h.project(code);
    const target = h.store.undoStack()[1]!; // Add B
    expect(h.store.undoTo(target.id!)).toMatchObject({ ok: true, gesture: { label: 'Add B' } });
    expect(h.store.table('project').all().map((p) => p.code)).toEqual(['A']);
    expect(labels(h.store.redoStack())).toEqual(['Add D', 'Add C', 'Add B']);
    expect(h.store.undoTo('unknown')).toMatchObject({
      ok: false, removed: false, refusal: { code: 'NOTHING_TO_UNDO', message: 'This change is no longer in the history.' },
    });
  });

  it('goes back to a point all or nothing: a gesture that no longer applies stops everything', () => {
    // Adapted: going back is now atomic (§ 8 bis A). It used to undo C, then stop at B and take B off the list.
    const h = harness();
    const a = h.project('A');
    const b = h.project('B');
    h.project('C');
    h.store.tx({ label: 'Outside change', undoable: false }, (w) => w.update('project', b, { name: 'Changed' }));
    const result = h.store.undoTo(h.store.undoStack()[0]!.id!);
    expect(result).toMatchObject({ ok: false, removed: false, gesture: { label: 'Add B' }, refusal: { code: 'UNDO_KEPT' } });
    expect(result.ok ? '' : result.refusal.message).toContain('Undo Add B refused: the project it created has changed since.');
    expect(h.store.table('project').all().map((p) => p.code)).toEqual(['A', 'B', 'C']);
    expect(labels(h.store.undoStack())).toEqual(['Add A', 'Add B', 'Add C']);
    expect(h.store.table('project').get(a)).toBeDefined();
  });

  it('keeps every gesture when the limit is lifted', () => {
    const h = harness({ undoLimit: Number.POSITIVE_INFINITY });
    for (let i = 1; i <= 40; i++) h.project(`P${i}`);
    expect(h.store.undoStack()).toHaveLength(40);
    h.store.setUndoLimit(Number.POSITIVE_INFINITY);
    h.project('P41');
    expect(h.store.undoStack()).toHaveLength(41);
  });

  it('hands the history out and takes it back: it survives a reload', () => {
    const h = harness();
    const id = h.project('P1');
    h.store.tx({ label: 'Rename' }, (w) => w.update('project', id, { name: 'Renamed' }));
    h.project('P2');
    h.store.undo();
    const stored = JSON.parse(JSON.stringify({ tables: h.store.exportTables(), history: h.store.exportHistory() }));
    const other = harness();
    other.store.load(stored.tables);
    expect(other.store.undoStack()).toEqual([]);
    other.store.loadHistory(stored.history);
    expect(labels(other.store.undoStack())).toEqual(['Add P1', 'Rename']);
    expect(labels(other.store.redoStack())).toEqual(['Add P2']);
    expect(other.store.undo()).toMatchObject({ ok: true, gesture: { label: 'Rename' } });
    expect(other.store.table('project').get(id)?.name).toBe('Project P1');
    other.store.redo();
    other.store.redo();
    expect(other.store.table('project').count()).toBe(2);
    // What cannot be read is left out, never guessed.
    other.store.loadHistory({ undo: [null, { gesture: {} }, { gesture: { label: 'x' }, changes: [{}] }] as never, redo: 'no' as never });
    expect(other.store.undoStack()).toEqual([]);
    other.store.loadHistory(undefined);
    expect(other.store.redoStack()).toEqual([]);
  });
});
