// The batch creation of activities: summary, merge and verdict oracles ported from tests/Tst_Batch.bas, and the creation through the store.
import { beforeEach, describe, expect, it } from 'vitest';
import { buildDraft, createBatch, editDraft, editedDates, reviewDrafts, sortedReview } from '../../../src/application/work/batch';
import {
  alreadyOnText, createCaption, duplicateProblem, isToCreate, listCaption, mergeKeys, mergeMessage, nothingText, refusedBanner, removeCaption, summaryText,
  verdictOf, verdictOrder, type BatchNouns,
} from '../../../src/domain/work/batch';
import { trackerFixture, type TrackerFixture } from './support';

const NOUNS: BatchNouns = { line: ['PN Level', 'PN Levels'], type: ['Activity Type', 'Activity Types'], item: ['activity', 'activities'] };

describe('batch wizard texts (F-SCH-36, R-SCH-128, R-SCH-129)', () => {
  it('F-SCH-36 summarizes the cross of lines and types', () => {
    const text = (...args: [number, number, number, number, number, number?]): string => summaryText(args[0], args[1], args[2], args[3], args[4], args[5] ?? 0, NOUNS);
    expect(text(0, 3, 0, 0, 1)).toBe('No PN Level selected.');
    expect(text(4, 0, 0, 0, 1)).toBe('4 PN Levels selected: choose Activity Types next.');
    expect(text(1, 0, 0, 0, 1)).toBe('1 PN Level selected: choose Activity Types next.');
    expect(text(1, 0, 0, 0, 2)).toBe('1 PN Level selected, no Activity Type yet: add at least one from Available Activity Types.');
    expect(text(4, 3, 2, 0, 2)).toBe('4 PN Levels x 3 Activity Types = 12 activities: 10 to create, 2 already exist (not changed)');
    expect(text(1, 1, 1, 0, 2)).toBe('1 PN Level x 1 Activity Type = 1 activity: 0 to create, 1 already exists (not changed)');
    expect(text(4, 3, 0, 5, 2)).toBe('4 PN Levels x 3 Activity Types = 12 activities: 12 to create');
    expect(text(4, 3, 2, 1, 3, 3)).toBe('4 PN Levels x 3 Activity Types = 12 activities: 6 to create, 2 already exist (not changed), 3 removed, 1 refused');
    expect(createCaption(0, NOUNS)).toBe('Create Activities');
    expect(createCaption(1, NOUNS)).toBe('Create 1 Activity');
    expect(createCaption(3, NOUNS)).toBe('Create 3 Activities');
    expect([removeCaption(1), removeCaption(4)]).toEqual(['Remove', 'Remove 4 Rows']);
    expect([alreadyOnText(0, 4), alreadyOnText(2, 4)]).toEqual(['', '2 of 4']);
    expect([listCaption('Parts', 4, 4), listCaption('Parts', 2, 4)]).toEqual(['Parts (4)', 'Parts (2 of 4)']);
    expect(refusedBanner(2, NOUNS)).toBe('2 activities are refused: fix them with Edit... or remove them, then Create.');
    expect([nothingText(2, 2, NOUNS), nothingText(1, 2, NOUNS)]).toEqual(['Nothing to create: every activity already exists.', 'Nothing to create.']);
  });

  it('R-SCH-128 merges the drafts after Back / Next', () => {
    const first = mergeKeys(['T1|A', 'T1|B'], new Set(), new Set(), new Set());
    expect([first.plan.get('T1|A'), first.added]).toEqual(['add', 2]);
    expect(mergeMessage(first.added, first.dropped, first.keptEdits, NOUNS)).toBe('');
    const existing = new Set(['T1|A', 'T1|B', 'T1|C']);
    const edited = new Set(['T1|B']);
    const removed = new Set(['T1|C']);
    const more = mergeKeys(['T1|A', 'T1|B', 'T1|C', 'T2|A'], existing, edited, removed);
    expect([...more.plan.values()]).toEqual(['rebuild', 'keep', 'removed', 'add']);
    expect([more.added, more.dropped, more.keptEdits]).toEqual([1, 0, 1]);
    expect(mergeMessage(more.added, more.dropped, more.keptEdits, NOUNS)).toBe('1 activity added; your edits were kept.');
    const less = mergeKeys(['T1|B', 'T2|B'], existing, edited, removed);
    expect([less.plan.has('T1|A'), less.plan.has('T1|C'), less.dropped]).toEqual([false, false, 1]);
    expect(mergeMessage(less.added, less.dropped, less.keptEdits, NOUNS)).toBe('1 activity added, 1 removed; your edits were kept.');
    expect(mergeMessage(0, 0, 2, NOUNS)).toBe('Your edits were kept.');
    expect(mergeMessage(0, 2, 1, NOUNS)).toBe('2 activities removed; your edits were kept.');
  });

  it('R-SCH-129 gives a verdict: what exists wins, then a problem, then an edit', () => {
    expect([verdictOf(true, true, true), verdictOf(false, true, true), verdictOf(false, false, true), verdictOf(false, false, false)]).toEqual(['exists', 'refused', 'edited', 'new']);
    expect(['refused', 'new', 'edited', 'exists'].map((verdict) => verdictOrder(verdict as 'new'))).toEqual([0, 1, 2, 3]);
    expect([isToCreate('new'), isToCreate('edited'), isToCreate('exists'), isToCreate('refused')]).toEqual([true, true, false, false]);
    const seen = new Set<string>();
    expect(duplicateProblem(seen, 'P / PN - Type')).toBeNull();
    expect(duplicateProblem(seen, 'P / PN - Type')?.message).toBe('Duplicate in current batch: P / PN - Type');
  });
});

