// Oracles ported from the VBA tests of the Tracker (tests/Tst_StartDate.bas).
// Inventory: C-SCH-09 (bounds of a lead time), C-SCH-15 (messages of the date refusals).
import { describe, expect, it } from 'vitest';
import {
  convertRow, DATE_PROBLEM as P, derivedStart, effectiveLead, endFromStart, isGiven, leadFromStart, leadKeepingStart,
  parseLeadTime, resolveEntry, shownDates, storedStart, type Conversion, type DateProblem,
} from '../../../src/domain/work/dates';
import { addDays } from '../../../src/domain/util/dates';

const E0 = '2027-01-10';

describe('work item dates: derived start (R-SCH-24, R-SCH-07, R-DAT-86)', () => {
  it('R-SCH-07 reads a lead time as whole calendar days from 0 to 36500', () => {
    expect(parseLeadTime(9)).toBe(9);
    expect(parseLeadTime('12')).toBe(12);
    expect(parseLeadTime(0)).toBe(0);
    for (const bad of [-1, 1.5, 36501, 'abc', '', null, undefined, '2 weeks']) expect(parseLeadTime(bad), String(bad)).toBeNull();
    expect(parseLeadTime(36500)).toBe(36500);
  });

  it('R-SCH-24 derives the start as end minus lead time, without +1', () => {
    expect(derivedStart(E0, 9, null)).toBe('2027-01-01');
    expect(derivedStart(E0, '', 30)).toBe('2026-12-11');
    expect(derivedStart(E0, '', '')).toBe(E0);
    expect(derivedStart(E0, 0, 30)).toBe(E0);
    expect(derivedStart(E0, 'abc', 5)).toBe('2027-01-05');
    expect(derivedStart(null, 9, 30)).toBeNull();
    expect(derivedStart('', '9', '')).toBeNull();
    expect(effectiveLead('', '')).toBeNull();
    expect(effectiveLead('7', '12')).toBe(7);
    expect(effectiveLead('-1', '12')).toBe(12);
  });

  it('R-SCH-25 inverts a start typed into a lead time or an end', () => {
    expect(leadFromStart('2027-01-01', E0)).toEqual({ days: 9, problem: '' });
    expect(leadFromStart(E0, E0)).toEqual({ days: 0, problem: '' });
    expect(leadFromStart('2027-01-11', E0).problem).toBe(P.startAfterEnd);
    expect(leadFromStart(addDays(E0, -36500), E0).problem).toBe('');
    expect(leadFromStart(addDays(E0, -36501), E0).problem).toBe(P.startTooEarly);
    expect(endFromStart('2027-01-01', 9, null)).toEqual({ end: E0, zeroLead: false, problem: '' });
    expect(endFromStart('2027-01-01', '', 30).end).toBe('2027-01-31');
    expect(endFromStart('2027-01-01', '', '')).toEqual({ end: '2027-01-01', zeroLead: true, problem: '' });
  });

  it('R-SCH-25 an end past the last day of the calendar is refused, a year of five digits is no date', () => {
    expect(endFromStart('9999-12-01', 30, null)).toMatchObject({ end: '9999-12-31', problem: '' });
    expect(endFromStart('9999-12-02', 30, null)).toMatchObject({ end: null, problem: P.endOutOfRange });
  });

  it('counts a field as given only when typed and changed', () => {
    expect(isGiven(false, '2027-01-05', '2027-01-01', true)).toBe(false);
    expect(isGiven(true, '2027-01-01', '2027-01-01', true)).toBe(false);
    expect(isGiven(true, '2027-01-05', '2027-01-01', true)).toBe(true);
    expect(isGiven(true, '', '2027-01-01', true)).toBe(true);
    expect(isGiven(true, '9', 9, false)).toBe(false);
    expect(isGiven(true, '', 9, false)).toBe(true);
  });
});

