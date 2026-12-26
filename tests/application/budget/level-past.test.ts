// A change of level of a type on a Tracker workspace with a budget (V-299,
// Ref_LevelPast / Ref_LevelStage): the past stays on the old activities,
// closed; the present and the future go to the new ones; the totals of the
// forecast before and after are the same, to the cent.
import { beforeEach, describe, expect, it } from 'vitest';
import { saveEntry } from '../../../src/application/budget/entries';
import { projectForecast } from '../../../src/application/budget/forecast';
import { changeTypeLevel, levelImpact } from '../../../src/application/work/level-change';
import type { Rec } from '../../../src/domain/model/records';
import { budgetFixture, M, type BudgetFixture } from './support';

let f: BudgetFixture;
beforeEach(async () => { f = await budgetFixture('2027-03-15'); });

const living = (): Rec[] => f.ws.store.table('activity').all();
/** The forecast of the project by month ('' for what is not dated), in cents. */
function byMonth(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const entry of projectForecast(f.services, f.project.id)?.entries ?? []) out[entry.month ?? ''] = (out[entry.month ?? ''] ?? 0) + entry.amount;
  return out;
}
const total = (months: Record<string, number>): number => Object.values(months).reduce((a, b) => a + b, 0);
const pastOf = (months: Record<string, number>): Record<string, number> => Object.fromEntries(Object.entries(months).filter(([month]) => month !== '' && month < '2027-03'));
const partType = (): Rec => {
  const type = f.partTypes[0]!;
  f.ws.store.tx({ label: 'setup' }, (w) => w.update('activityType', type.id, { taskTemplate: null, predecessors: [] }));
  return type;
};

