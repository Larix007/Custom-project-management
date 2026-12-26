// Port of tests/Tst_Agenda.bas (the VBA is the oracle): start-before, urgency,
// horizon and weeks, bands, order, follow-up dates, flags, counters and texts.
import { describe, expect, it } from 'vitest';
import {
  bandKey, buildAgenda, cellUrgency, compareKeys, earlierOf, effectiveDate, horizonDaysForWeeks, isWithinHorizon, postponementPasses, postponementWarnings, startBefore,
  tryWeeksField, urgencyOf, weekCountOf, type AgendaItem, type AgendaSub,
} from '../../../src/domain/agenda/agenda';
import { bandLabel, displayLabel, flagText, infoLine, labelOf, warningText } from '../../../src/domain/agenda/wording';
import { toDayNumber, type IsoDate } from '../../../src/domain/util/dates';
import { blocks, closes, day, say } from '../checkpoints/support';

/** Wednesday; its week starts on Monday 2026-09-14. */
const AS_OF: IsoDate = '2026-09-16';
const BOUNDS = { min: 1, max: 26, default: 4 };
const FOUR_WEEKS = horizonDaysForWeeks(AS_OF, 4);

function act(id: string, status: string, due: IsoDate | null, lead: unknown, followUp: IsoDate | null = null, comments = '', defaultLead?: unknown): AgendaItem {
  return { id, label: labelOf('P1', `PN-${id}`, `Type ${id}`), closed: closes(status), blocked: blocks(status), due, lead, defaultLead, followUp, comments };
}
function tsk(id: string, parent: string, status: string, due: IsoDate | null, followUp: IsoDate | null = null, comments = ''): AgendaSub {
  return { id, parent, title: `Task ${id}`, closed: closes(status), blocked: blocks(status), due, followUp, comments };
}
const flags = (row: { flags: Parameters<typeof flagText>[0] }): string => flagText(row.flags, say);

