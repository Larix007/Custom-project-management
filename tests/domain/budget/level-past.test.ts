// The cut of the past in a change of level: oracles ported from
// tests/Tst_LevelConvert.bas (TestCut, TestCutEdges, TestKept, TestPastTexts,
// TestLaterEnd) with identical expected values. Amounts are in cents.
import { describe, expect, it } from 'vitest';
import {
  amountText, baselineSentence, boundWindow, commentsWithLine, cutCost, fateText, hasPast, isKept, keptNote, laterEnd, leadFromMonth, pastEnd, pastText, reopenedLine, takenText,
  targetNote, targetRefusal, textLeadBlocks, textLeadRefusal, type CutInput,
} from '../../../src/domain/budget/level-past';
import { diffDays, monthKey } from '../../../src/domain/util/dates';
import { equalParts } from '../../../src/domain/work/levelchange';
import type { StatusContext } from '../../../src/domain/work/status';

const FIRST = '2027-03-01';
// The words of the Tracker: its note head and the nouns of its labels (an activity, Activity Types).
const WORDS = { head: 'Change of level (V-299)', item: 'activity', items: 'activities', types: 'Activity Types' };
const MAX_COMMENTS = 30000;
const ROLES: Record<string, string[]> = { COMPLETED: ['closed', 'done'], COMPLETE: ['closed', 'done'], CANCELLED: ['closed', 'cancelled'], CANCELED: ['closed', 'cancelled'] };
const status = { list: 'STATUS', lists: { hasRole: (_list: string, value: unknown, role: string) => (ROLES[String(value ?? '').trim().toUpperCase()] ?? []).includes(role) } } as unknown as StatusContext;
const cut = (state: string, cost: number, end: unknown, lead: unknown, defaultLead: unknown = null) =>
  cutCost({ counts: state !== 'CANCELLED', cost, kind: 'even', end, lead, defaultLead } as CutInput, FIRST);

