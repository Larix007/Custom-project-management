// The question of a deletion: what leaves with the record, in numbers, and where it comes back.
// The oracles are those of Tst_Deleted.TestQuestions (Dom_Deleted.CascadeText, DeleteProjectQuestion).
import { describe, expect, it } from 'vitest';
import { createI18n } from '../../../src/application/i18n/i18n';
import { deleteRecords } from '../../../src/application/records/actions';
import { cascadeText, deleteQuestion, nounOf, type DeleteSentences } from '../../../src/domain/records';
import { trackerPack } from '../../../src/packs/tracker';
import { SHELL_TEXTS } from '../../../src/ui/shell/texts';
import { genericFixture, trackerFixture } from '../work/support';

const schema = trackerPack.entities;
const impactOf = (levels: number, activities: number, tasks: number) => ({ counts: { project: 1, transition: levels, activity: activities, task: tasks }, hidden: {}, total: 1 + levels + activities + tasks });
const cascade = (levels: number, activities: number, tasks: number): string => cascadeText(impactOf(levels, activities, tasks), 'project', 1, schema);
const en = createI18n({ locale: 'en', labels: trackerPack.labels, extra: SHELL_TEXTS });
const project = schema.find((def) => def.key === 'project')!;
/** The sentences as the list chooses them: those of the pack for the entity, else those of the engine. */
function sentences(i18n: typeof en, entity: string, params: Record<string, unknown>, one: boolean, restorable = true): DeleteSentences {
  const own = (key: string): string | undefined => (i18n.has(`${key}.${entity}`) ? i18n.t(`${key}.${entity}`, params) : undefined);
  const after = restorable ? 'records.deleteRestorable' : 'records.deleteForGood';
  return {
    ask: one ? own('records.deleteOne') ?? i18n.t('records.deleteOne', params) : i18n.t('records.deleteMany', params),
    withCascade: own('records.deleteWith') ?? i18n.t('records.deleteWith', params), alone: own('records.deleteAlone'),
    after: own(after) ?? i18n.t(after), spaced: own('records.deleteWith') !== undefined,
  };
}
const question = (levels: number, activities: number, tasks: number): string => {
  const lines = cascade(levels, activities, tasks);
  return deleteQuestion(sentences(en, 'project', { item: nounOf(project.label), title: 'Alpha', key: 'P1', cascade: lines }, true), lines);
};

describe('what leaves with a deleted record (R-GAP-05, R-CFG-07, Tst_Deleted.TestQuestions)', () => {
  it('R-GAP-05: one line per kind that leaves, singular and plural, nothing for a kind without record', () => {
    expect(cascade(0, 0, 0)).toBe('');
    expect(cascade(1, 5, 2)).toBe('- 1 PN Level\n- 5 activities\n- 2 tasks');
    expect(nounOf('PN Levels')).toBe('PN Levels');
    expect(nounOf('Activities')).toBe('activities');
  });

  it('R-GAP-05 R-CFG-07: the question of the Tracker for a project — what is hidden, that nothing is erased, where it comes back', () => {
    expect(question(2, 0, 1)).toBe([
      "Delete the project 'P1'?", '',
      'It leaves every view and list, with:', '- 2 PN Levels', '- 1 task', '',
      'Nothing is erased: its budget, documents, quotes, purchase orders and baselines stay in the workbook, hidden with it. Setup > Restore Deleted... brings it back.',
    ].join('\n'));
    expect(question(0, 0, 0)).toContain("Delete the project 'P1'?\n\nIt leaves every view and list.\n\nNothing is erased:");
  });

  it('R-GAP-05: the counts are those of the real cascade — PN Levels, activities and tasks leave under one mark and come back together', async () => {
    const { ws, project: record, x1, activity } = await trackerFixture();
    const type = ws.store.table('activityType').all().find((item) => item.level !== 'PROJECT')!;
    const made = activity({ transition: x1.id, type: type.id });
    ws.store.tx({ label: 'Task' }, (w) => { w.insert('task', { activity: made.id, title: 'Call' }); });
    const impact = ws.store.deleteImpact('project', [record.id]);
    const levels = ws.store.table('transition').where((rec) => rec.project === record.id).length;
    expect(cascadeText(impact, 'project', 1, ws.store.schema())).toBe(`- ${levels} PN Levels\n- 1 activity\n- 1 task`);
    const done = deleteRecords(ws.store, 'project', [record.id]);
    expect(done.ok && done.value.done).toBe(1);
    expect(ws.store.table('task').all()).toHaveLength(0);
    const candidate = ws.store.restoreCandidates().find((item) => item.entity === 'project' && item.id === record.id)!;
    const report = ws.store.restore({ entity: 'project', id: candidate.id });
    expect(report.restored).toBe(1 + levels + 2);
    expect(ws.store.table('task').all()).toHaveLength(1);
  });

  it('R-GAP-05: another entity, and the generic pack, keep the sentences of the engine in the language of the user', async () => {
    const part = schema.find((def) => def.key === 'part')!;
    expect(deleteQuestion(sentences(en, 'part', { item: nounOf(part.label), title: 'A-1', cascade: '' }, true), ''))
      .toBe('Delete the part “A-1”?\nNothing is erased: Settings › Restore Deleted brings it back.');
    const { ws } = await genericFixture();
    const fr = createI18n({ locale: 'fr', labels: {}, extra: SHELL_TEXTS });
    const def = ws.store.entityDef('project')!;
    const text = deleteQuestion(sentences(fr, def.key, { items: nounOf(def.labelPlural), count: 3, cascade: '- 4 tâches' }, false), '- 4 tâches', ['Attention']);
    expect(text.split('\n').slice(1)).toEqual(['Supprimés en même temps :', '- 4 tâches', '', 'Attention', '', 'Rien n’est effacé : Réglages › Restaurer les éléments supprimés permet de tout ramener.']);
  });
});
