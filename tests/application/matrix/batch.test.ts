// The batch creation from the Schedule beyond the dates (inventory 03/04):
// the Forecasted Cost in common and the several-currencies refusal
// (R-SCH-126, Sch_Batch.DefaultsProblem), the captions and notes of Dom_Batch
// (R-SMX-94), a row edited in the review that keeps its values (F-SMX-41,
// R-SCH-128).
import { describe, expect, it } from 'vitest';
import { refusalText } from '../../../src/application/i18n/i18n';
import { amountCaption, batchAmount, batchLines, commonProblem, filterBatchLines, severalCurrencies } from '../../../src/application/matrix/batch';
import { MATRIX_TEXTS } from '../../../src/application/matrix/texts';
import { buildDraft, createBatch, editDraft, reviewDrafts } from '../../../src/application/work/batch';
import { mergeText, type MergeWords } from '../../../src/domain/matrix/batch';
import { fillTemplate } from '../../../src/domain/util/text';
import { mergeKeys } from '../../../src/domain/work/batch';
import { levelByKey } from '../../../src/domain/work/model';
import { labels } from '../../../src/packs/tracker/labels';
import { matrixFixture, type MatrixFixture } from './support';

const CAPTIONS = { forecastedTotalCost: 'Forecasted Cost' };

/** A second project in CAD with one PN Level. */
function otherCurrency(fx: MatrixFixture): string {
  return fx.ws.store.tx({ label: 'setup' }, (w) => {
    if (!w.table('currency').get('CAD')) w.insert('currency', { id: 'CAD', rate: '0.74' });
    const project = w.insert('project', { number: 'P-200', name: 'Beta', budgetCurrency: 'CAD' });
    return w.insert('transition', { project: project.id, part: fx.x1.part }).id;
  });
}

describe('the amount the activities of a batch share (R-SCH-126, R-SMX-94)', () => {
  it('R-SMX-94 "Forecasted Cost (USD)" when the PN Levels are in one currency; several: the cost is entered per row in Review', async () => {
    const fx = await matrixFixture();
    const ctx = fx.context('line');
    const one = batchAmount(ctx, [fx.x1.id, fx.x2.id])!;
    expect([one.field, one.codes, severalCurrencies(one), amountCaption(one)]).toEqual(['forecastedTotalCost', ['USD'], false, 'Forecasted Cost (USD)']);
    const cad = otherCurrency(fx);
    const two = batchAmount(fx.context('line'), [fx.x1.id, cad, fx.x2.id])!;
    expect([two.codes, severalCurrencies(two), amountCaption(two)]).toEqual([['USD', 'CAD'], true, 'Forecasted Cost']);
    expect(fillTemplate(labels['matrix.batch.amount.several']!, { codes: two.codes.join(', ') })).toBe('Several currencies (USD, CAD): enter the cost per row in Review.');
    expect(fillTemplate(labels['matrix.batch.amount.cleared']!, { codes: two.codes.join(', ') }))
      .toBe('The Forecasted Cost was cleared: the PN Levels are in several currencies (USD, CAD). Enter the cost per row in Review.');
    expect(batchAmount(fx.context('line'), [])!.codes).toEqual([]);
  });

  it('R-SCH-126 in order, the first value of step 2 that cannot make a draft is shown on its field (Sch_Batch.DefaultsProblem)', async () => {
    const fx = await matrixFixture();
    const cad = otherCurrency(fx);
    const ctx = fx.context('line');
    const same = [fx.x1.id, fx.x2.id];
    const said = (common: { start?: unknown; end?: unknown; completedOn?: unknown }, amount: unknown, rows = same): string => {
      const problem = commonProblem(ctx, common, amount, rows);
      return problem ? `${problem.key}: ${refusalText(fx.ws.i18n, problem.refusal)}` : '';
    };
    expect(said({}, '')).toBe('');
    expect(said({ start: '2027-03-01', end: '2027-04-01', completedOn: '2027-04-02' }, '1250.50')).toBe('');
    // The dates first: the start, the end, the two together, the completion.
    expect(said({ start: 'soon', end: 'later', completedOn: 'x' }, 'abc')).toBe('start: Start Date is not a valid date.');
    expect(said({ start: '2027-03-01', end: 'later', completedOn: 'x' }, 'abc')).toBe('end: Forecasted Completion Date is not a valid date.');
    expect(said({ start: '2027-07-01', end: '2027-06-30', completedOn: 'x' }, 'abc')).toBe('end: Start Date must be on or before the Forecasted Completion Date.');
    expect(said({ start: '2027-06-01', end: '2027-06-30', completedOn: 'x' }, 'abc')).toBe('completedOn: Completed On is not a valid date.');
    // Then the cost: a number, never below 0, and none when the PN Levels are in several currencies.
    expect(said({}, 'abc')).toBe('amount: Forecasted Cost must be numeric.');
    expect(said({}, '-5')).toBe('amount: Forecasted Cost cannot be negative.');
    expect(said({}, '100', [fx.x1.id, cad]))
      .toBe('amount: The selected parts belong to projects in USD, CAD: a Forecasted Cost cannot be in all of them. Leave it blank, or add the activities of each currency separately.');
    expect(said({}, '', [fx.x1.id, cad])).toBe('');
    expect(said({}, 'abc', [fx.x1.id, cad])).toBe('amount: Forecasted Cost must be numeric.');
    // The engine words the same refusals in both languages.
    for (const code of ['MX_BATCH_NOT_NUMBER', 'MX_BATCH_NEGATIVE', 'MX_BATCH_CURRENCIES']) expect(MATRIX_TEXTS.fr[`refusal.${code}`]).toBeTruthy();
  });

  it('R-SCH-126, R-SCH-127 the cost typed once is written to every new activity, as the form writes it; one gesture', async () => {
    const fx = await matrixFixture();
    const ctx = fx.context('line');
    const level = levelByKey(ctx.work, 'TRANSITION')!;
    const type = fx.partTypes[0]!;
    const drafts = [fx.x1, fx.x2].map((rec) => buildDraft(ctx.work, { level, id: rec.id }, type, { end: '2027-09-30', extra: { forecastedTotalCost: '1250.5' } }));
    const done = createBatch(fx.services, drafts, CAPTIONS);
    expect(done.ok && done.value.created.length).toBe(2);
    expect(fx.ws.store.table('activity').all().map((rec) => [rec.forecastedTotalCost, rec.forecastedCompletionDate])).toEqual([[125050, '2027-09-30'], [125050, '2027-09-30']]);
    fx.ws.store.undo();
    expect(fx.ws.store.table('activity').all()).toHaveLength(0);
    // A cost that does not read refuses its row by the name the wizard gives the field.
    const bad = reviewDrafts(fx.services, [{ ...drafts[0]!, extra: { forecastedTotalCost: 'abc' } }], CAPTIONS)[0]!;
    expect([bad.verdict, bad.problem?.message]).toEqual(['refused', 'Forecasted Cost must be numeric.']);
    expect(reviewDrafts(fx.services, [{ ...drafts[0]!, extra: { forecastedTotalCost: '-1' } }], CAPTIONS)[0]!.problem?.message).toBe('Forecasted Cost cannot be negative.');
    // No cost typed: none written.
    const none = reviewDrafts(fx.services, [buildDraft(ctx.work, { level, id: fx.x1.id }, type, { extra: { forecastedTotalCost: null } })], CAPTIONS)[0]!;
    expect('forecastedTotalCost' in none.values!).toBe(false);
  });
});