describe('the pure rules of the agenda', () => {
  it('R-PLN-64, R-PLN-72, C-PLN-61 statuses close and block through their roles; a blocked label says so', () => {
    expect([closes('Completed'), closes(' complete '), closes('CANCELED'), closes('BLOCKED'), closes(undefined)]).toEqual([true, true, true, false, false]);
    expect([blocks(' blocked '), blocks('OPEN')]).toEqual([true, false]);
    expect(displayLabel({ label: 'x', indent: 0, blocked: true }, say)).toBe('[BLOCKED] x');
    expect(displayLabel({ label: 'x', indent: 0, blocked: false }, say)).toBe('x');
  });

  it('R-PLN-65 start before = due - lead time: its own (zero included), else the one of its type, else the due date', () => {
    expect(startBefore('2026-09-30', 10)).toEqual({ date: '2026-09-20', hasLead: true });
    expect(startBefore('2026-09-30', '0')).toEqual({ date: '2026-09-30', hasLead: true });
    expect(startBefore('2026-09-30', null)).toEqual({ date: '2026-09-30', hasLead: false });
    expect(startBefore('2026-09-30', 'abc')).toEqual({ date: '2026-09-30', hasLead: false });
    expect(startBefore('2026-09-30', null, 15)).toEqual({ date: '2026-09-15', hasLead: true });
    expect(startBefore('2026-09-30', 0, 15)).toEqual({ date: '2026-09-30', hasLead: true });
    expect(startBefore('2026-09-30', 'abc', '5').date).toBe('2026-09-25');
    expect(startBefore('2026-09-30', null, 'x')).toEqual({ date: '2026-09-30', hasLead: false });
    expect(earlierOf('2026-09-01', '2026-09-02')).toBe('2026-09-01');
  });

  it('R-PLN-67, R-PLN-70 urgency and horizon: late always in, near up to the threshold included', () => {
    expect([urgencyOf(day(AS_OF, -1), AS_OF, 14), urgencyOf(AS_OF, AS_OF, 14), urgencyOf(day(AS_OF, 14), AS_OF, 14), urgencyOf(day(AS_OF, 15), AS_OF, 14)]).toEqual(['overdue', 'near', 'near', 'normal']);
    expect([isWithinHorizon(day(AS_OF, -400), AS_OF, 10), isWithinHorizon(day(AS_OF, 10), AS_OF, 10), isWithinHorizon(day(AS_OF, 11), AS_OF, 10)]).toEqual([true, true, false]);
  });

  it('R-PLN-70 each date cell is coloured on its own value: red before the day, yellow up to 14 days after, nothing beyond, an empty cell never (Agd_View.ApplyDeadlineRules)', () => {
    const asOf = '2027-06-10' as IsoDate;
    const tone = (value: IsoDate | null) => cellUrgency(value, asOf, 14);
    // The cells the audit read on 2027-06-10: a due date 15 days ahead is not coloured, a next action 8 to 13 days ahead is yellow.
    expect(['2027-06-25', '2027-12-01', '2027-08-30', '2027-07-08'].map((value) => tone(value as IsoDate))).toEqual(['normal', 'normal', 'normal', 'normal']);
    expect(['2027-06-18', '2027-06-22', '2027-06-23', '2027-06-10', '2027-06-24'].map((value) => tone(value as IsoDate))).toEqual(['near', 'near', 'near', 'near', 'near']);
    expect([tone('2027-06-09' as IsoDate), tone(null)]).toEqual(['overdue', null]);
    // A row of the overdue block whose next action is empty (a sub-item without follow-up) has nothing to colour in that cell.
    const rows = buildAgenda([act('A', 'OPEN', '2026-09-01', 0)], [tsk('T1', 'A', 'OPEN', '2026-09-02', null)], AS_OF, 14, 25, true).rows;
    expect([rows[1]!.band, rows[1]!.next, cellUrgency(rows[1]!.next, AS_OF, 14), cellUrgency(rows[1]!.due, AS_OF, 14)]).toEqual(['overdue', null, null, 'overdue']);
  });

  it('R-PLN-67, R-PLN-68, R-PLN-75, C-PLN-60 weeks end on a Sunday; the stored number falls back on the default; bands are the overdue block then Mondays', () => {
    expect([horizonDaysForWeeks(AS_OF, 1), horizonDaysForWeeks(AS_OF, 4), horizonDaysForWeeks(AS_OF, 0)]).toEqual([4, 25, 0]);
    expect([undefined, 'abc', 27, 0, 26, '8'].map((value) => weekCountOf(value, BOUNDS))).toEqual([4, 4, 4, 4, 26, 8]);
    expect([bandKey(day(AS_OF, -1), AS_OF), bandKey(AS_OF, AS_OF), bandKey('2026-09-27', AS_OF)]).toEqual(['overdue', '2026-09-14', '2026-09-21']);
    expect([bandLabel('overdue', say), bandLabel('2026-09-21', say)]).toEqual(['-- Overdue --', '-- Week of 2026-09-21 --']);
  });

  it('R-PLN-75, C-PLN-66, F-SMX-42, R-SMX-95, C-SMX-81 the weeks field accepts blank (the default) or a whole number within the bounds; the windows read as in the original', () => {
    expect([say('agenda.postpone.title'), say('agenda.postpone.caption'), say('agenda.weeks', { min: 1, max: 26, default: 4 })]).toEqual(['Postpone follow-up', 'Review this on', 'Weeks shown (1 to 26; empty = 4)']);
    expect(tryWeeksField('8', BOUNDS)).toEqual({ ok: true, weeks: 8 });
    expect(tryWeeksField(' ', BOUNDS)).toEqual({ ok: true, weeks: 4 });
    expect([tryWeeksField('1', BOUNDS).ok, tryWeeksField('26', BOUNDS).ok]).toEqual([true, true]);
    expect(['0', '27', '2.5', 'four'].map((text) => tryWeeksField(text, BOUNDS).ok)).toEqual([false, false, false, false]);
    expect(say('agenda.weeksProblem', BOUNDS)).toBe('Type a whole number of weeks between 1 and 26.');
    expect(say('agenda.weeksLine', { weeks: 4 })).toBe('Weeks shown: 4');
  });

  it('R-PLN-69 groups compare by key, then due date, then id', () => {
    expect([compareKeys(1, 5, 'b', 2, 1, 'a'), compareKeys(2, 1, 'a', 2, 0, 'b'), compareKeys(2, 1, 'a', 2, 1, 'b'), compareKeys(2, 1, 'a', 2, 1, 'a')]).toEqual([-1, 1, -1, 0]);
  });

  it('R-PLN-66, R-PLN-71 a follow-up date wins over the plan, and passes the due date only when after it', () => {
    expect([effectiveDate('2026-01-05', '2026-01-10'), effectiveDate('2026-01-05', '2026-01-03'), effectiveDate('2026-01-05', null), effectiveDate(null, null)]).toEqual(['2026-01-10', '2026-01-03', '2026-01-05', null]);
    expect([postponementPasses('2026-01-11', '2026-01-10'), postponementPasses('2026-01-10', '2026-01-10'), postponementPasses('2026-01-11', null), postponementPasses(null, '2026-01-10')]).toEqual([true, false, false, false]);
  });

  it('R-PLN-74 a follow-up date already past, or after the due date, raises its question; cleared or unchanged raises none', () => {
    expect(postponementWarnings('2026-09-30', '2026-12-16', AS_OF)).toEqual([]);
    let w = postponementWarnings('2026-09-10', '2026-12-16', AS_OF);
    expect(w).toEqual([{ kind: 'past', date: '2026-09-10' }]);
    expect(warningText(w[0]!, say)).toContain('ranked on 2026-09-10, and its forecast date may need revising.');
    w = postponementWarnings('2026-12-20', '2026-12-16', AS_OF);
    expect(w).toEqual([{ kind: 'late', date: '2026-12-16' }]);
    expect(warningText(w[0]!, say)).toBe('This date falls after the deadline of 2026-12-16: the item will be late, and the delay may need reporting to the people concerned.\n\nPostpone anyway?');
    expect(postponementWarnings('2026-09-12', '2026-09-11', AS_OF).map((warning) => warning.kind)).toEqual(['past', 'late']);
    expect(postponementWarnings(null, '2026-09-11', AS_OF)).toEqual([]);
    expect(postponementWarnings('2026-12-20', null, AS_OF)).toEqual([]);
    expect(postponementWarnings('2026-09-10', '2026-09-01', AS_OF, '2026-09-10')).toEqual([]);
    expect(postponementWarnings('2026-09-10', '2026-12-16', AS_OF, '2026-09-30')).toHaveLength(1);
  });

  it('R-PLN-71, R-PLN-77, C-PLN-59 flags and labels are joined the way the agenda shows them', () => {
    expect([flagText(['noSub'], say), flagText([], say), flagText(['postponedPastDue'], say), flagText(['postponed'], say)]).toEqual(['No task', '', 'Postponed past due', 'Postponed']);
    expect([labelOf('P1', 'PN', 'Type'), labelOf('P1', '', 'Type')]).toEqual(['P1 / PN / Type', 'P1 / Type']);
  });
});

