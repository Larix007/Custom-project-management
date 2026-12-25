// PHASE-DELETE-LEAVES-UNSAVABLE-TASKS: on the generic pack, a phase deleted (restorable) leaves its tasks
// writable: the form keeps the link the task already holds, the store leaves it alone, and Restore brings
// the phase back with its tasks still under it.
import { describe, expect, it } from 'vitest';
import { deleteRecords, restoreDeleted, updateRecord } from '../../src/application/records/actions';
import { verifyConfiguration } from '../../src/domain/referentials/checks';
import { readDraft, refOptions } from '../../src/domain/records';
import { genericFixture } from '../application/work/support';

describe('a phase deleted on the generic pack', () => {
  it('PHASE-DELETE-LEAVES-UNSAVABLE-TASKS its tasks are still saved from their form; a new link to the deleted phase is refused; restored, it has its tasks again', async () => {
    const f = await genericFixture();
    const { store } = f.ws;
    const made = store.tx({ label: 'fixture' }, (w) => {
      const phase = w.insert('phase', { project: f.project.id, name: 'Études' });
      const other = w.insert('phase', { project: f.project.id, name: 'Travaux' });
      const task = w.insert('workItem', { project: f.project.id, title: 'Plans', phase: phase.id });
      const free = w.insert('workItem', { project: f.project.id, title: 'Devis', phase: other.id });
      return { phase: phase.id, task: task.id, free: free.id };
    });
    expect(deleteRecords(store, 'phase', [made.phase]).ok).toBe(true);
    const def = store.entityDef('workItem')!;
    const task = store.table('workItem').get(made.task)!;
    expect(task.phase).toBe(made.phase);
    const refs = (field: Parameters<typeof refOptions>[1]) => refOptions(store, field);
    // The form of the task, saved with another title: its phase is the one it holds, no longer offered.
    const reading = readDraft(def, { title: 'Plans revus', phase: made.phase }, { before: task, refs, lists: f.ws.lists });
    expect(reading.problems).toEqual([]);
    expect(updateRecord(store, 'workItem', made.task, reading.values).ok).toBe(true);
    expect(store.table('workItem').get(made.task)).toMatchObject({ title: 'Plans revus', phase: made.phase });
    // Another task cannot be put under the deleted phase.
    const moved = readDraft(def, { phase: made.phase }, { before: store.table('workItem').get(made.free)!, refs, lists: f.ws.lists });
    expect(moved.problems.map((problem) => problem.code)).toEqual(['ENTRY_REF_NONE']);
    // A deleted record still exists (R-CFG-35): Verify has nothing to say of the link, and Restore gives the phase its task back.
    expect(verifyConfiguration(store, f.ws.config.pack().entities, f.ws.lists, f.ws.config.pack().lists.map((list) => list.id)).issues.filter((issue) => issue.code === 'BROKEN_REFERENCE')).toEqual([]);
    expect(restoreDeleted(store, { entity: 'phase', id: made.phase }).ok).toBe(true);
    expect(store.table('workItem').find('phase', made.phase).map((rec) => rec.title)).toEqual(['Plans revus']);
  });
});