describe('work item dates: arbitration at save (R-SCH-27)', () => {
  type Row = [string, boolean, boolean, boolean, unknown, unknown, unknown, unknown, unknown, DateProblem, string | null, number | null];
  const rows: Row[] = [
    ['nothing given', false, false, false, '2027-01-01', E0, '9', E0, 30, '', E0, 9],
    ['start alone: lead = end - start', true, false, false, '2027-01-05', E0, '9', E0, 30, '', E0, 5],
    ['start and end: lead = end - start', true, true, false, '2027-01-05', '2027-01-20', '9', E0, 30, '', '2027-01-20', 15],
    ['three given, in agreement', true, true, true, '2027-01-05', '2027-01-20', '15', E0, 30, '', '2027-01-20', 15],
    ['three given, in disagreement', true, true, true, '2027-01-05', '2027-01-20', '3', E0, 30, P.disagree, null, null],
    ['start and lead, the end kept, in disagreement', true, false, true, '2027-01-05', E0, '3', E0, 30, P.disagree, null, null],
    ['start and lead, the end kept, in agreement', true, false, true, '2027-01-05', E0, '5', E0, 30, '', E0, 5],
    ['start after the end', true, false, false, '2027-01-15', E0, '9', E0, 30, P.startAfterEnd, null, null],
    ['start without end: end = start + lead', true, false, false, '2027-01-05', '', '9', '', 30, '', '2027-01-14', 9],
    ['start without end, blank lead: + default', true, false, false, '2027-01-05', '', '', '', 30, '', '2027-02-04', null],
    ['start without end nor lead: lead 0, end = start', true, false, false, '2027-01-05', '', '', '', '', '', '2027-01-05', 0],
    ['an end the form computed is not fixed', true, false, false, '2027-01-05', '2027-01-30', '9', '', 30, '', '2027-01-14', 9],
    ['lead equal to the default stays blank', true, false, false, '2026-12-11', E0, '', E0, 30, '', E0, null],
    ['lead alone: the start follows', false, false, true, '2027-01-01', E0, '4', E0, 30, '', E0, 4],
    ['end alone: the start follows', false, true, false, '2027-01-01', '2027-02-01', '9', E0, 30, '', '2027-02-01', 9],
    ['start given but not a date: follows', true, false, false, 'abc', E0, '9', E0, 30, '', E0, 9],
    ['an end that is a text: refused', true, true, false, '2027-01-05', 'TBD', '9', E0, 30, P.endNotADate, null, null],
    ['no end, a lead time that is a text: refused', true, false, false, '2027-01-05', '', '2 weeks', '', '', P.leadNotDays, null, null],
  ];
  it.each(rows)('R-SCH-27 open item, %s', (_label, sg, eg, lg, start, end, lead, endAtOpening, defaultLead, problem, endWanted, leadWanted) => {
    const out = resolveEntry({ startGiven: sg, endGiven: eg, leadGiven: lg, start, end, lead, endAtOpening, defaultLead, closed: false });
    expect(out.problem).toBe(problem);
    expect(out.end).toBe(endWanted);
    expect(out.lead).toBe(leadWanted);
    expect(out.writeStart).toBe(false);
  });

  it('R-SCH-27 a closed item stores the start typed, even after its end', () => {
    const base = { endGiven: false, leadGiven: false, end: E0, lead: '9', endAtOpening: E0, defaultLead: 30, closed: true };
    expect(resolveEntry({ ...base, startGiven: true, start: '2027-01-03' })).toMatchObject({ problem: '', writeStart: true, start: '2027-01-03', lead: 9 });
    expect(resolveEntry({ ...base, startGiven: true, start: '' })).toMatchObject({ writeStart: true, start: null });
    expect(resolveEntry({ ...base, startGiven: false, start: '2027-01-03' }).writeStart).toBe(false);
    expect(resolveEntry({ ...base, startGiven: true, start: '2027-01-30' }).problem).toBe('');
  });

  it('R-SCH-26 an end typed alone keeps the start shown: the lead time follows', () => {
    expect(leadKeepingStart('2027-01-01', '2027-01-20', '9', 30)).toBe(19);
    expect(leadKeepingStart('2027-01-01', '2027-01-04', '9', 30)).toBe(3);
    expect(leadKeepingStart('2027-01-05', '2027-01-02', '9', 30)).toBe(0);
    expect(leadKeepingStart('2027-01-01', E0, '9', 30)).toBeUndefined();
    expect(leadKeepingStart('2026-12-11', E0, '9', 30)).toBe(30);
    expect(leadKeepingStart('2026-12-11', E0, '', 30)).toBeUndefined();
    expect(leadKeepingStart('2026-12-11', '2027-01-12', '', 30)).toBe(32);
    expect(leadKeepingStart('', E0, '9', 30)).toBeUndefined();
    expect(leadKeepingStart('2027-01-01', E0, '2 weeks', 30)).toBeUndefined();
    expect(leadKeepingStart('1900-01-01', '2027-01-01', '9', 30)).toBeUndefined();
    expect(leadKeepingStart(E0, E0, '', '')).toBeUndefined();
    expect(leadKeepingStart(E0, '2027-01-15', '', '')).toBe(5);
    const form = { startGiven: false, endGiven: true, leadGiven: false, start: '2027-01-11', end: '2027-01-20', lead: '9', endAtOpening: E0, defaultLead: 30, closed: false };
    expect(resolveEntry({ ...form, startAtOpening: '2027-01-01' })).toMatchObject({ problem: '', end: '2027-01-20', lead: 19 });
    expect(resolveEntry({ ...form, lead: '4', leadGiven: true, startAtOpening: '2027-01-01' }).lead).toBe(4);
    expect(resolveEntry(form).lead).toBe(9);
    expect(resolveEntry({ ...form, leadTyped: true, startAtOpening: '2027-01-01' }).lead).toBe(9);
  });
});