describe('building the agenda (R-PLN-64..73)', () => {
  it('R-PLN-64, R-PLN-68 open items only, the overdue block first, then week by week, within the horizon', () => {
    const acts = [act('C', 'OPEN', '2026-09-30', 0), act('A', 'OPEN', '2026-09-10', 0), act('B', 'IN PROGRESS', '2026-09-18', 0), act('D', 'COMPLETED', '2026-09-01', 0), act('E', 'OPEN', '2026-12-30', 0)];
    const result = buildAgenda(acts, [], AS_OF, 14, FOUR_WEEKS, true);
    expect(result.rows.map((row) => [row.id, row.band])).toEqual([['A', 'overdue'], ['B', '2026-09-14'], ['C', '2026-09-28']]);
    expect([result.groups, result.overdue]).toEqual([3, 1]);
  });

  it('R-PLN-66, R-PLN-73 an item rises with its earliest dated sub-item; an undated sub-item is counted, not drawn', () => {
    const acts = [act('FAR', 'OPEN', '2026-12-30', 10), act('NEAR', 'OPEN', '2026-09-25', 0)];
    const tasks = [tsk('T2', 'FAR', 'OPEN', '2026-09-22'), tsk('T1', 'FAR', 'OPEN', '2026-09-17'), tsk('T3', 'FAR', 'COMPLETED', '2026-09-01'), tsk('T4', 'NEAR', 'OPEN', null)];
    const result = buildAgenda(acts, tasks, AS_OF, 14, FOUR_WEEKS, true);
    const rows = result.rows;
    expect(rows.map((row) => row.id)).toEqual(['FAR', 'T1', 'T2', 'NEAR', 'T4']);
    expect([rows[0]!.next, rows[0]!.startBy]).toEqual(['2026-09-17', '2026-12-20']);
    expect(displayLabel(rows[1]!, say)).toBe('    Task T1');
    expect([rows[4]!.drawn, flags(rows[4]!), result.undated]).toEqual([false, 'No date', 1]);
  });

  it('R-PLN-71 flags: lead time missing, no sub-item, blocked; the default lead time of the type removes the flag', () => {
    let rows = buildAgenda([act('X', 'BLOCKED', '2026-09-20', null)], [], AS_OF, 14, 25, true).rows;
    expect([flags(rows[0]!), rows[0]!.startBy, rows[0]!.blocked, displayLabel(rows[0]!, say), rows[0]!.urgency]).toEqual(['Lead time missing - No task', '2026-09-20', true, '[BLOCKED] P1 / PN-X / Type X', 'near']);
    rows = buildAgenda([act('Y', 'OPEN', '2026-09-30', null, null, '', 10)], [], AS_OF, 14, 25, false).rows;
    expect([rows[0]!.startBy, flags(rows[0]!)]).toEqual(['2026-09-20', '']);
  });

  it('R-PLN-66, R-PLN-70 a postponed sub-item ranks its item on the follow-up week and stays red on its due date', () => {
    const result = buildAgenda([act('A', 'OPEN', '2026-10-30', 0)], [tsk('T1', 'A', 'OPEN', '2026-09-10', '2026-09-24')], AS_OF, 14, 25, true);
    const rows = result.rows;
    expect([result.overdue, rows[0]!.band, rows[1]!.due, rows[1]!.next, flags(rows[1]!), rows[1]!.urgency]).toEqual([0, '2026-09-21', '2026-09-10', '2026-09-24', 'Postponed past due', 'overdue']);
  });

  it('R-PLN-66 a postponed item is ranked on its follow-up date, past or not', () => {
    const rows = buildAgenda([act('A', 'OPEN', '2026-09-30', 0, '2026-09-15'), act('B', 'OPEN', '2026-09-20', 0, '2026-09-25')], [], AS_OF, 14, 25, true).rows;
    expect([rows[0]!.id, rows[0]!.band, flags(rows[0]!)]).toEqual(['A', 'overdue', 'No task - Postponed']);
    expect([flags(rows[1]!), rows[1]!.startBy, rows[1]!.next]).toEqual(['No task - Postponed past due', '2026-09-20', '2026-09-25']);
  });

  it('R-PLN-74 a follow-up never moves a planning date', () => {
    const plain = buildAgenda([act('A', 'OPEN', '2026-12-16', 30)], [], AS_OF, 14, 120, true).rows[0]!;
    const postponed = buildAgenda([act('A', 'OPEN', '2026-12-16', 30, '2026-09-30')], [], AS_OF, 14, 120, true).rows[0]!;
    expect([plain.next, postponed.next, postponed.band]).toEqual(['2026-11-16', '2026-09-30', '2026-09-28']);
    expect([postponed.due, postponed.startBy, flags(postponed)]).toEqual(['2026-12-16', '2026-11-16', 'No task - Postponed']);
    expect([plain.due, plain.startBy]).toEqual([postponed.due, postponed.startBy]);
  });

  it('R-PLN-73, F-PLN-58 counts the late, the blocked among them, what nothing dates and what has no date', () => {
    const acts = [act('L1', 'OPEN', '2026-09-01', 0), act('L2', 'OPEN', '2026-09-02', 0), act('U', 'OPEN', null, null)];
    const result = buildAgenda(acts, [tsk('T1', 'L2', 'BLOCKED', '2026-09-30'), tsk('T2', 'U', 'OPEN', null)], AS_OF, 14, 25, true);
    expect([result.overdue, result.blocked, result.unscheduled, result.undated, result.groups]).toEqual([2, 1, 1, 2, 2]);
  });

  it('R-PLN-64, F-PLN-58 without sub-items in the pack, no "No task" flag, and the line above says so', () => {
    const result = buildAgenda([act('A', 'OPEN', '2026-09-20', 2)], null, AS_OF, 14, 25, false);
    expect(flags(result.rows[0]!)).toBe('');
    expect(infoLine(result, '2026-09-16 12:00', say)).toContain('task module not installed');
  });

  it('F-PLN-53 a row carries the comment of its item or of its sub-item', () => {
    const acts = [act('A', 'OPEN', '2026-09-18', 0, null, '  Waiting for the drawing '), act('B', 'OPEN', '2026-09-21', 0)];
    const rows = buildAgenda(acts, [tsk('T1', 'A', 'OPEN', '2026-09-17', null, 'Asked on Monday')], AS_OF, 14, FOUR_WEEKS, true).rows;
    expect(rows.map((row) => [row.id, row.comments])).toEqual([['A', 'Waiting for the drawing'], ['T1', 'Asked on Monday'], ['B', '']]);
  });

  it('F-PLN-58 the line above an empty agenda, in the words of the pack', () => {
    const result = buildAgenda([], [], AS_OF, 14, 25, true);
    expect(infoLine(result, '2026-09-16 12:00', say)).toBe('Generated 2026-09-16 12:00  --  nothing late  --  everything overdue, plus the next 25 days  --  0 activities shown');
    expect(result.rows).toHaveLength(0);
    expect(say('agenda.empty')).toBe('Nothing overdue, and nothing due in the window.');
    const late = buildAgenda([act('L', 'BLOCKED', '2026-09-01', 0), act('U', 'OPEN', null, null)], [], AS_OF, 14, 25, true);
    expect(infoLine(late, '2026-09-16 12:00', say)).toBe('Generated 2026-09-16 12:00  --  1 activities late, of which 1 blocked  --  everything overdue, plus the next 25 days  --  1 activities shown  --  1 without a date, to be dated in the Schedule');
    expect(toDayNumber(AS_OF) - toDayNumber('2026-09-14')).toBe(2);
  });
});
