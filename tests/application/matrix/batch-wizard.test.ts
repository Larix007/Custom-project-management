// The batch creation of the Schedule as the wizard plays it (inventory 04, Tst_Batch, Frm_BatchWizard): the types it offers
// and its Stage filter (F-SCH-36), its summary at each step (R-SMX-94), what Back then Next forget (R-SCH-128), and
// what a refused creation says (F-SCH-37, Sch_Batch.SaveDrafts).
import { describe, expect, it } from 'vitest';
import { refusalText } from '../../../src/application/i18n/i18n';
import { batchStages, batchTypes, filterBatchTypes, NO_STAGE } from '../../../src/application/matrix/batch';
import { MATRIX_TEXTS } from '../../../src/application/matrix/texts';
import { buildDraft, createBatch, draftKey, refusedBatchText, reviewDrafts, type Draft } from '../../../src/application/work/batch';
import { batchSummary, batchToCreate, type BatchWords } from '../../../src/domain/matrix/batch';
import { fillTemplate } from '../../../src/domain/util/text';
import { mergeKeys, mergeMessage, stillRemoved } from '../../../src/domain/work/batch';
import { levelByKey } from '../../../src/domain/work/model';
import { labels } from '../../../src/packs/tracker/labels';
import { matrixFixture, type MatrixFixture } from './support';

const word = (key: string): string => labels[`matrix.batch.${key}`]!;
const WORDS: BatchWords = {
  line: word('nouns.line'), type: word('nouns.type'), item: word('nouns.item'), noLine: word('sum.noLine'), noType: word('sum.noType'), noTypeYet: word('sum.noTypeYet'),
  total: word('sum.total'), existsOne: word('sum.existsOne'), exists: word('sum.exists'), removed: word('sum.removed'), refused: word('sum.refused'),
};
const draftsOf = (fx: MatrixFixture, patch: Partial<Draft>, types = fx.partTypes): Draft[] => {
  const ctx = fx.context('line');
  const level = levelByKey(ctx.work, 'TRANSITION')!;
  return [fx.x1, fx.x2].flatMap((line) => types.map((type) => ({ ...buildDraft(ctx.work, { level, id: line.id }, type, {}), ...patch })));
};