describe('a row edited in the review (F-SMX-41, R-SCH-128, R-SMX-94)', () => {
  const WORDS: MergeWords = {
    item: labels['matrix.batch.nouns.item']!, kept: MATRIX_TEXTS.en['matrix.batch.merge.kept']!, changed: MATRIX_TEXTS.en['matrix.batch.merge.changed']!,
    added: MATRIX_TEXTS.en['matrix.batch.merge.added']!, removed: MATRIX_TEXTS.en['matrix.batch.merge.removed']!, removedAlso: MATRIX_TEXTS.en['matrix.batch.merge.removedAlso']!,
  };

  it('R-SMX-94 what Back then Next changed is said only when edits were kept (Tst_Batch)', () => {
    expect(mergeText(2, 1, 0, WORDS)).toBe('');
    expect(mergeText(2, 1, 1, WORDS)).toBe('2 activities added, 1 removed; your edits were kept.');
    expect(mergeText(1, 0, 1, WORDS)).toBe('1 activity added; your edits were kept.');
    expect(mergeText(0, 1, 2, WORDS)).toBe('1 activity removed; your edits were kept.');
    expect(mergeText(0, 0, 1, WORDS)).toBe('Your edits were kept.');
    expect(fillTemplate(labels['matrix.batch.edited.many']!, { count: 2 })).toBe('2 activities edited in Review keep their values; the values here apply to the others.');
    expect(labels['matrix.batch.edited.one']).toBe('1 activity edited in Review keeps its values; the values here apply to the others.');
    expect(fillTemplate(labels['matrix.batch.refused.many']!, { count: 2 })).toBe('2 activities are refused: fix them with Edit... or remove them, then Create.');
    expect(labels['matrix.batch.refused.one']).toBe('1 activity is refused: fix it with Edit... or remove it, then Create.');
  });

  it('F-SMX-41, R-SCH-128 a refused row is fixed with Edit; edited, it reads "New (edited)" and keeps its values when the values of step 2 change', async () => {
    const fx = await matrixFixture();
    const cad = otherCurrency(fx);
    const ctx = fx.context('line');
    const level = levelByKey(ctx.work, 'TRANSITION')!;
    const type = fx.partTypes[0]!;
    const rows = [fx.x1.id, cad];
    const build = (common: Parameters<typeof buildDraft>[3]) => rows.map((id) => buildDraft(ctx.work, { level, id }, type, common));
    // Step 2 typed a start after the end for both; in Review the first row is edited: its own dates, its cost in its currency.
    let drafts = build({ start: '2027-07-01', end: '2027-06-30' });
    expect(reviewDrafts(fx.services, drafts, CAPTIONS).map((review) => review.verdict)).toEqual(['refused', 'refused']);
    const edits = new Map([[drafts[0]!.key, editDraft(drafts[0]!, { start: '2027-06-01', end: '2027-06-30', comments: 'Checked', extra: { forecastedTotalCost: '900' } })]]);
    // Back, the common values are corrected, Next: the edited draft is kept, the other one is built again.
    const keys = drafts.map((draft) => draft.key);
    const merged = mergeKeys(keys, new Set(keys), new Set(edits.keys()), new Set());
    expect(keys.map((key) => merged.plan.get(key))).toEqual(['keep', 'rebuild']);
    expect(mergeText(merged.added, merged.dropped, merged.keptEdits, WORDS)).toBe('Your edits were kept.');
    drafts = build({ end: '2027-12-15' }).map((draft) => edits.get(draft.key) ?? draft);
    const reviews = reviewDrafts(fx.services, drafts, CAPTIONS);
    expect(reviews.map((review) => review.verdict)).toEqual(['edited', 'new']);
    // The cost of the row reads in the currency of its own line.
    expect(amountCaption(batchAmount(ctx, [rows[0]!])!)).toBe('Forecasted Cost (USD)');
    expect(amountCaption(batchAmount(ctx, [rows[1]!])!)).toBe('Forecasted Cost (CAD)');
    const done = createBatch(fx.services, drafts, CAPTIONS);
    expect(done.ok && done.value.created.length).toBe(2);
    const made = fx.ws.store.table('activity').all().map((rec) => [rec.forecastedCompletionDate, rec.leadTime ?? null, rec.forecastedTotalCost ?? null, rec.comments ?? null]);
    // R-SCH-87: the row built from the common values takes the Default Lead Time of its type, copied, and a Forecasted
    // Cost of 0 (corrected with the closing lot: Sch_Activities.AddRowWith writes "t.SetValue r, COST_COLUMN, 0").
    expect(made).toEqual([['2027-06-30', 29, 90000, 'Checked'], ['2027-12-15', type.defaultLeadTime ?? null, 0, null]]);
  });
});