describe('batch creation (R-SCH-126..131)', () => {
  let f: TrackerFixture;
  beforeEach(async () => { f = await trackerFixture(); });
  const line = (rec: { id: string }) => ({ level: f.ctx().levels[1]!, id: rec.id });

  it('R-SCH-127, R-SCH-129, R-SCH-130, R-SCH-131 builds the drafts, reviews them and creates the new ones in one gesture', () => {
    const [a, b] = f.partTypes;
    f.ws.store.tx({ label: 'setup' }, (w) => { w.update('activityType', a!.id, { defaultLeadTime: 10 }); w.update('activityType', b!.id, { defaultLeadTime: null }); });
    const existing = f.activity({ transition: f.x1.id, type: a!.id });
    const types = [f.get('activityType', a!.id), f.get('activityType', b!.id)];
    const common = { end: '2027-06-30', comments: ' From the batch ' };
    const drafts = [f.x1, f.x2].flatMap((level) => types.map((type) => buildDraft(f.ctx(), line(level), type, common)));
    expect(drafts[0]!.leadTime).toBe(10);
    // An edited draft: a start typed with the end gives the lead time (R-SCH-130).
    drafts[3] = { ...drafts[3]!, start: '2027-06-10', edited: true };
    const reviews = reviewDrafts(f.services, drafts);
    expect(reviews.map((review) => review.verdict)).toEqual(['exists', 'new', 'new', 'edited']);
    expect(reviews[0]!.label).toBe(`P-100 / 0332417130 - ${a!.name}`);
    expect(sortedReview(reviews).map((review) => review.verdict)).toEqual(['new', 'new', 'edited', 'exists']);
    expect(reviews[3]!.dates?.lead).toBe(20);
    const result = createBatch(f.services, drafts);
    expect(result.ok && result.value.created.length).toBe(3);
    const made = f.ws.store.table('activity').all().filter((rec) => rec.id !== existing.id);
    expect(made.map((rec) => rec.forecastedCompletionDate)).toEqual(['2027-06-30', '2027-06-30', '2027-06-30']);
    expect(made.map((rec) => rec.comments)).toEqual(['From the batch', 'From the batch', 'From the batch']);
    const edited = made.find((rec) => rec.transition === f.x2.id && rec.type === b!.id)!;
    expect([edited.leadTime, edited.startDate]).toEqual([20, '2027-06-10']);
    // R-SCH-87 (Tst_Batch.TestNewDraft, "draft: the type's lead time"): the lead time of the type is copied (start = end - 10 days).
    const follows = made.find((rec) => rec.transition === f.x2.id && rec.type === a!.id)!;
    expect([follows.leadTime ?? null, follows.startDate]).toEqual([10, '2027-06-20']);
    f.ws.store.undo();
    expect(f.ws.store.table('activity').all().map((rec) => rec.id)).toEqual([existing.id]);
  });

  it('R-SCH-126, R-SCH-129 refuses a draft whose values do not read, and writes nothing', () => {
    const type = f.partTypes[0]!;
    const bad = { ...buildDraft(f.ctx(), line(f.x1), type, { start: '2027-07-01', end: '2027-06-30' }) };
    const good = buildDraft(f.ctx(), line(f.x2), type, {});
    const reviews = reviewDrafts(f.services, [bad, good, { ...good }]);
    expect(reviews.map((review) => [review.verdict, review.problem?.code])).toEqual([['refused', 'WORK_START_AFTER_END'], ['new', undefined], ['refused', 'WORK_BATCH_DUPLICATE']]);
    expect(reviewDrafts(f.services, [{ ...good, status: 'DONE-ISH' }])[0]!.problem?.message).toBe("Unknown status 'DONE-ISH'.");
    expect(reviewDrafts(f.services, [{ ...good, extra: { forecastedTotalCost: '-5' } }])[0]!.problem?.code).toBe('WORK_NOT_NEGATIVE');
    expect(createBatch(f.services, [bad, good]).ok).toBe(false);
    expect(f.ws.store.table('activity').all()).toHaveLength(0);
  });

  it('F-SCH-35, F-SCH-37, C-SCH-43 the three steps: lines, then types with how many lines already hold them, then the review where a row removed stays removed over Back / Next', () => {
    const [a, b] = f.partTypes;
    f.ws.store.tx({ label: 'setup' }, (w) => { w.update('activityType', a!.id, { taskTemplate: null }); w.update('activityType', b!.id, { taskTemplate: null }); });
    f.activity({ transition: f.x1.id, type: a!.id });
    const types = [f.get('activityType', a!.id), f.get('activityType', b!.id)];
    // Step 1: the lines. Step 2: each type says on how many of them it already is (C-SCH-43): "1 of 2", nothing when on none.
    const lines = [f.x1, f.x2];
    const onLines = (typeId: string): number => lines.filter((rec) => f.ws.store.table('activity').all().some((item) => item.transition === rec.id && item.type === typeId)).length;
    expect([alreadyOnText(onLines(a!.id), lines.length), alreadyOnText(onLines(b!.id), lines.length)]).toEqual(['1 of 2', '']);
    // Step 3: the review; a row is removed, then Back and Next with the same choices: it stays removed (R-SCH-128).
    const wanted = lines.flatMap((rec) => types.map((type) => ({ rec, type })));
    const keys = wanted.map((pair) => `${pair.rec.id}|${pair.type.id}`);
    const removed = new Set([keys[3]!]);
    const again = mergeKeys(keys, new Set(keys), new Set(), removed);
    expect(keys.map((key) => again.plan.get(key))).toEqual(['rebuild', 'rebuild', 'rebuild', 'removed']);
    const drafts = wanted.filter((pair) => again.plan.get(`${pair.rec.id}|${pair.type.id}`) !== 'removed').map((pair) => buildDraft(f.ctx(), line(pair.rec), pair.type, { end: '2027-09-30' }));
    const review = sortedReview(reviewDrafts(f.services, drafts));
    expect(review.map((row) => row.verdict).sort()).toEqual(['exists', 'new', 'new']);
    expect(summaryText(2, 2, 1, 0, 3, 1, NOUNS)).toBe('2 PN Levels x 2 Activity Types = 4 activities: 2 to create, 1 already exists (not changed), 1 removed');
    // Create: one gesture, one undo.
    const before = f.ws.store.table('activity').all().length;
    const done = createBatch(f.services, drafts);
    expect(done.ok && [done.value.created.length, done.value.skipped]).toEqual([2, 1]);
    f.ws.store.undo();
    expect(f.ws.store.table('activity').all().length).toBe(before);
  });

  it('R-SCH-130, F-SCH-37 (Sch_Batch.DraftDates, Tst_Batch.TestDraftDates) the review shows the dates as the creation will write them', async () => {
    const fx = await trackerFixture();
    const ctx = fx.ctx();
    const line = { level: ctx.levels.find((level) => level.key === 'TRANSITION')!, id: fx.x1.id };
    const type = fx.partTypes.find((candidate) => Number(candidate.defaultLeadTime) > 0) ?? fx.partTypes[0]!;
    const typeLead = Number(type.defaultLeadTime) || 0;
    // An end alone: the end shown, the start follows (end minus the lead time), the deadline is the end.
    const [endOnly] = reviewDrafts(fx.services, [buildDraft(ctx, line, type, { end: '2027-03-10' })]);
    expect(endOnly!.shown.end).toBe('2027-03-10');
    expect(endOnly!.shown.deadline).toBe('2027-03-10');
    expect(endOnly!.shown.lead).toBe(typeLead > 0 ? String(typeLead) : endOnly!.shown.typeLead);
    const expectedStart = new Date(Date.UTC(2027, 2, 10) - typeLead * 86400000).toISOString().slice(0, 10);
    expect(endOnly!.shown.start).toBe(expectedStart);
    // No date at all: nothing to show, the deadline is missing.
    const [blank] = reviewDrafts(fx.services, [buildDraft(ctx, line, type, {})]);
    expect([blank!.shown.start, blank!.shown.end, blank!.shown.deadline]).toEqual(['', '', null]);
    // A start and an end typed: the lead time they give is shown.
    const [both] = reviewDrafts(fx.services, [buildDraft(ctx, line, type, { start: '2027-03-01', end: '2027-03-10' })]);
    expect([both!.shown.start, both!.shown.end, both!.shown.lead]).toEqual(['2027-03-01', '2027-03-10', '9']);
    // A draft whose dates are refused shows them as typed.
    const [refused] = reviewDrafts(fx.services, [editDraft(buildDraft(ctx, line, type, {}), { start: '2027-04-01', end: '2027-03-10' })]);
    expect(refused!.verdict).toBe('refused');
    expect([refused!.shown.start, refused!.shown.end]).toEqual(['2027-04-01', '2027-03-10']);
  });

  it('R-SCH-130 (Sch_Batch.DraftShownTexts, PutEditedDates) the row editor opens on the resolved dates; a start it showed is not a start typed', async () => {
    const fx = await trackerFixture();
    const ctx = fx.ctx();
    const line = { level: ctx.levels.find((level) => level.key === 'TRANSITION')!, id: fx.x1.id };
    const type = fx.partTypes[0]!;
    const draft = buildDraft(ctx, line, type, { end: '2027-03-10' });
    const [review] = reviewDrafts(fx.services, [draft]);
    const shown = review!.shown;
    // Applied without a change: the start stays derived (not stored as typed), the end and the lead time as shown.
    const same = editedDates(shown, draft, { start: shown.start, end: shown.end, leadTime: shown.lead });
    expect(same).toEqual({ start: null, end: '2027-03-10', leadTime: shown.typeLead === '' ? shown.lead || null : shown.lead });
    const [again] = reviewDrafts(fx.services, [editDraft(draft, same)]);
    expect([again!.shown.start, again!.shown.end, again!.shown.lead]).toEqual([shown.start, shown.end, shown.lead]);
    // A start typed over the one shown is kept; a blank lead time is the one of the type again.
    const typed = editedDates(shown, draft, { start: '2027-03-01', end: shown.end, leadTime: '' });
    expect(typed.start).toBe('2027-03-01');
    expect(typed.leadTime).toBe(shown.typeLead === '' ? null : shown.typeLead);
  });
});
