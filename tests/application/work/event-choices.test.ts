// R-SCH-76: the choices of the form of a project event — port of
// Tst_ProjectEvent.TestMonths and TestChoices, then the lists the Tracker
// pack gives through the application (its words, its PN Levels, its seven
// expense categories).
import { describe, expect, it } from 'vitest';
import { eventFormChoices, eventChoiceWords } from '../../../src/application/work/events';
import {
  categoryChoiceText, choiceCategory, choiceLine, choiceMonth, eventCategoryChoices, eventFilterMonthChoices, eventLineChoices,
  eventMonthChoices, EVENT_MONTHS_AFTER, EVENT_MONTHS_BEFORE, filterMonthText, isCategoryChoice, lineChoiceText, monthCaption,
  monthChoiceText, parseEventMonth, type EventChoiceWords,
} from '../../../src/domain/work/event-choices';
import { trackerFixture } from './support';

const W: EventChoiceWords = { noMonth: '(no budget month)', everyMonth: '(every budget month)', rootLevel: '(project level)', noCategory: '(no category)' };
const SEVEN = ['SUBSTANTIATION', 'QUALITY', 'TRAVEL_EXPENSES', 'TOOLING', 'RAW_MATERIALS', 'ENGINEERING', 'OTHER'];

describe('the months of a project event (R-SCH-76, Tst_ProjectEvent.TestMonths)', () => {
  it('captions and reads a month: "Nov 2026" in any case, "2026-11", a date', () => {
    expect(monthCaption('2026-11')).toBe('Nov 2026');
    expect(monthCaption('2026-11-17')).toBe('Nov 2026');
    expect(monthCaption('')).toBe('');
    expect(parseEventMonth('Nov 2026')).toBe('2026-11');
    expect(parseEventMonth(' jan  2027 ')).toBe('2027-01');
    expect(parseEventMonth('2026-02')).toBe('2026-02');
    expect(parseEventMonth('2026-02-17')).toBe('2026-02');
    expect(parseEventMonth('Nox 2026')).toBeNull();
    expect(parseEventMonth('anF 2026')).toBeNull();
    expect(parseEventMonth('')).toBeNull();
    expect(choiceMonth(W.noMonth, W)).toEqual({ ok: true, month: '' });
    expect(choiceMonth(W.everyMonth, W)).toEqual({ ok: true, month: '' });
    expect(choiceMonth('Nov 2026', W)).toEqual({ ok: true, month: '2026-11' });
    expect(choiceMonth('Nox 2026', W).ok).toBe(false);
  });

  it('lists "none", then 36 months before today to 24 after; the month of the event is kept in its place', () => {
    const choices = eventMonthChoices('2026-12-04', null, W);
    expect(choices).toHaveLength(EVENT_MONTHS_BEFORE + EVENT_MONTHS_AFTER + 2);
    expect(choices[0]).toEqual({ value: '', label: '(no budget month)' });
    expect(choices[1]).toEqual({ value: '2023-12', label: 'Dec 2023' });
    expect(choices[choices.length - 1]!.label).toBe('Dec 2028');
    expect(eventMonthChoices('2026-12-04', '2020-05', W)[1]!.label).toBe('May 2020');
    const later = eventMonthChoices('2026-12-04', '2031-01', W);
    expect(later[later.length - 1]!.label).toBe('Jan 2031');
    expect(eventMonthChoices('2026-12-04', '2026-11', W)).toHaveLength(EVENT_MONTHS_BEFORE + EVENT_MONTHS_AFTER + 2);
    expect(eventFilterMonthChoices('2026-12-04', null, W)[0]!.label).toBe('(every budget month)');
    expect(monthChoiceText('', W)).toBe('(no budget month)');
    expect(monthChoiceText('2026-11-09', W)).toBe('Nov 2026');
    expect(filterMonthText(null, W)).toBe('(every budget month)');
  });
});

describe('the PN Levels and categories of a project event (R-SCH-76, Tst_ProjectEvent.TestChoices)', () => {
  it('lists the project level, then the living lines, then the line of the event deleted since', () => {
    const choices = eventLineChoices(['123', ' 456 '], '', W);
    expect(choices).toEqual(['(project level)', '123', '456']);
    expect(eventLineChoices(['123', ' 456 '], '789', W)).toHaveLength(4);
    expect(eventLineChoices(['123', ' 456 '], '456', W)).toHaveLength(3);
    expect(choiceLine('(project level)', W)).toBe('');
    expect(choiceLine(' 123 ', W)).toBe('123');
    expect(lineChoiceText('', W)).toBe('(project level)');
  });

  it('lists "no category", then the seven categories; a category is stored in upper case', () => {
    const choices = eventCategoryChoices(SEVEN, W);
    expect(choices).toHaveLength(8);
    expect(choices[0]).toBe('(no category)');
    expect(choiceCategory('(no category)', W)).toBe('');
    expect(choiceCategory('tooling', W)).toBe('TOOLING');
    expect(categoryChoiceText(' tooling ', W)).toBe('TOOLING');
    expect(isCategoryChoice('Travel_Expenses', SEVEN, W)).toBe(true);
    expect(isCategoryChoice('FOOD', SEVEN, W)).toBe(false);
    expect(isCategoryChoice('Travel', SEVEN, W)).toBe(false);
    expect(isCategoryChoice('', SEVEN, W)).toBe(true);
  });
});

describe('the choices the Tracker gives the form of an event (R-SCH-76)', () => {
  it('words the first items as the Tracker, lists the months around today, the PN Levels of the project and the seven categories', async () => {
    const f = await trackerFixture();
    expect(eventChoiceWords(f.ws)).toEqual(W);
    const choices = eventFormChoices(f.ws, f.project.id);
    // The clock of the fixture: 2027-01-15.
    expect(choices.months).toHaveLength(62);
    expect(choices.months[0]).toEqual({ value: '', label: '(no budget month)' });
    expect(choices.months[1]).toEqual({ value: '2024-01', label: 'Jan 2024' });
    expect(choices.months[61]).toEqual({ value: '2029-01', label: 'Jan 2029' });
    expect(choices.filterMonths[0]!.label).toBe('(every budget month)');
    expect(choices.lines).toEqual([{ value: '', label: '(project level)' }, { value: f.x1.id, label: '0332417130' }, { value: f.x2.id, label: '0332417131' }]);
    expect(choices.categories.map((choice) => choice.value)).toEqual(['', ...SEVEN]);
    expect(choices.categories[0]!.label).toBe('(no category)');
  });

  it('keeps the month and the PN Level of the event edited: a month out of the range, a PN Level deleted since', async () => {
    const f = await trackerFixture();
    const id = f.ws.store.tx({ label: 'Add Project Event' }, (w) => w.insert('projectEvent', {
      project: f.project.id, eventDate: '2020-05-12', budgetMonth: '2020-05', transition: f.x2.id, expenseCategory: 'tooling', description: 'Tool broke',
    }).id);
    // R-SCH-76: the category is stored in upper case.
    expect(f.get('projectEvent', id).expenseCategory).toBe('TOOLING');
    f.ws.store.softDelete('transition', [f.x2.id], { label: 'Delete PN Level' });
    const choices = eventFormChoices(f.ws, f.project.id, id);
    expect(choices.months[1]).toEqual({ value: '2020-05', label: 'May 2020' });
    expect(choices.months).toHaveLength(63);
    expect(choices.lines.map((line) => line.label)).toEqual(['(project level)', '0332417130', '0332417131']);
    expect(choices.lines[2]!.value).toBe(f.x2.id);
    expect(eventFormChoices(f.ws, f.project.id).lines).toHaveLength(2);
  });
});