describe('change of level with a budget: the past stays on the old activities', () => {
  it('R-SCH-57 merge: each PN Level activity keeps its past months, Completed at the end of last month; the project activity takes the rest from the current month; totals unchanged', () => {
    const type = partType();
    const a1 = f.activity({ type: type.id, transition: f.x1.id, forecastedCompletionDate: '2027-06-30', leadTime: 180, forecastedTotalCost: 120000, spreadMode: 'EQUAL', comments: 'Own note' });
    const a2 = f.activity({ type: type.id, transition: f.x2.id, forecastedCompletionDate: '2027-06-30', leadTime: 180, forecastedTotalCost: 60000, spreadMode: 'EQUAL' });
    const before = byMonth();
    expect(total(before)).toBe(180000);
    expect(Object.keys(pastOf(before))).toEqual(['2027-01', '2027-02']);

    const result = changeTypeLevel(f.services, { typeId: type.id, newLevel: 'PROJECT', choice: 'convert' });
    expect(result.ok && [result.value.converted, result.value.created, result.value.kept, result.value.refused]).toEqual([2, 1, 2, []]);
    const after = byMonth();
    // The requester: the totals before and after stay the same, and the past months are untouched.
    expect(total(after)).toBe(180000);
    expect(pastOf(after)).toEqual(pastOf(before));

    const old1 = f.get('activity', a1.id);
    const old2 = f.get('activity', a2.id);
    const past1 = (before['2027-01']! + before['2027-02']!) * 2 / 3;
    expect([old1._deletedOn ?? '', old1.status, old1.completedOn, old1.forecastedCompletionDate, old1.leadTime]).toEqual(['', 'COMPLETED', '2027-02-28', '2027-02-28', 58]);
    expect(old1.forecastedTotalCost).toBe(past1);
    expect(Number(old1.forecastedTotalCost) + Number(old2.forecastedTotalCost)).toBe(total(pastOf(before)));
    // The note heads its comments: the amounts it keeps and where the rest went.
    expect(String(old1.comments).split('\n')[0]).toBe(`Change of level (V-299): closed, converted to the project activity; it keeps, in the totals, its forecast of the months before 2027-03 (${(past1 / 100).toFixed(2)}), its actual (`
      + '0.00) and its baseline shown (0.00); a baseline revision brings the project activity into the baseline.');
    expect(String(old1.comments).split('\n')[1]).toBe('Own note');

    const merged = living().find((rec) => (rec.transition ?? '') === '')!;
    expect(merged.forecastedTotalCost).toBe(180000 - total(pastOf(before)));
    // Its window starts at the current month, its forecast date kept: lead = 2027-06-30 - 2027-03-01.
    expect([merged.forecastedCompletionDate, merged.leadTime, merged.status]).toEqual(['2027-06-30', 121, 'OPEN']);
    expect(String(merged.comments)).toContain('Change of level (V-299): takes the forecast from 2027-03 of the PN Level activities 0332417130, 0332417131; their past (actual 0.00, baseline 0.00) stays on them.');
    expect(result.ok && result.value.lines[0]).toContain('2 closed with the past');
    expect(result.ok && result.value.lines[0]).toContain('The PN Level activities: 2 closed with the past (Completed at the end of last month unless already closed, their actual and baseline with them).');
    expect(result.ok && result.value.head).toContain('The baseline is not changed: take a baseline revision to bring the new activities in.');

    // R-SCH-58: the activities kept are known again: a later Save of the type does not offer them as left over.
    const again = levelImpact(f.services, type.id, 'PROJECT');
    expect(again.ok && [again.value.itemCount, again.value.needsQuestion]).toEqual([0, false]);
    // Reopened by hand, one is an activity left on the other level again.
    f.ws.store.tx({ label: 'reopen' }, (w) => { w.update('activity', a1.id, { status: 'OPEN', completedOn: null }); });
    const reopened = levelImpact(f.services, type.id, 'PROJECT');
    expect(reopened.ok && reopened.value.itemCount).toBe(1);

    // One undo brings everything back, the level of the type included.
    f.ws.store.undo();
    f.ws.store.undo();
    expect(f.get('activity', a1.id)).toMatchObject({ status: 'OPEN', forecastedTotalCost: 120000, forecastedCompletionDate: '2027-06-30', leadTime: 180, comments: 'Own note' });
    expect(byMonth()).toEqual(before);
  });

  it('R-SCH-57 split: the project activity is cut; without a past it is deleted and all its cost goes to the PN Levels in equal parts', () => {
    const type = f.ws.store.table('activityType').all().find((rec) => rec.level === 'PROJECT')!;
    f.ws.store.tx({ label: 'setup' }, (w) => w.update('activityType', type.id, { taskTemplate: null, predecessors: [] }));
    const source = f.activity({ type: type.id, forecastedCompletionDate: '2027-06-30', leadTime: 180, forecastedTotalCost: 100000, spreadMode: 'EQUAL' });
    const before = byMonth();
    const result = changeTypeLevel(f.services, { typeId: type.id, newLevel: 'TRANSITION', choice: 'convert' });
    expect(result.ok && [result.value.converted, result.value.created, result.value.kept]).toEqual([1, 2, 1]);
    const after = byMonth();
    expect(total(after)).toBe(100000);
    expect(pastOf(after)).toEqual(pastOf(before));
    const kept = f.get('activity', source.id);
    const past = total(pastOf(before));
    expect([kept.status, kept.forecastedTotalCost, kept.forecastedCompletionDate]).toEqual(['COMPLETED', past, '2027-02-28']);
    const copies = living().filter((rec) => (rec.transition ?? '') !== '');
    const parts = copies.map((rec) => Number(rec.forecastedTotalCost));
    expect(parts.reduce((a, b) => a + b, 0)).toBe(100000 - past);
    expect(Math.abs(parts[0]! - parts[1]!)).toBeLessThanOrEqual(1);
    expect(copies.map((rec) => [rec.forecastedCompletionDate, rec.leadTime])).toEqual([['2027-06-30', 121], ['2027-06-30', 121]]);
    expect(String(copies[0]!.comments)).toBe('Change of level (V-299): takes the forecast from 2027-03 of the project activity; its past (actual 0.00, baseline 0.00) stays on it.');
    expect(result.ok && result.value.lines[0]).toContain('The project activity keeps its past, closed (Completed at the end of last month unless already closed, its actual and baseline with it).');

    // All in the future: no past, the old one is deleted the same day and the whole cost is converted.
    f.ws.store.undo();
    f.ws.store.tx({ label: 'later' }, (w) => { w.update('activity', source.id, { forecastedCompletionDate: '2027-12-31', leadTime: 30 }); });
    const future = changeTypeLevel(f.services, { typeId: type.id, newLevel: 'TRANSITION', choice: 'convert' });
    expect(future.ok && [future.value.converted, future.value.kept]).toEqual([1, 0]);
    expect(f.get('activity', source.id)._deletedOn).toBeTruthy();
    expect(total(byMonth())).toBe(100000);
    expect(future.ok && future.value.lines[0]).toContain('. The project activity is deleted.');
  });

  it('R-SCH-57 an old activity with a typed actual is kept even without a forecast in the past; its actual stays in the totals', () => {
    const type = partType();
    const a1 = f.activity({ type: type.id, transition: f.x1.id, forecastedCompletionDate: '2027-12-31', leadTime: 30, forecastedTotalCost: 40000, spreadMode: 'EQUAL', budgetType: 'MANAGED', expenseCategory: 'TOOLING' });
    const typed = saveEntry(f.services, f.step(M(2027, 2), '250.00', { type: 'MANAGED', category: 'TOOLING', item: a1.id }), { today: '2027-03-15' } as never);
    expect(typed.kind).toBe('written');
    const result = changeTypeLevel(f.services, { typeId: type.id, newLevel: 'PROJECT', choice: 'convert' });
    expect(result.ok && [result.value.converted, result.value.kept]).toEqual([1, 1]);
    const kept = f.get('activity', a1.id);
    // Nothing of its forecast is past: nothing is cut off its cost... all is converted, and it is closed with its actual.
    expect([kept._deletedOn ?? '', kept.status, kept.forecastedTotalCost]).toEqual(['', 'COMPLETED', 0]);
    expect(String(kept.comments)).toContain('its actual (250.00)');
    expect(f.entries().filter((rec) => rec.activity === a1.id && rec.entryType === 'ACTUAL')).toHaveLength(1);
    const merged = living().find((rec) => (rec.transition ?? '') === '')!;
    expect(merged.forecastedTotalCost).toBe(40000);
    expect(String(merged.comments)).toContain('its past (actual 250.00, baseline 0.00) stays on it.');
  });

  it('R-SCH-57 a project is refused when the activity in place would change its past months, or when a window cannot be cut (a lead time that is a text)', () => {
    const type = partType();
    f.activity({ type: type.id, transition: f.x1.id, forecastedCompletionDate: '2027-06-30', leadTime: 180, forecastedTotalCost: 120000, spreadMode: 'EQUAL' });
    // The project activity already there (left by an earlier change of level) has a forecast of its own in January and February.
    const holder = 'holder-1';
    const tables = JSON.parse(JSON.stringify(f.ws.store.exportTables())) as Record<string, Rec[]>;
    const model = tables['activity']![0]!;
    tables['activity']!.push({ ...model, id: holder, transition: null, forecastedCompletionDate: '2027-04-30', leadTime: 119, forecastedTotalCost: 40000 } as Rec);
    f.ws.store.load(tables, f.ws.store.metaEntries());
    const impact = levelImpact(f.services, type.id, 'PROJECT');
    expect(impact.ok && impact.value.projects[0]!.refusal).toMatch(/^the activity of this type on the project row already has a forecast of [\d,.]+ in the months before 2027-03: a part added to it would be spread over its window and change those months, while the past must stay as it is$/);
    const refused = changeTypeLevel(f.services, { typeId: type.id, newLevel: 'PROJECT', choice: 'convert' });
    expect(refused.ok && [refused.value.converted, refused.value.refused.length]).toEqual([0, 1]);
    f.ws.store.undo();
    // Its window moved to the future: nothing of it is past, but the old one has a lead time that is a text.
    f.ws.store.tx({ label: 'later' }, (w) => { w.update('activity', holder, { forecastedCompletionDate: '2027-12-31', leadTime: 30 }); });
    const old = living().find((rec) => rec.transition === f.x1.id)!;
    f.ws.store.tx({ label: 'default lead' }, (w) => { w.update('activityType', type.id, { defaultLeadTime: 180 }); });
    // A lead time that is a text comes from data written outside the application (an old workbook): it is kept as it is.
    const outside = JSON.parse(JSON.stringify(f.ws.store.exportTables())) as Record<string, Rec[]>;
    outside['activity']!.find((rec) => rec.id === old.id)!.leadTime = 'after Gate B';
    f.ws.store.load(outside, f.ws.store.metaEntries());
    const blocked = levelImpact(f.services, type.id, 'PROJECT');
    expect(blocked.ok && blocked.value.projects[0]!.refusal).toMatch(/^the activity of this type on PN Level 0332417130 has a lead time that is a text \(after Gate B\): its window cannot be cut at 2027-03, while the past must stay as it is\./);
  });
});
