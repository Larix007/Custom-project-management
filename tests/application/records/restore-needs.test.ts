// A record never comes back on a deleted record it needs: the PN Level of a deleted part (Tracker
// Dat_Deleted.ParentProblem, CascadePartProblem), by the generic rule of the store - a required
// reference to a softly deleted table is restored first.
import { describe, expect, it } from 'vitest';
import { createI18n, refusalText } from '../../../src/application/i18n/i18n';
import { harness, ENTITIES } from '../../support/store';
import { trackerFixture } from '../work/support';

describe('restoring what needs a deleted record - R-DAT-41, R-APP-54, R-APP-55, R-IMP-91', () => {
  it('R-DAT-41 / R-APP-54 a PN Level whose part is deleted is refused: "Its part <pn> is deleted: restore the part <pn> first."', async () => {
    const fx = await trackerFixture();
    const { store } = fx.ws;
    const text = (refusal: Parameters<typeof refusalText>[1]) => refusalText(createI18n({ locale: 'en', labels: () => fx.ws.config.pack().labels }), refusal);
    const part = String(fx.x1.part);
    expect(store.softDelete('transition', [fx.x1.id], { label: 'Delete PN Level' }).ok).toBe(true);
    expect(store.softDelete('part', [part], { label: 'Delete Part' }).ok).toBe(true);
    const refused = store.restore({ entity: 'transition', id: fx.x1.id });
    expect(refused.ok).toBe(false);
    expect(refused.refusal).toMatchObject({ code: 'REFERENCE_DELETED', entity: 'transition' });
    expect(text(refused.refusal!)).toBe('Its part 0332417130 is deleted: restore the part 0332417130 first.');
    expect(store.table('transition').get(fx.x1.id)?._deletedOn).toBeDefined();
    // The part first, then the PN Level comes back.
    expect(store.restore({ entity: 'part', id: part }).ok).toBe(true);
    expect(store.restore({ entity: 'transition', id: fx.x1.id }).ok).toBe(true);
    expect(store.table('transition').get(fx.x1.id)?._deletedOn).toBeUndefined();
  });

  it('R-DAT-41 / R-APP-55 a project is refused when a PN Level coming back with it has a deleted part: the part first, nothing is restored', async () => {
    const fx = await trackerFixture();
    const { store } = fx.ws;
    const text = (refusal: Parameters<typeof refusalText>[1]) => refusalText(createI18n({ locale: 'en', labels: () => fx.ws.config.pack().labels }), refusal);
    const part = String(fx.x2.part);
    expect(store.softDelete('project', [fx.project.id], { label: 'Delete Project' }).ok).toBe(true);
    expect(store.softDelete('part', [part], { label: 'Delete Part' }).ok).toBe(true);
    const refused = store.restore({ entity: 'project', id: fx.project.id });
    expect(refused.refusal).toMatchObject({ code: 'CASCADE_REFERENCE_DELETED', entity: 'transition', id: fx.x2.id });
    expect(text(refused.refusal!)).toBe('The PN Level P-100 / 0332417131 comes back with it, and its part 0332417131 is deleted: restore the part 0332417131 first.');
    expect(store.table('project').get(fx.project.id)?._deletedOn).toBeDefined();
    expect(store.table('transition').count()).toBe(0);
    expect(store.restore({ entity: 'part', id: part }).ok).toBe(true);
    expect(store.restore({ entity: 'project', id: fx.project.id }).ok).toBe(true);
    expect(store.table('transition').count()).toBe(2);
  });

  it('the rule is the engine’s: any required reference to a softly deleted table, worded in English and in French', () => {
    const entities = ENTITIES.map((def) => def.key !== 'task' ? def : {
      ...def, fields: [...def.fields, { key: 'sponsor', label: 'Sponsor', kind: 'ref' as const, ref: 'project', required: true }],
    });
    const h = harness({ entities });
    const project = h.project('P1');
    const sponsor = h.project('P2');
    const task = h.store.tx({ label: 'Add task' }, (w) => w.insert('task', { project, name: 'Design', sponsor }).id);
    h.store.softDelete('task', [task], { label: 'Delete task' });
    h.store.softDelete('project', [sponsor], { label: 'Delete sponsor' });
    const refused = h.store.restore({ entity: 'task', id: task });
    expect(refused.refusal).toMatchObject({ code: 'REFERENCE_DELETED', message: 'Its project Project P2 is deleted: restore the project Project P2 first.' });
    expect(refusalText(createI18n({ locale: 'fr' }), refused.refusal!)).toBe('project Project P2 est supprimé, et cet élément (task) en a besoin : restaurez d’abord project Project P2.');
    // With its parent: the task comes back with the project, and its sponsor is still deleted.
    h.store.restore({ entity: 'project', id: sponsor });
    h.store.restore({ entity: 'task', id: task });
    h.store.softDelete('project', [project], { label: 'Delete project' });
    h.store.softDelete('project', [sponsor], { label: 'Delete sponsor' });
    expect(h.store.restore({ entity: 'project', id: project }).refusal).toMatchObject({
      code: 'CASCADE_REFERENCE_DELETED',
      message: 'The task Design comes back with it, and its project Project P2 is deleted: restore the project Project P2 first.',
    });
  });
});
