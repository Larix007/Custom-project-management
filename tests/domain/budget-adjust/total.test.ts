// Oracles of Tst_BudgetAdjust (Dom_BudgetAdjust): the total of the computed
// scenario typed for a month, to the cent.
import { describe, expect, it } from 'vitest';
import { filteredOffTargetText, offTargetText, pushedOffText, recordText } from '../../../src/domain/budget-adjust/texts';
import {
  allScopeRecord, baseTotal, difference, isOffTarget, offTargetMonths, recalculated, recordEntry, recordOf, removes, resolveScope, scopeTotal, typeUnderAll, uniqueKey, writeProblem, type AdjRecord,
} from '../../../src/domain/budget-adjust/total';
import { isAdjustmentCategory, isTotalAdjustment, type AdjEntry } from '../../../src/domain/budget-adjust/model';
import { KIT, M, RULES, act, c, rec, usd } from './support';

const march = M(2027, 3);
const withRecords = (entries: AdjEntry[], records: AdjRecord[]): AdjEntry[] => [...entries, ...records.map((record) => recordEntry(RULES, record))];

/** Tst_BudgetAdjust.Written: the records after one of a type and month is written (amount null: removed). */
function written(records: AdjRecord[], id: string, type: string, amount: number | null, target: number | null, scope: string): AdjRecord[] {
  const result: AdjRecord[] = [];
  let placed = false;
  for (const record of records) {
    if (record.type === type && record.month === march) {
      if (amount !== null) result.push({ ...rec(record.id, type, march, 0, null, scope), amount, target });
      placed = true;
    } else result.push(record);
  }
  if (!placed && amount !== null) result.push({ ...rec(id, type, march, 0, null, scope), amount, target });
  return result;
}

/** Tst_BudgetAdjust.TypedTotal: a total typed into March under a filter, as the use case decides it. */
function typedTotal(acts: AdjEntry[], records: AdjRecord[], filter: string, typed: number, chosen: string): AdjRecord[] {
  let type = filter;
  let scope = filter;
  if (filter === 'ALL') {
    scope = 'ALL';
    type = typeUnderAll(RULES, records, march);
    if (chosen !== '' && !allScopeRecord(RULES, records, march)) type = chosen;
  }
  const base = baseTotal(RULES, withRecords(acts, records), march, filter, type);
  if (removes(false, c(typed), base)) return written(records, '', type, null, null, '');
  return written(records, `j${records.length + 1}`, type, difference(c(typed), base), c(typed), scope);
}