describe('work item dates: live form (F-SCH-14, R-SCH-28)', () => {
  const S0 = '2027-01-01';
  type Row = [string, 'start' | 'end' | 'lead', boolean, boolean, string, string, string, string, string, string, string, string, string];
  const rows: Row[] = [
    ['end typed: the start follows', 'end', false, true, S0, E0, '30', S0, '2027-01-20', '9', '2027-01-11', '2027-01-20', '9'],
    ['start typed: the lead time', 'start', true, false, S0, E0, '30', '2027-01-05', E0, '9', '2027-01-05', E0, '5'],
    ['end after a start typed: the lead time', 'end', true, true, S0, E0, '30', '2027-01-05', '2027-01-20', '5', '2027-01-05', '2027-01-20', '15'],
    ['lead time with a fixed end: the start follows', 'lead', true, false, S0, E0, '30', '2027-01-05', E0, '3', '2027-01-07', E0, '3'],
    ['start without end: + default', 'start', true, false, '', '', '30', '2027-01-05', '', '', '2027-01-05', '2027-02-04', ''],
    ['start without end nor lead: lead 0', 'start', true, false, '', '', '', '2027-01-05', '', '', '2027-01-05', '2027-01-05', '0'],
    ['lead time with a computed end: the end', 'lead', true, false, '', '', '30', '2027-01-05', '2027-02-04', '10', '2027-01-05', '2027-01-15', '10'],
    ['start cleared: derived again', 'start', true, false, S0, E0, '30', '', E0, '9', S0, E0, '9'],
    ['an end that does not read: nothing', 'end', false, true, S0, E0, '30', S0, 'xx', '9', S0, 'xx', '9'],
    ['start after the end: left for the save', 'start', true, false, S0, E0, '30', '2027-01-15', E0, '9', '2027-01-15', E0, '9'],
    ['lead equal to the default stays blank', 'start', true, false, S0, E0, '30', '2026-12-11', E0, '', '2026-12-11', E0, ''],
    ['R-SCH-28 no end: the start held stays', 'lead', false, false, S0, '', '30', S0, '', '5', S0, '', '5'],
    ['R-SCH-28 end cleared: the opening start stays', 'end', false, true, S0, E0, '30', '2027-01-07', '', '3', S0, '', '3'],
    ['R-SCH-28 no end, a new item: no start', 'lead', false, false, '', '', '30', '2027-01-07', '', '3', '', '', '3'],
  ];
  it.each(rows)('F-SCH-14 %s', (_label, changed, startTyped, endTyped, startAtOpening, endAtOpening, defaultLead, start, end, lead, s, e, l) => {
    expect(shownDates({ changed, startTyped, endTyped, startAtOpening, endAtOpening, defaultLead, start, end, lead })).toEqual({ start: s, end: e, lead: l });
  });

  it('F-SCH-14 an end typed keeps the start shown unless the lead time was typed', () => {
    const base = { changed: 'end' as const, startTyped: false, endTyped: true, startAtOpening: S0, endAtOpening: E0, defaultLead: '30', start: S0, end: '2027-01-20' };
    expect(shownDates({ ...base, lead: '9', leadTyped: false })).toEqual({ start: S0, end: '2027-01-20', lead: '19' });
    expect(shownDates({ ...base, lead: '4', leadTyped: true })).toEqual({ start: '2027-01-16', end: '2027-01-20', lead: '4' });
  });
});

