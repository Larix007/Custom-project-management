// Soft deletion and Restore Deleted as the archives meet them (inventory 08,
// Dom_Deleted): what a deleted project takes with it, what the list offers,
// what comes back together — on the Tracker pack, through the kernel that
// carries these rules for every pack.
import { describe, expect, it } from 'vitest';
import { archiveCandidates } from '../../../src/application/archive/export';
import { deleteRecords, restoreDeleted } from '../../../src/application/records/actions';
import { restoreChoices } from '../../../src/domain/records/restore';
import { trackerPack } from '../../../src/packs/tracker';
import { docFixture } from '../documents/support';

describe('soft deletion and Restore Deleted (Dom_Deleted)', () => {
  it('C-IMP-53: five tables keep their deleted rows, under Deleted On and Deleted By', () => {
    const soft = trackerPack.entities.filter((def) => def.removal === 'soft').map((def) => def.exportTable);
    expect(soft).toEqual(expect.arrayContaining(['tb_projects', 'tb_parts', 'tb_transition', 'tb_activities', 'tb_tasks']));
    for (const key of ['project', 'part', 'transition', 'activity', 'task']) {
      const columns = trackerPack.entities.find((def) => def.key === key)!.fields.map((field) => field.export?.column);
      expect(columns).toEqual(expect.arrayContaining(['Deleted On', 'Deleted By']));
    }
  });

  it('R-IMP-89: a deleted project takes its PN Levels, activities and tasks with it under ONE mark; the linked rows are hidden through it', async () => {
    const f = await docFixture('2026-11-23T14:05:09.000Z');
    const type = f.ws.store.table('activityType').all().find((item) => item.level !== 'PROJECT')!;
    const made = f.ws.store.tx({ label: 'fixture' }, (w) => {
      const activity = w.insert('activity', { project: f.project, transition: f.x1, type: type.id });
      const task = w.insert('task', { activity: activity.id, title: 'Call' });
      const doc = w.insert('externalRef', { type: 'ERF', number: 'ERF-1', project: f.project });
      const quote = w.insert('quote', { transition: f.x1, number: 'Q-1' });
      return { activity: activity.id, task: task.id, doc: doc.id, quote: quote.id };
    });
    expect(deleteRecords(f.ws.store, 'project', [f.project], { label: 'Delete' }).ok).toBe(true);
    const batch = f.get('project', f.project)._deletedBatch;
    expect(typeof batch).toBe('string');
    for (const [entity, id] of [['transition', f.x1], ['transition', f.x2], ['activity', made.activity], ['task', made.task]] as const) {
      expect([entity, f.get(entity, id)._deletedBatch, f.get(entity, id)._deletedBy]).toEqual([entity, batch, 'Ana']);
    }
    // The documents and the quotes carry no mark: they are out of sight with their parent.
    expect(f.get('externalRef', made.doc)._deletedOn ?? null).toBeNull();
    expect(f.ws.store.isHidden('externalRef', made.doc)).toBe(true);
    expect(f.ws.store.isHidden('quote', made.quote)).toBe(true);
    // A deleted project is a candidate of Archive Projects (R-IMP-81).
    expect(archiveCandidates(f.ws).map((item) => item.label)).toEqual(['P100 - Alpha (deleted on 2026-11-23 by Ana)']);
  });

  it('R-IMP-90 F-IMP-23 C-IMP-55: the list offers what was deleted and whose parent lives, newest first, "Project <title> (deleted … by …)"; nothing: "Nothing is deleted."', async () => {
    const f = await docFixture('2026-11-23T14:05:09.000Z');
    expect(f.ws.store.restoreCandidates()).toEqual([]);
    expect(f.ws.i18n.t('restore.nothing')).toBe('Nothing is deleted.');
    deleteRecords(f.ws.store, 'transition', [f.x2], { label: 'Delete' });
    f.setNow('2026-11-24T08:00:00.000Z');
    deleteRecords(f.ws.store, 'project', [f.project], { label: 'Delete' });
    const choices = restoreChoices(f.ws.store.restoreCandidates(), (key) => f.ws.store.entityDef(key));
    // The PN Level deleted before its project waits for it: only the project is offered.
    // The identity is the title of the record as the pack words it (the original said "P100 - Alpha").
    expect(choices.map((choice) => choice.label)).toEqual(['Project Alpha (deleted 2026-11-24 by Ana)']);
  });

  it('R-IMP-91: restoring brings back the element and what was deleted WITH it, not what was deleted before; a child of a deleted parent is refused', async () => {
    const f = await docFixture('2026-11-23T14:05:09.000Z');
    deleteRecords(f.ws.store, 'transition', [f.x2], { label: 'Delete' });
    f.setNow('2026-11-24T08:00:00.000Z');
    deleteRecords(f.ws.store, 'project', [f.project], { label: 'Delete' });
    expect(restoreDeleted(f.ws.store, { entity: 'transition', id: f.x1 }, { label: 'Restore Deleted' }).ok).toBe(false);
    expect(restoreDeleted(f.ws.store, { entity: 'project', id: f.project }, { label: 'Restore Deleted' }).ok).toBe(true);
    expect(f.ws.store.table('transition').all().map((rec) => rec.id)).toEqual([f.x1]);
    expect(f.get('transition', f.x2)._deletedOn).toBeTruthy();
    // Now that its project lives, the PN Level deleted before is offered, and comes back.
    expect(f.ws.store.restoreCandidates().map((candidate) => candidate.id)).toEqual([f.x2]);
    expect(restoreDeleted(f.ws.store, { entity: 'transition', id: f.x2 }, { label: 'Restore Deleted' }).ok).toBe(true);
    expect(restoreDeleted(f.ws.store, { entity: 'transition', id: f.x2 }, { label: 'Restore Deleted' }).ok).toBe(false);
  });
});