describe('the cut of an item at the current month (Dom_LevelPast)', () => {
  it('R-SCH-57 past + rest = total; the old one keeps its past to the cent in a window ended last month, the new one takes the rest from the current month', () => {
    expect(monthKey(FIRST)).toBe('2027-03');
    expect(pastEnd(FIRST)).toBe('2027-02-28');
    // 1,200 from 2027-01-01 to 2027-06-30 (lead 180 days).
    const whole = cut('OPEN', 120000, '2027-06-30', 180);
    expect(whole.total).toBe(120000);
    expect(whole.past > 0 && whole.converted > 0).toBe(true);
    expect(whole.past + whole.converted).toBe(whole.total);
    // The old one: its past as its cost, its window ended at the end of February.
    const bound = boundWindow('2027-06-30', 180, null, FIRST)!;
    expect(bound.end).toBe('2027-02-28');
    expect(bound.start).toBe('2027-01-01');
    const kept = cut('COMPLETED', whole.past, bound.end, bound.lead);
    expect(kept.total).toBe(whole.past);
    expect(kept.converted).toBe(0);
    // The new one: the rest from March on, the forecast date kept.
    const lead = leadFromMonth('2027-06-30', 180, null, FIRST)!;
    expect(lead).toBe(diffDays('2027-03-01', '2027-06-30'));
    const fresh = cut('OPEN', whole.converted, '2027-06-30', lead);
    expect(fresh.past).toBe(0);
    expect(kept.total + fresh.total).toBe(whole.total);
    // 100 in three lines, with a past.
    const small = cut('OPEN', 10000, '2027-06-30', 180);
    const parts = equalParts(small.converted, 3);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(small.converted);
    expect(small.past + parts.reduce((a, b) => a + b, 0)).toBe(10000);
    expect(hasPast(0, false, small.past)).toBe(true);
  });

  it('R-SCH-57 the edges of the cut: first month, all past, all future, no dates, cancelled, a lead time that is a text', () => {
    // The current month is the first month: no past.
    let c = cut('OPEN', 90000, '2027-05-31', 91);
    expect([c.past, c.converted]).toEqual([0, 90000]);
    expect(hasPast(0, false, c.past)).toBe(false);
    expect(leadFromMonth('2027-05-31', 91, null, FIRST)).toBeNull();
    // All in the past.
    c = cut('COMPLETED', 50000, '2027-02-15', 30);
    expect([c.past, c.converted]).toEqual([50000, 0]);
    expect(boundWindow('2027-02-15', 30, null, FIRST)).toBeNull();
    // All in the future.
    c = cut('OPEN', 40000, '2027-12-31', 30);
    expect([c.past, c.converted]).toEqual([0, 40000]);
    expect(boundWindow('2027-12-31', 30, null, FIRST)).toMatchObject({ lead: 0, end: '2027-02-28' });
    // No dates: not dated, never past.
    c = cut('OPEN', 30000, null, null);
    expect([c.total, c.past]).toEqual([30000, 0]);
    expect(boundWindow(null, null, null, FIRST)).toBeNull();
    expect(leadFromMonth(null, null, null, FIRST)).toBeNull();
    // Cancelled: no forecast to cut.
    expect(cut('CANCELLED', 30000, '2027-06-30', 180).total).toBe(0);
    // A lead time that is a text: the window left as it is.
    expect(boundWindow('2027-06-30', 'after Gate B', null, FIRST)).toBeNull();
    expect(hasPast(1, false, 0)).toBe(true);
    expect(hasPast(0, true, 0)).toBe(true);
    // ... so its project is refused while its window starts before the current month.
    expect(textLeadBlocks('2027-06-30', 'after Gate B', 180, FIRST)).toBe(true);
    expect(textLeadBlocks('2027-12-31', 'after Gate B', 180, FIRST)).toBe(false);
    expect(textLeadBlocks('2027-06-30', 180, null, FIRST)).toBe(false);
    expect(textLeadBlocks(null, 'after Gate B', 180, FIRST)).toBe(false);
    expect(textLeadRefusal('PN Level P1', ' after Gate B ', FIRST, WORDS).startsWith(
      'the activity of this type on PN Level P1 has a lead time that is a text (after Gate B): its window cannot be cut at 2027-03')).toBe(true);
  });

  it('R-SCH-58 an old item kept is known again while it stays closed (IsKept), its note heads the comments and is never cut', () => {
    const note = keptNote(status, 'the project activity', 'OPEN', { actual: 120000, baseline: 30000, past: 45000 }, FIRST, WORDS);
    expect(note).toBe('Change of level (V-299): closed, converted to the project activity; it keeps, in the totals, its forecast of the months before 2027-03 (450.00), its actual ('
      + '1,200.00) and its baseline shown (300.00); a baseline revision brings the project activity into the baseline.');
    expect(keptNote(status, 'x', 'CANCELLED', { actual: 0, baseline: 0, past: 0 }, FIRST, WORDS)).toContain('(already Cancelled)');
    expect(keptNote(status, 'x', 'COMPLETED', { actual: 0, baseline: 0, past: 0 }, FIRST, WORDS)).toContain('(already Completed)');
    // Reopened by a way back, its line heads the comments: no longer kept.
    expect(reopenedLine('OPEN', WORDS)).toBe('Change of level (V-299): reopened (closed by an earlier change of level), OPEN.');
    expect(reopenedLine('', WORDS)).toBe('Change of level (V-299): reopened (closed by an earlier change of level).');
    expect(isKept(status, 'COMPLETED', commentsWithLine(note, reopenedLine('COMPLETED', WORDS), true, MAX_COMMENTS), WORDS)).toBe(false);
    expect(isKept(status, 'COMPLETED', `${note}\nOwn note`, WORDS)).toBe(true);
    expect(isKept(status, 'Cancelled', `  ${note}`, WORDS)).toBe(true);
    expect(isKept(status, 'OPEN', note, WORDS)).toBe(false);
    expect(isKept(status, 'COMPLETED', `Own note\n${note}`, WORDS)).toBe(false);
    expect(isKept(status, 'COMPLETED', null, WORDS)).toBe(false);
    expect(commentsWithLine('Own', note, true, MAX_COMMENTS)).toBe(`${note}\nOwn`);
    expect(commentsWithLine('Own', note, false, MAX_COMMENTS)).toBe(`Own\n${note}`);
    const long = commentsWithLine('x'.repeat(40000), note, true, MAX_COMMENTS);
    expect(long.length).toBeLessThanOrEqual(MAX_COMMENTS);
    expect(isKept(status, 'COMPLETED', long, WORDS)).toBe(true);
  });

  it('R-SCH-57 R-SCH-58 the texts of the new items, of the question and of the refusals, in the words of the Tracker', () => {
    expect(amountText(123456)).toBe('1,234.56');
    expect(targetNote(FIRST, 'the PN Level activities P1, P2', 2, { actual: 10000, baseline: 0 }, WORDS))
      .toBe('Change of level (V-299): takes the forecast from 2027-03 of the PN Level activities P1, P2; their past (actual 100.00, baseline 0.00) stays on them.');
    expect(targetNote(FIRST, 'the project activity', 1, { actual: 0, baseline: 0 }, WORDS)).toContain('its past');
    expect(takenText(80000, FIRST)).toBe('forecast 800.00 from 2027-03');
    const places = { lower: 'the PN Level', upper: 'the project row' };
    expect(pastText(0, true, { actual: 1000, baseline: 1000, past: 1000 }, places)).toBe('');
    expect(pastText(1, false, { actual: 1000, baseline: 2000, past: 3000 }, places)).toBe(
      'it keeps its past, closed on the project row (Completed at the end of last month unless already closed): actual 10.00, baseline shown 20.00, forecast of the past months 30.00');
    expect(pastText(2, true, { actual: 0, baseline: 0, past: 0 }, places).startsWith('2 of them keep(s) the past, closed on the PN Level')).toBe(true);
    expect(fateText(2, 1)).toBe('2 deleted the same day, 1 closed with the past');
    expect(fateText(0, 1)).toBe('1 closed with the past');
    expect(baselineSentence(WORDS)).toBe('The baseline is not changed: take a baseline revision to bring the new activities in.');
    // The engine itself names no concept of a workspace: without its words, an "item".
    expect(baselineSentence()).toBe('The baseline is not changed: take a baseline revision to bring the new items in.');
    expect(targetRefusal('Line 1', false, 40000, FIRST).startsWith('the item of this type on Line 1 already has a forecast of 400.00')).toBe(true);
    // An item already there that cannot take a part says why.
    expect(targetRefusal('PN Level P1', false, 40000, FIRST, WORDS).startsWith('the activity of this type on PN Level P1 already has a forecast of 400.00 in the months before 2027-03')).toBe(true);
    expect(targetRefusal('PN Level P2', true, 0, FIRST, WORDS)).toContain('kept Cancelled');
  });

  it('R-SCH-57 a new item whose window is all past takes the end of the source, then starts at the current month (LaterEnd)', () => {
    const end = laterEnd('2026-05-31', 400, null, '2027-06-30', FIRST);
    expect(end).toBe('2027-06-30');
    expect(leadFromMonth(end, 400, null, FIRST)).toBe(diffDays('2027-03-01', '2027-06-30'));
    expect(laterEnd('2027-04-30', 30, null, '2027-06-30', FIRST)).toBeNull();
    expect(laterEnd('2026-05-31', 30, null, '2027-02-15', FIRST)).toBeNull();
    expect(laterEnd('2026-05-31', 30, null, null, FIRST)).toBeNull();
    expect(laterEnd(null, null, null, '2027-06-30', FIRST)).toBeNull();
  });
});