describe('step 1 of the batch: the lines offered (F-SCH-35)', () => {
  it('F-SCH-35 (Sch_BatchLists.TargetRows, Frm_BatchWizard) every living PN Level of every project, filtered by project and searched by project, part number or description', async () => {
    const fx = await matrixFixture();
    const other = otherCurrency(fx);
    const lines = batchLines(fx.context('line'));
    // The view shows P-100 only (scope "This project"): the batch still offers the PN Level of P-200.
    expect(fx.model('line').rows.map((row) => row.id)).toEqual([fx.x1.id, fx.x2.id]);
    expect(lines.map((line) => line.id)).toEqual([fx.x1.id, fx.x2.id, other]);
    expect(lines.map((line) => line.rootLabel)).toEqual(['P-100', 'P-100', 'P-200']);
    expect(lines[0]!.label).toBe('P-100 / 0332417130');
    // The Project filter, then Search: every word typed, in the texts of the PN Level, its project and its part.
    expect(filterBatchLines(lines, fx.project.id, '').map((line) => line.id)).toEqual([fx.x1.id, fx.x2.id]);
    expect(filterBatchLines(lines, '', 'housing').map((line) => line.id)).toEqual([fx.x2.id]);
    expect(filterBatchLines(lines, '', 'BETA 0332417130').map((line) => line.id)).toEqual([other]);
    expect(filterBatchLines(lines, fx.project.id, 'beta')).toEqual([]);
    // A deleted PN Level is not offered.
    fx.ws.store.softDelete('transition', [fx.x2.id], { label: 'delete' });
    expect(batchLines(fx.context('line')).map((line) => line.id)).toEqual([fx.x1.id, other]);
    expect(labels['matrix.batch.allRoots']).toBe('<All Projects>');
    expect(labels['matrix.batch.searchHelp']).toBe('Project, Part Number or description');
  });
});
