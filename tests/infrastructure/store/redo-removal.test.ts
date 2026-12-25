// Redo of a gesture that removes a parent with what hangs under it (architecture § 8 bis A: every gesture is
// undone AND redone - an archive, a reset, the demonstration removed), and the wording of a refused step
// in the language of the interface.
import { describe, expect, it } from 'vitest';
import { createI18n, refusalText } from '../../../src/application/i18n/i18n';
import { harness } from '../../support/store';

describe('redo of a hard removal - R-APP-23, F-MAN-55 (architecture § 8 bis A)', () => {
  it('R-APP-23 a gesture that removes a record with its children is redone after an undo: the children it removed are not "linked records"', () => {
    const h = harness();
    const project = h.project('P1');
    const task = h.store.tx({ label: 'Add task' }, (w) => w.insert('task', { project, name: 'Design' }).id);
    const type = h.store.tx({ label: 'Add type' }, (w) => w.insert('taskType', { code: 'DEV' }).id);
    h.store.tx({ label: 'Use type' }, (w) => { w.update('task', task, { type }); w.insert('note', { task, text: 'one' }); w.insert('note', { task, text: 'two' }); });
    // One gesture removes the type and everything that points to it: the task (purged) with its notes.
    h.store.tx({ label: 'Archive' }, (w) => { w.remove('task', task, { purge: true }); w.remove('taskType', type); });
    expect([h.store.table('task').count({ includeDeleted: true }), h.store.table('note').count(), h.store.table('taskType').count()]).toEqual([0, 0, 0]);
    expect(h.store.undo()).toMatchObject({ ok: true, gesture: { label: 'Archive' } });
    expect([h.store.table('task').count(), h.store.table('note').count(), h.store.table('taskType').count()]).toEqual([1, 2, 1]);
    expect(h.store.redo()).toMatchObject({ ok: true, gesture: { label: 'Archive' } });
    expect([h.store.table('task').count({ includeDeleted: true }), h.store.table('note').count(), h.store.table('taskType').count()]).toEqual([0, 0, 0]);
    expect(h.store.redoStack()).toEqual([]);
    // The whole cycle again: undone and redone as often as asked.
    expect(h.store.undo().ok).toBe(true);
    expect(h.store.redo().ok).toBe(true);
    expect(h.store.table('taskType').count()).toBe(0);
  });

  it('R-APP-24 a refused step is worded in the language of the interface: the sentence and what is wrong', () => {
    const h = harness();
    const id = h.project('P1');
    h.store.tx({ label: 'Rename' }, (w) => w.update('project', id, { name: 'Renamed' }));
    // Changed underneath by a write that is not in the history.
    h.store.tx({ label: 'Else', undoable: false }, (w) => w.update('project', id, { name: 'Something else' }));
    const undo = h.store.undo();
    if (undo.ok) throw new Error('the undo should be refused');
    expect(undo.refusal).toMatchObject({ code: 'UNDO_REFUSED', params: { problemKey: 'undo.problem.fieldChanged', field: 'Name', item: 'project' } });
    expect(undo.refusal.message).toBe('Undo Rename refused: the Name of this project has changed since.\n\nNothing was changed. This change has been taken off the Undo list.');
    expect(refusalText(createI18n({ locale: 'fr' }), undo.refusal))
      .toBe('Annulation de « Rename » refusée : « Name » de cet élément (project) a changé depuis.\n\nRien n’a été modifié. Ce geste a été retiré de la liste Annuler.');
    expect(refusalText(createI18n({ locale: 'en' }), undo.refusal)).toBe(undo.refusal.message);
  });

  it('a value out of its bounds is said in the language of the interface (INVALID_VALUE: below the minimum, above the maximum)', () => {
    const h = harness();
    const id = h.project('P1');
    const high = h.store.tryTx({ label: 'Progress' }, (w) => w.update('project', id, { progress: 150 }));
    const low = h.store.tryTx({ label: 'Progress' }, (w) => w.update('project', id, { progress: -1 }));
    if (high.ok || low.ok) throw new Error('out of bounds');
    expect(high.refusal.message).toBe('Progress: the value cannot be above 100.');
    expect(refusalText(createI18n({ locale: 'fr' }), high.refusal)).toBe('Progress : la valeur ne peut pas être supérieure à 100.');
    expect(refusalText(createI18n({ locale: 'fr' }), low.refusal)).toBe('Progress : la valeur ne peut pas être inférieure à 0.');
    expect(refusalText(createI18n({ locale: 'en' }), low.refusal)).toBe('Progress: the value cannot be below 0.');
  });

  it('a record still used is refused in the language of the interface (REFERENCED)', () => {
    const h = harness();
    const project = h.project('P1');
    const type = h.store.tx({ label: 'Add type' }, (w) => w.insert('taskType', { code: 'DEV' }).id);
    h.task(project, 'Design', { type });
    const refused = h.store.tryTx({ label: 'Remove type' }, (w) => w.remove('taskType', type));
    if (refused.ok) throw new Error('a type in use is not removed');
    expect(refused.refusal).toMatchObject({ code: 'REFERENCED', params: { count: 1, item: 'task type', users: 'task' } });
    expect(refused.refusal.message).toBe('This task type is still used by 1 task record: it cannot be removed.');
    const french = refusalText(createI18n({ locale: 'fr' }), refused.refusal);
    expect(french).toContain('est encore utilisé par 1 enregistrement');
    expect(french).not.toMatch(/still used|cannot be removed/);
  });
});