describe('Add Parts Activities, the wizard (F-SCH-35..37)', () => {
  it('R-SMX-94, F-SCH-37 (Tst_Batch: SummaryText(4, 3, 2, 1, 3, 3)) the rows removed in Review are not created, and are said before the refused; the first step says what comes next', () => {
    expect(batchSummary({ lines: 4, types: 3, exists: 2, refused: 1, removed: 3, step: 3 }, WORDS))
      .toBe('4 PN Levels x 3 Activity Types = 12 activities: 6 to create, 2 already exist (not changed), 3 removed, 1 refused');
    expect(batchToCreate({ lines: 4, types: 3, exists: 2, refused: 1, removed: 3, step: 3 })).toBe(6);
    // What is refused is known in Review only.
    expect(batchSummary({ lines: 4, types: 3, exists: 0, refused: 5, step: 2 }, WORDS)).toBe('4 PN Levels x 3 Activity Types = 12 activities: 12 to create');
    expect(batchSummary({ lines: 4, types: 0, exists: 0, refused: 0, step: 1 }, WORDS)).toBe('4 PN Levels selected: choose Activity Types next.');
    expect(batchSummary({ lines: 1, types: 0, exists: 0, refused: 0, step: 2 }, WORDS)).toBe('1 PN Level selected, no Activity Type yet: add at least one from Available Activity Types.');
  });

  it('R-SCH-128 (Sch_Batch.MergeDrafts: KeepRemovedKeys stillRemoved) a row removed in Review stays removed while its pair stays selected; deselected then selected again, it comes back as a new draft', () => {
    const all = ['T1|A', 'T1|B'];
    const removed = new Set(['T1|A']);
    // Next with the same choices: still removed, and not told as "1 removed" by the new choice.
    const same = mergeKeys(all, new Set(all), new Set(['T1|B']), stillRemoved(removed, all));
    expect([same.plan.get('T1|A'), same.dropped, mergeMessage(same.added, same.dropped, same.keptEdits)]).toEqual(['removed', 0, 'Your edits were kept.']);
    // Next without the type A: the removal is forgotten with its pair.
    const forgotten = stillRemoved(removed, ['T1|B']);
    expect([...forgotten]).toEqual([]);
    expect(mergeKeys(all, new Set(['T1|B']), new Set(), forgotten).plan.get('T1|A')).toBe('add');
  });

  it('F-SCH-36 (Sch_BatchLists.OfferedTypeRows, StageChoices) the active part-level types are offered in the order of the catalogue, met or not on the sheet; the Stage filter and Search keep those asked for', async () => {
    const fx = await matrixFixture();
    const nre = fx.typeId('NRE');
    fx.ws.store.tx({ label: 'setup' }, (w) => { w.update('activityType', nre, { stage: null }); w.update('activityType', fx.typeId('DVP Approval'), { isActive: false }); });
    const ctx = fx.context('line');
    const types = batchTypes(ctx);
    const names = types.map((type) => type.name);
    expect(names).toContain('NRE');
    expect(names).not.toContain('DVP Approval');
    // No project step.
    const rootType = fx.ws.store.table('activityType').all().find((rec) => rec.level === 'PROJECT')!;
    expect(names).not.toContain(String(rootType.name));
    const { stages, none } = batchStages(ctx, types);
    expect(none).toBe(true);
    const catalogue = fx.ws.store.table('stage').all().map((rec) => rec.id);
    expect(stages.map((stage) => catalogue.indexOf(stage.id))).toEqual([...stages.map((stage) => catalogue.indexOf(stage.id))].sort((a, b) => a - b));
    expect(filterBatchTypes(types, NO_STAGE, '').map((type) => type.name)).toEqual(['NRE']);
    const first = stages[0]!;
    expect(filterBatchTypes(types, first.id, '').every((type) => type.stageName === first.name)).toBe(true);
    expect(filterBatchTypes(types, '', 'nre').map((type) => type.name)).toEqual(['NRE']);
    expect(filterBatchTypes(types, '', '')).toHaveLength(types.length);
    expect([word('allStages'), word('newType'), word('typeSearchHelp')]).toEqual(['<All Stages>', 'New Activity Type...', 'Activity Type, stage or default status']);
  });

  it('F-SCH-37 (Sch_Batch.SaveDrafts) a refused creation lists every reason of every row, up to 50, then how many more; nothing is written', async () => {
    const fx = await matrixFixture();
    const say = (refusal: Parameters<typeof refusalText>[1]): string => refusalText(fx.ws.i18n, refusal);
    const more = (count: number): string => fillTemplate(word('moreErrors'), { count });
    const two = createBatch(fx.services, draftsOf(fx, { status: 'DONE-ISH', extra: { forecastedTotalCost: 'abc' } }, fx.partTypes.slice(0, 1)), { forecastedTotalCost: 'Forecasted Cost' });
    if (two.ok) throw new Error('refused expected');
    const name = String(fx.partTypes[0]!.name);
    const text = refusedBatchText(two.refusal, say, more).split('\n');
    expect(text.slice(0, 2)).toEqual(['The activities cannot be created:', '']);
    // Both problems of both rows, each with its row.
    expect(text.slice(2)).toHaveLength(4);
    expect(text[2]!.startsWith('- P-100 / ') && text[2]!.includes(name) && text[2]!.includes("'DONE-ISH'")).toBe(true);
    expect(text[3]!.endsWith('Forecasted Cost must be numeric.')).toBe(true);
    const long = refusedBatchText(two.refusal, say, more, 3).split('\n');
    expect(long[long.length - 1]).toBe('- ... and 1 more validation errors.');
    expect(fx.ws.store.table('activity').all()).toHaveLength(0);
    // The verdict shows the first reason only.
    expect(reviewDrafts(fx.services, draftsOf(fx, { status: 'DONE-ISH', start: 'soon' }, fx.partTypes.slice(0, 1)))[0]).toMatchObject({ verdict: 'refused', problem: { code: 'WORK_STATUS_UNKNOWN' } });
  });

  it('F-SCH-37 (Dom_Batch.CreateCaption, NothingText) the button, the note of the creation and why nothing can be created', async () => {
    const fx = await matrixFixture();
    const plural = (key: string, count: number): string => fx.ws.i18n.t(`matrix.batch.${key}`, { count });
    expect([plural('create.none', 0), plural('create', 1), plural('create', 3)]).toEqual(['Create Activities', 'Create 1 Activity', 'Create 3 Activities']);
    expect(plural('done', 6)).toBe('6 activities created.');
    expect([word('allExist'), word('nothing')]).toEqual(['Nothing to create: every activity already exists.', 'Nothing to create.']);
    const [draft] = draftsOf(fx, {}, fx.partTypes.slice(0, 1));
    expect(createBatch(fx.services, [draft!]).ok).toBe(true);
    const again = createBatch(fx.services, [draft!]);
    expect(!again.ok && refusalText(fx.ws.i18n, again.refusal)).toBe('There are no activities left to create.');
    expect(draft!.key).toBe(draftKey(draft!.line, draft!.typeId));
    for (const locale of ['en', 'fr'] as const) for (const key of ['open', 'noTarget', 'newType', 'allStages', 'moreErrors', 'closeAsk']) expect(MATRIX_TEXTS[locale][`matrix.batch.${key}`]).toBeTruthy();
  });
});
