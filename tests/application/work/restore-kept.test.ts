// Port of Tst_RestoreKept (V-353) and of the restoration cases of Tst_LevelChange: "Restore
// Deleted" of a project (or of a PN Level) that holds an activity a change of level KEPT with
// its past. It comes back where it was, its typed lines with it: the totals after the
// restoration are those before the deletion, to the cent. An activity no change of level
// kept, on the level its type left, stays deleted with its tasks (R-SCH-58, R-SCH-59).
//
// The example of the original: project P-100, PN Levels A and B; in December 2026 a type goes
// from PN Level to Project. Its activity XA on A (4 000 from 2026-11-01 to 2027-02-28, 1 000 a
// month) carries an ACTUAL of 1 000 in 2026-11 and its baseline: it is kept, closed, with its
// forecast of November (1 000); the project activity X takes the other 3 000.
import { beforeEach, describe, expect, it } from 'vitest';
import { applyRevision, startRevision } from '../../../src/application/budget-versions/revisions';
import { budgetContext } from '../../../src/application/budget/context';
import { saveEntry } from '../../../src/application/budget/entries';
import { projectForecast } from '../../../src/application/budget/forecast';
import { projectEntries } from '../../../src/application/budget/ledger';
import { refusalText } from '../../../src/application/i18n/i18n';
import { restoreDeleted } from '../../../src/application/records/actions';
import { changeTypeLevel } from '../../../src/application/work/level-change';
import type { Rec } from '../../../src/domain/model/records';
import { budgetFixture, M, type BudgetFixture } from '../budget/support';

let f: BudgetFixture;
let type: Rec;
beforeEach(async () => {
  f = await budgetFixture('2026-12-15');
  type = f.partTypes[0]!;
  f.ws.store.tx({ label: 'setup' }, (w) => w.update('activityType', type.id, { taskTemplate: null, predecessors: [] }));
});

const store = () => f.ws.store;
const activities = (): Rec[] => store().table('activity').all({ includeDeleted: true });
const onLine = (transition: string | null): Rec => activities().find((rec) => (rec.transition ?? null) === transition && rec.type === type.id)!;
const remove = (entity: string, id: string): void => { store().softDelete(entity, [id], { label: 'Delete' }); };
const cents = (amount: number): number => Math.round(amount * 100);

/** "forecast/actual/baseline" as the Budget shows them, in cents: the PN Level given, or the whole project. */
function totals(transition?: string): string {
  const ctx = budgetContext(f.services)!;
  const ofLine = (dims: Record<string, string>): boolean => {
    if (transition === undefined) return true;
    const item = dims['item'] ? store().table('activity').get(dims['item']) : undefined;
    return (item?.transition ?? dims['line'] ?? null) === transition;
  };
  const forecast = (projectForecast(f.services, f.project.id)?.entries ?? []).filter((entry) => ofLine(entry.dims)).reduce((sum, entry) => sum + entry.amount, 0);
  const typed = (scenario: string): number => projectEntries(ctx, f.project.id, { scenario }).filter((entry) => ofLine(entry.dims)).reduce((sum, entry) => sum + entry.amount, 0);
  return `${forecast}/${typed('ACTUAL')}/${typed('BASELINE')}`;
}

/** PN Level -> Project by the conversion itself: XA kept on A with its past, X on the project row. Returns XA. */
function fillMerged(): Rec {
  const xa = f.activity({ type: type.id, transition: f.x1.id, forecastedCompletionDate: '2027-02-28', leadTime: 119, forecastedTotalCost: cents(4000), spreadMode: 'EQUAL', budgetType: 'MANAGED', expenseCategory: 'TOOLING' });
  expect(saveEntry(f.services, f.step(M(2026, 11), '1000.00', { type: 'MANAGED', category: 'TOOLING', item: xa.id }), { today: '2026-12-15' } as never).kind).toBe('written');
  expect(startRevision(f.services, f.project.id, 'forecast').ok).toBe(true);
  expect(applyRevision(f.services, f.project.id, { approvedBy: 'Lee' }).ok).toBe(true);
  const result = changeTypeLevel(f.services, { typeId: type.id, newLevel: 'PROJECT', choice: 'convert' });
  expect(result.ok && [result.value.converted, result.value.created, result.value.kept]).toEqual([1, 1, 1]);
  return f.get('activity', xa.id);
}