describe('work item dates: conversions (R-SCH-29, R-SCH-30)', () => {
  const S0 = '2027-01-01';
  type Row = [string, boolean, unknown, unknown, unknown, unknown, boolean, boolean, Conversion, string | null, number | null];
  const rows: Row[] = [
    ['closed: untouched', false, S0, E0, 5, '', false, false, 'none', null, null],
    ['no start: nothing', true, null, E0, 5, '', false, false, 'none', null, null],
    ['already end - lead', true, S0, E0, 9, '', false, false, 'same', null, null],
    ['already end - default', true, S0, E0, '', 9, false, false, 'same', null, null],
    ['blank lead: lead = end - start', true, S0, E0, '', 30, false, false, 'lead', null, 9],
    ['typed lead in disagreement: kept (b)', true, S0, E0, 5, '', false, false, 'conflict', null, null],
    ['typed lead in disagreement, replaced (b)', true, S0, E0, 5, '', false, true, 'lead', null, 9],
    ['start after the end: refused', true, '2027-01-15', E0, '', '', false, true, 'refused', null, null],
    ['too far before the end: refused', true, addDays(E0, -36501), E0, '', '', false, true, 'refused', null, null],
    ['start not a date: refused', true, 'soon', E0, 9, '', false, false, 'refused', null, null],
    ['start not a date, no end: left (a)', true, 'soon', null, 9, '', false, false, 'noEnd', null, null],
    ['start not a date, no end, ends created: refused', true, 'soon', null, 9, '', true, false, 'refused', null, null],
    ['end a text: left as it is', true, S0, 'TBD', 9, '', true, true, 'text', null, null],
    ['lead a text: left as it is', true, S0, E0, '2 weeks', 30, false, true, 'text', null, null],
    ['lead a text, start after the end: left as it is', true, '2027-01-15', E0, '2 weeks', 30, false, false, 'text', null, null],
    ['no end: left (a)', true, S0, null, 9, '', false, false, 'noEnd', null, null],
    ['no end: end = start + lead (a)', true, S0, null, 9, '', true, false, 'end', E0, null],
    ['no end, blank lead: + default (a)', true, S0, null, '', 30, true, false, 'end', '2027-01-31', null],
    ['no end nor lead: lead 0, end = start (a)', true, S0, null, '', '', true, false, 'end', S0, 0],
    ['no end, a lead that is a text: left (a)', true, S0, null, '2 weeks', '', true, false, 'text', null, null],
  ];
  it.each(rows)('R-SCH-30 %s', (_label, open, start, end, lead, defaultLead, createsEnds, replacesLeads, verdict, endWanted, leadWanted) => {
    const settings = { createsEnds, replacesLeads };
    const out = convertRow(open, start, end, lead, defaultLead, settings);
    expect(out).toEqual({ verdict, end: endWanted, lead: leadWanted });
    if (verdict === 'lead' || verdict === 'end') {
      const nextEnd = out.end ?? end;
      const nextLead = out.lead ?? lead;
      expect(derivedStart(nextEnd, nextLead, defaultLead)).toBe(start);
      expect(convertRow(open, start, nextEnd, nextLead, defaultLead, settings).verdict).toBe('same');
    }
  });

  it('R-SCH-29 stores the derived start of an open item, and leaves a start without end', () => {
    expect(storedStart(true, S0, E0, 9, null)).toBeUndefined();
    expect(storedStart(true, null, E0, 9, null)).toBe(S0);
    expect(storedStart(true, '2027-01-03', E0, 9, null)).toBe(S0);
    expect(storedStart(true, S0, null, 9, null)).toBeUndefined();
    expect(storedStart(true, null, null, 9, null)).toBeUndefined();
    expect(storedStart(false, '2027-01-03', E0, 9, null)).toBeUndefined();
    expect(storedStart(true, '2027-01-03', E0, '2 weeks', null)).toBeUndefined();
  });
});