describe('the total of the computed scenario typed for a month (R-BUD-47..52, Tst_BudgetAdjust)', () => {
  it('R-BUD-49: the adjustment holds typed - base; the total shown is the amount typed (TestDifference)', () => {
    const entries = [act('A', 'MANAGED', 'SUBSTANTIATION', march, 1000), act('B', 'CAPITAL', 'TOOLING', march, 500), act('C', 'MANAGED', 'OTHER', M(2027, 4), 70)];
    const base = baseTotal(RULES, withRecords(entries, [rec('j1', 'MANAGED', march, 150, 1150, 'MANAGED')]), march, 'MANAGED', 'MANAGED');
    expect(base).toBe(c(1000));
    expect(difference(c(1200), base)).toBe(c(200));
    const after = withRecords(entries, [rec('j1', 'MANAGED', march, 200, 1200, 'MANAGED')]);
    expect(scopeTotal(RULES, after, march, 'MANAGED')).toBe(c(1200));
    expect(scopeTotal(RULES, after, march, 'ALL')).toBe(c(1700));
    expect(scopeTotal(RULES, after, M(2027, 5), 'ALL')).toBe(0);
  });

  it('R-BUD-49: under ALL the base keeps the adjustment of the other type (TestDifferenceAll)', () => {
    const entries = [act('A', 'MANAGED', 'SUBSTANTIATION', march, 1000), act('B', 'CAPITAL', 'TOOLING', march, 500)];
    const records = [rec('j1', 'MANAGED', march, 150, 1650, 'ALL'), rec('j2', 'CAPITAL', march, 50, 550, 'CAPITAL')];
    const base = baseTotal(RULES, withRecords(entries, records), march, 'ALL', 'MANAGED');
    expect(base).toBe(c(1550));
    expect(difference(c(1800), base)).toBe(c(250));
    const after = withRecords(entries, [rec('j1', 'MANAGED', march, 250, 1800, 'ALL'), records[1]!]);
    expect(scopeTotal(RULES, after, march, 'ALL')).toBe(c(1800));
    expect(baseTotal(RULES, withRecords(entries, records), march, 'ALL', 'CAPITAL')).toBe(c(1650));
  });

  it('R-BUD-49: to the cent, a negative adjustment, the not dated never counts (TestCents)', () => {
    let entries = [act('A', 'MANAGED', 'OTHER', march, 333.33), act('B', 'MANAGED', 'OTHER', march, 333.33), act('C', 'MANAGED', 'OTHER', march, 333.33)];
    const base = baseTotal(RULES, entries, march, 'MANAGED', 'MANAGED');
    expect(base).toBe(99999);
    expect(difference(c(1000), base)).toBe(1);
    expect(scopeTotal(RULES, withRecords(entries, [rec('j1', 'MANAGED', march, 0.01, 1000, 'MANAGED')]), march, 'MANAGED')).toBe(c(1000));
    expect(difference(c(900.5), base)).toBe(-9949);
    entries = [act('A', 'MANAGED', 'OTHER', null, 500)];
    expect(scopeTotal(RULES, entries, march, 'ALL')).toBe(0);
  });

  it('R-BUD-48: a blank or the computed total removes; 0 typed is a total of 0 (TestRemoves)', () => {
    expect(removes(true, 0, c(1000))).toBe(true);
    expect(removes(false, c(1000), c(1000))).toBe(true);
    expect(removes(false, c(1000.01), c(1000))).toBe(false);
    expect(removes(false, 0, c(1000))).toBe(false);
  });

  it('R-BUD-51: an adjustment off the total typed marks its month and is named (TestMark)', () => {
    let records = [rec('j1', 'MANAGED', march, 200, 1200, 'MANAGED')];
    let entries = withRecords([act('A', 'MANAGED', 'OTHER', march, 1000)], records);
    expect(isOffTarget(RULES, records[0]!, entries)).toBe(false);
    expect(offTargetText(KIT, RULES, records, entries)).toBe('');
    entries = withRecords([act('A', 'MANAGED', 'OTHER', march, 1100)], records);
    expect(isOffTarget(RULES, records[0]!, entries)).toBe(true);
    let off = offTargetMonths(RULES, records, entries, 'MANAGED');
    expect(off.has('|2027-03')).toBe(true);
    expect(off.has('MANAGED|2027-03')).toBe(true);
    off = offTargetMonths(RULES, records, entries, 'CAPITAL');
    expect(off.has('|2027-03')).toBe(false);
    expect(off.has('MANAGED|2027-03')).toBe(true);
    expect(offTargetMonths(RULES, records, entries, 'ALL').has('|2027-03')).toBe(false);
    expect(offTargetText(KIT, RULES, records, entries)).toBe(`ADJUSTMENT OFF TARGET: Mar 2027 MANAGED total (${usd(c(1300))}, typed ${usd(c(1200))})`);
    records = [rec('j1', 'MANAGED', march, 200, 1700, 'ALL')];
    entries = withRecords([act('A', 'MANAGED', 'OTHER', march, 1000), act('B', 'CAPITAL', 'TOOLING', march, 500)], records);
    expect(isOffTarget(RULES, records[0]!, entries)).toBe(false);
    entries = withRecords([act('A', 'MANAGED', 'OTHER', march, 1000), act('B', 'CAPITAL', 'TOOLING', march, 600)], records);
    expect(isOffTarget(RULES, records[0]!, entries)).toBe(true);
    expect(isOffTarget(RULES, rec('j9', 'MANAGED', march, 200, null, 'MANAGED'), entries)).toBe(false);
  });

  it('R-BUD-51 (Tst_BudgetFilters.TestFilteredOffTarget): under a filter by activity the notice names the whole budget, which the filter hides', () => {
    const part = 'Mar 2027 ALL total (2,050.00 USD, typed 2,000.00 USD)';
    expect(filteredOffTargetText(KIT, `${KIT.say('ADJ_OFF_LEAD')}${part}`)).toBe(`ADJUSTMENT OFF TARGET in the whole budget, hidden by the filter: ${part}`);
    expect(filteredOffTargetText(KIT, part)).toBe(`ADJUSTMENT OFF TARGET in the whole budget, hidden by the filter: ${part}`);
    expect(filteredOffTargetText(KIT, '')).toBe('');
  });

  it('F-BUD-31 (improved): "recalculate" brings an adjustment off target back to the total typed, to the cent', () => {
    const record = rec('j1', 'MANAGED', march, 200, 1200, 'MANAGED');
    expect(recalculated(RULES, record, withRecords([act('A', 'MANAGED', 'OTHER', march, 1000)], [record]))).toBeNull();
    const moved = recalculated(RULES, record, withRecords([act('A', 'MANAGED', 'OTHER', march, 1100.25)], [record]));
    expect(moved).toEqual({ drift: c(100.25), amount: c(99.75) });
  });

  it('R-BUD-50: totals typed one after the other under different filters (TestSequences)', () => {
    const acts = [act('A', 'MANAGED', 'OTHER', march, 1200), act('B', 'CAPITAL', 'TOOLING', march, 500)];
    let records: AdjRecord[] = [];
    expect(typeUnderAll(RULES, records, march)).toBe('MANAGED');
    records = typedTotal(acts, records, 'ALL', 2000, '');
    expect(records).toHaveLength(1);
    expect(records[0]!.scope).toBe('ALL');
    expect(records[0]!.amount).toBe(c(300));
    expect(typeUnderAll(RULES, records, march)).toBe('MANAGED');
    records = typedTotal(acts, records, 'ALL', 2100, 'CAPITAL');
    let entries = withRecords(acts, records);
    expect(records).toHaveLength(1);
    expect(records[0]!.type).toBe('MANAGED');
    expect(records[0]!.amount).toBe(c(400));
    expect(scopeTotal(RULES, entries, march, 'ALL')).toBe(c(2100));
    expect(offTargetMonths(RULES, records, entries, 'ALL').size).toBe(0);
    // Under MANAGED: the MANAGED row, typed under ALL, is replaced.
    records = typedTotal(acts, records, 'MANAGED', 1500, '');
    entries = withRecords(acts, records);
    expect(records).toHaveLength(1);
    expect(records[0]!.scope).toBe('MANAGED');
    expect(records[0]!.amount).toBe(c(300));
    expect(offTargetMonths(RULES, records, entries, 'MANAGED').size).toBe(0);
    // Under ALL with none of scope ALL: the type is chosen; CAPITAL offered.
    expect(allScopeRecord(RULES, records, march)).toBeUndefined();
    expect(typeUnderAll(RULES, records, march)).toBe('CAPITAL');
    records = typedTotal(acts, records, 'ALL', 2100, '');
    entries = withRecords(acts, records);
    expect(records).toHaveLength(2);
    expect(allScopeRecord(RULES, records, march)!.amount).toBe(c(100));
    expect(offTargetMonths(RULES, records, entries, 'ALL').size).toBe(0);
    expect(pushedOffText(KIT, RULES, records, entries, march, 'ALL', c(2100))).toBe('');
    // Under MANAGED again: the MANAGED written holds; the ALL one moves off.
    expect(pushedOffText(KIT, RULES, records, entries, march, 'MANAGED', c(1600))).toContain(usd(c(2200)));
    expect(pushedOffText(KIT, RULES, records, entries, march, 'MANAGED', c(1600))).toBe(
      `The ALL total then becomes ${usd(c(2200))}: the CAPITAL adjustment typed into it (${usd(c(2100))}) shows off target until that total is typed again under ALL.`);
    expect(pushedOffText(KIT, RULES, records, entries, march, 'MANAGED', c(1500))).toBe('');
    records = typedTotal(acts, records, 'MANAGED', 1600, '');
    entries = withRecords(acts, records);
    expect(isOffTarget(RULES, recordOf(records, 'MANAGED', march)!, entries)).toBe(false);
    expect(isOffTarget(RULES, allScopeRecord(RULES, records, march)!, entries)).toBe(true);
    const off = offTargetMonths(RULES, records, entries, 'MANAGED');
    expect(off.has('|2027-03')).toBe(false);
    expect(off.has('MANAGED|2027-03')).toBe(false);
    expect(off.has('CAPITAL|2027-03')).toBe(true);
    expect(offTargetMonths(RULES, records, entries, 'ALL').has('|2027-03')).toBe(true);
    expect(offTargetMonths(RULES, records, entries, 'CAPITAL').has('|2027-03')).toBe(false);
    expect(offTargetText(KIT, RULES, records, entries)).toBe(`ADJUSTMENT OFF TARGET: Mar 2027 ALL total (${usd(c(2200))}, typed ${usd(c(2100))})`);
    // Under ALL, the cell emptied: the adjustment of scope ALL alone goes.
    records = written(records, '', allScopeRecord(RULES, records, march)!.type, null, null, '');
    expect(records).toHaveLength(1);
    expect(records[0]!.scope).toBe('MANAGED');
    expect(allScopeRecord(RULES, records, march)).toBeUndefined();
    // Under MANAGED, its computed total typed: the adjustment removed.
    expect(typedTotal(acts, records, 'MANAGED', 1200, '')).toHaveLength(0);
  });

  it('R-BUD-47, C-BUD-39 (Tst_BudgetAdjust.TestWhatIsAnAdjustment, TestCategory): a record counts as an entry of the computed scenario, of the reserved category, on no work item; the scope of a total', () => {
    const entry = recordEntry(RULES, rec('j1', 'MANAGED', march, 200, 1200, 'MANAGED'));
    expect(isTotalAdjustment(entry)).toBe(true);
    expect(entry).toMatchObject({ nature: 'computed', category: 'ADJUSTMENT', item: '', line: '', id: 'j1', type: 'MANAGED', amount: c(200) });
    expect(isTotalAdjustment(act('A', 'MANAGED', 'OTHER', march, 10))).toBe(false);
    expect(resolveScope(RULES, 'all', 'MANAGED')).toBe('ALL');
    expect(resolveScope(RULES, 'capital', 'MANAGED')).toBe('CAPITAL');
    expect(resolveScope(RULES, '', 'managed')).toBe('MANAGED');
    // TestCategory: "the checks of an adjustment accept it" (the reserved category is the adjustment's own).
    expect(isAdjustmentCategory(RULES, ' adjustment ')).toBe(true);
    expect(isAdjustmentCategory(RULES, 'OTHER')).toBe(false);
    expect(writeProblem(RULES, 'MANAGED', march, 'MANAGED', 'why', false)).toBeNull();
  });

  it('R-BUD-47, R-BUD-48, C-BUD-39: one per project, type and month; the checks of a write in their order (TestKeyAndChecks)', () => {
    expect(uniqueKey('p-1', 'managed', march)).toBe(uniqueKey('P-1 ', 'MANAGED', march));
    expect(uniqueKey('P-1', 'MANAGED', march)).not.toBe(uniqueKey('P-1', 'CAPITAL', march));
    expect(writeProblem(RULES, '', march, 'ALL', 'why', false)).toBe('ADJ_NEEDS_TYPE');
    expect(writeProblem(RULES, 'MANAGED', null, 'ALL', 'why', false)).toBe('ADJ_NEEDS_MONTH');
    expect(writeProblem(RULES, 'MANAGED', march, 'ALL', ' ', false)).toBe('ADJ_REASON_REQUIRED');
    expect(writeProblem(RULES, 'MANAGED', march, 'OTHER', 'why', false)).toBe('ADJ_SCOPE_INVALID');
    expect(writeProblem(RULES, 'MANAGED', march, '', '', true)).toBeNull();
    expect(KIT.say('ADJ_NEEDS_TYPE')).toBe('An adjustment needs a Budget Type: MANAGED or CAPITAL.');
    expect(KIT.say('ADJ_SCOPE_INVALID')).toBe('The total of an adjustment is that of ALL, MANAGED or CAPITAL.');
    expect(KIT.say('ADJ_REASON_REQUIRED')).toBe('Give the reason of the adjustment.');
    expect(recordText(KIT, rec('j1', 'MANAGED', march, 200, 1200, 'MANAGED'))).toBe(`${usd(c(200))}, MANAGED, by Jane Doe on 2026-11-20`);
  });
});