/** The kept activity is living, closed, where it was, and its typed lines are still its own. */
function expectKeptInPlace(kept: Rec, transition: string | null): void {
  const now = f.get('activity', kept.id);
  expect([now._deletedOn ?? '', now.transition ?? null, now.status]).toEqual(['', transition, 'COMPLETED']);
  expect(String(now.comments).startsWith('Change of level (V-299): closed')).toBe(true);
  expect(f.entries().filter((rec) => rec.activity === kept.id && rec.entryType === 'ACTUAL').map((rec) => rec.amount)).toEqual([cents(1000)]);
}

describe('Tst_RestoreKept: restoring what a change of level kept with its past (R-SCH-58, R-SCH-59)', () => {
  it('R-SCH-58 the conversion keeps XA closed with its forecast of November, X takes the other 3 000', () => {
    const kept = fillMerged();
    expect([kept.status, kept.forecastedTotalCost, kept.forecastedCompletionDate]).toEqual(['COMPLETED', cents(1000), '2026-11-30']);
    expect(onLine(null).forecastedTotalCost).toBe(cents(3000));
    expect(totals().split('/').slice(0, 2)).toEqual([String(cents(4000)), String(cents(1000))]);
    expect(totals(f.x1.id).split('/').slice(0, 2)).toEqual([String(cents(1000)), String(cents(1000))]);
  });

  it('R-SCH-58 TestMergedProject: the project deleted then restored: its totals and those of A are those before the deletion', () => {
    const kept = fillMerged();
    const [before, beforeA] = [totals(), totals(f.x1.id)];
    remove('project', f.project.id);
    expect(totals()).toBe('0/0/0');
    const report = restoreDeleted(store(), { entity: 'project', id: f.project.id });
    expect([report.ok, report.stayed ?? []]).toEqual([true, []]);
    expectKeptInPlace(kept, f.x1.id);
    expect([totals(), totals(f.x1.id)]).toEqual([before, beforeA]);
  });

  it('R-SCH-58 TestPnLevelAlone: the PN Level A alone deleted then restored, X living meanwhile', () => {
    const kept = fillMerged();
    const [before, beforeA] = [totals(), totals(f.x1.id)];
    remove('transition', f.x1.id);
    expect(totals().split('/').slice(0, 2)).toEqual([String(cents(3000)), '0']);
    const report = restoreDeleted(store(), { entity: 'transition', id: f.x1.id });
    expect([report.ok, report.stayed ?? []]).toEqual([true, []]);
    expectKeptInPlace(kept, f.x1.id);
    expect([totals(), totals(f.x1.id)]).toEqual([before, beforeA]);
  });

  it('R-SCH-58 TestKeptAlone: the kept activity deleted alone is not refused for its level and comes back', () => {
    const kept = fillMerged();
    const [before, beforeA] = [totals(), totals(f.x1.id)];
    remove('activity', kept.id);
    expect(totals().split('/').slice(0, 2)).toEqual([String(cents(3000)), '0']);
    const report = restoreDeleted(store(), { entity: 'activity', id: kept.id });
    expect(report.refusal?.message ?? '').toBe('');
    expectKeptInPlace(kept, f.x1.id);
    expect([totals(), totals(f.x1.id)]).toEqual([before, beforeA]);
  });

  it('R-SCH-58 TestKeptDeletedBefore: deleted before its project, it stays deleted as any other row; it is not one of those the note names', () => {
    const kept = fillMerged();
    remove('activity', kept.id);
    const stamp = f.get('activity', kept.id)._deletedBatch;
    const before = totals();
    remove('project', f.project.id);
    const report = restoreDeleted(store(), { entity: 'project', id: f.project.id });
    expect([report.ok, report.stayed ?? []]).toEqual([true, []]);
    expect(f.get('project', f.project.id)._deletedOn ?? '').toBe('');
    expect([f.get('activity', kept.id)._deletedOn !== undefined, f.get('activity', kept.id)._deletedBatch]).toEqual([true, stamp]);
    expect(totals()).toBe(before);
  });

  it('R-SCH-59 TestOffLevelStays: an activity no change of level kept, on the level its type left, stays deleted with its tasks; the kept one beside it comes back', () => {
    const kept = fillMerged();
    // XB on B, never converted (an archive brought it back, a load): 500, an ACTUAL of 300.
    const tables = JSON.parse(JSON.stringify(store().exportTables())) as Record<string, Rec[]>;
    tables['activity']!.push({ ...f.get('activity', onLine(null).id), id: 'xb', transition: f.x2.id, forecastedTotalCost: cents(500), comments: null, forecastedCompletionDate: '2027-02-28', leadTime: 89 } as Rec);
    tables['task'] = [...(tables['task'] ?? []), { id: 'xb-task', _v: 1, activity: 'xb', title: 'Call', status: 'OPEN' } as Rec];
    store().load(tables, store().metaEntries());
    expect(saveEntry(f.services, f.step(M(2026, 12), '300.00', { type: 'MANAGED', category: 'TOOLING', item: 'xb' }), { today: '2026-12-15' } as never).kind).toBe('written');
    const withOff = totals();
    remove('activity', 'xb');
    const without = totals();
    expect(without).not.toBe(withOff);
    store().undo();
    expect(totals()).toBe(withOff);

    remove('project', f.project.id);
    const batch = f.get('activity', 'xb')._deletedBatch;
    const report = restoreDeleted(store(), { entity: 'project', id: f.project.id });
    expect(report.ok).toBe(true);
    // One stays deleted, named as the question of the original names it, with the stamp of the deletion; its task with it.
    expect(report.stayed).toEqual([{ entity: 'activity', id: 'xb', label: `P-100 / 0332417131 - ${String(type.name)}` }]);
    expect([f.get('activity', 'xb')._deletedOn !== undefined, f.get('activity', 'xb')._deletedBatch]).toEqual([true, batch]);
    expect(f.get('task', 'xb-task')._deletedOn).toBeTruthy();
    expectKeptInPlace(kept, f.x1.id);
    expect(totals()).toBe(without);
    // Asked for itself, it is refused with the sentence of the Tracker.
    expect(refusalText(f.ws.i18n, restoreDeleted(store(), { entity: 'activity', id: 'xb' }).refusal!)).toBe(`P-100 / 0332417131 - ${String(type.name)} cannot come back: its activity type is now a project step, `
      + 'and this activity is on PN Levels. Set the level of the type back first (Home > Data > Activity Types > Edit).');
    // One undo of the restoration puts the project back among the deleted.
    store().undo();
    expect(f.get('project', f.project.id)._deletedOn).toBeTruthy();
  });

  it('R-SCH-59 TestNoteErased: the note erased by hand makes it an ordinary activity on the wrong level: it stays deleted, its past out of the totals', () => {
    const kept = fillMerged();
    store().tx({ label: 'Edit' }, (w) => { w.update('activity', kept.id, { comments: 'Done' }); });
    remove('project', f.project.id);
    const report = restoreDeleted(store(), { entity: 'project', id: f.project.id });
    expect(report.stayed?.map((stay) => stay.id)).toEqual([kept.id]);
    expect(f.get('activity', kept.id)._deletedOn).toBeTruthy();
    expect(totals().split('/').slice(0, 2)).toEqual([String(cents(3000)), '0']);
  });

  it('R-SCH-58 TestSplitProject: Project -> PN Levels: the kept activity is on the project row and comes back with the project', () => {
    const projectType = store().table('activityType').all().find((rec) => rec.level === 'PROJECT')!;
    store().tx({ label: 'setup' }, (w) => w.update('activityType', projectType.id, { taskTemplate: null, predecessors: [] }));
    const x = f.activity({ type: projectType.id, forecastedCompletionDate: '2027-02-28', leadTime: 119, forecastedTotalCost: cents(4000), spreadMode: 'EQUAL', budgetType: 'MANAGED', expenseCategory: 'TOOLING' });
    expect(saveEntry(f.services, f.step(M(2026, 11), '1000.00', { type: 'MANAGED', category: 'TOOLING', item: x.id }), { today: '2026-12-15' } as never).kind).toBe('written');
    const result = changeTypeLevel(f.services, { typeId: projectType.id, newLevel: 'TRANSITION', choice: 'convert' });
    expect(result.ok && [result.value.converted, result.value.created, result.value.kept]).toEqual([1, 2, 1]);
    const copies = store().table('activity').all().filter((rec) => rec.type === projectType.id && (rec.transition ?? '') !== '');
    expect(copies.map((rec) => rec.forecastedTotalCost)).toEqual([cents(1500), cents(1500)]);
    const before = totals();
    expect(before.split('/').slice(0, 2)).toEqual([String(cents(4000)), String(cents(1000))]);
    remove('project', f.project.id);
    const report = restoreDeleted(store(), { entity: 'project', id: f.project.id });
    expect([report.ok, report.stayed ?? []]).toEqual([true, []]);
    const kept = f.get('activity', x.id);
    expect([kept._deletedOn ?? '', kept.transition ?? null, kept.status]).toEqual(['', null, 'COMPLETED']);
    expect(totals()).toBe(before);
  });
});
