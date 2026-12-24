// Cells and modes of the matrix: the VBA cases of Tst_Smx (TestEntries, TestCellValues, TestLeadTime,
// TestClearedKind, TestDeadline, TestViews) and Tst_Views (TestModes) as oracles.
import { describe, expect, it } from 'vitest';
import {
  blankKeepsRecord, classifyEntry, clearedKind, closedWord, combineDeadline, dateCell, deadlineCell, leadCell, subItemOwnsDate, textCell, textFromCell,
} from '../../../src/domain/matrix/cells';
import { baseMode, chooseMode, chooseSubItems, modeFromText, modeLabel, modeText, normalMode, servedMode, showsField } from '../../../src/domain/matrix/modes';
import { PLAIN_WORDS as W, type MatrixMode } from '../../../src/domain/matrix/options';

const MODES: MatrixMode[] = [
  { key: 'dates', label: 'Dates', kind: 'end', priority: 0 },
  { key: 'deadline', label: 'Next Deadline', kind: 'deadline', priority: 1, withoutSubItems: true },
  { key: 'cost', label: 'Forecasted Cost', kind: 'amount', field: 'cost', priority: 2, noDeadlineColors: true, total: 'Total Forecasted Cost' },
  { key: 'lead', label: 'Lead Time', kind: 'lead', priority: 3, noDeadlineColors: true },
  { key: 'comments', label: 'Comments', kind: 'text', field: 'comments', priority: 4 },
];
const served = (on: string[], subItems = false): string => servedMode(MODES, { on, subItems }).key;
const STATUSES = ['OPEN', 'IN PROGRESS', 'BLOCKED', 'COMPLETED', 'CANCELLED'];
const resolve = (text: string): string | undefined => STATUSES.find((status) => status.toLowerCase() === text.toLowerCase());

describe('modes (R-SMX-26, R-SMX-27, C-SMX-21)', () => {
  it('R-SMX-26 serves the highest priority asked: Comments > Lead Time > Forecasted Cost > Next Deadline > Dates', () => {
    expect(served(['comments', 'deadline'])).toBe('comments');
    expect(served(['deadline'])).toBe('deadline');
    expect(served(['deadline'], true)).toBe('dates');
    expect(served(['deadline', 'lead'])).toBe('lead');
    expect(served(['comments', 'lead'])).toBe('comments');
    expect(served(['lead'], true)).toBe('lead');
    expect(served(['deadline', 'cost'])).toBe('cost');
    expect(served(['lead', 'cost'])).toBe('lead');
    expect(served(['comments', 'cost'])).toBe('comments');
    expect(served(['cost'], true)).toBe('cost');
    expect(served([])).toBe('dates');
    expect(baseMode(MODES).key).toBe('dates');
  });

  it('R-SMX-26 labels the information line: plain dates unlabelled, every mode named with the sub-item columns', () => {
    const label = (key: string, subItems: boolean): string => modeLabel(MODES, MODES.find((mode) => mode.key === key)!, subItems, 'Showing:', 'Tasks');
    expect(label('dates', false)).toBe('');
    expect(label('dates', true)).toBe('Showing: Dates + Tasks');
    expect(label('lead', false)).toBe('Showing: Lead Time');
    expect(label('lead', true)).toBe('Showing: Lead Time + Tasks');
    expect(label('cost', true)).toBe('Showing: Forecasted Cost + Tasks');
    expect(showsField(MODES[3]!)).toBe(true);
    expect(showsField(MODES[4]!)).toBe(true);
    expect(showsField(MODES[2]!)).toBe(true);
    expect(showsField(MODES[1]!)).toBe(false);
  });

  it('C-SMX-21 writes and reads the mode text of a saved view, never Next Deadline with the tasks', () => {
    const text = (on: string[], subItems = false): string => modeText(MODES, { on, subItems }, 'Tasks');
    expect(text([])).toBe('Dates');
    expect(text(['deadline'])).toBe('Next Deadline');
    expect(text(['comments', 'deadline'])).toBe('Comments');
    expect(text(['deadline'], true)).toBe('Dates + Tasks');
    expect(text(['comments'], true)).toBe('Comments + Tasks');
    expect(text(['deadline', 'lead'])).toBe('Lead Time');
    expect(text(['lead'], true)).toBe('Lead Time + Tasks');
    expect(text(['cost'], true)).toBe('Forecasted Cost + Tasks');
    expect(modeFromText(MODES, ' comments+TASKS ', 'Tasks')).toMatchObject({ mode: { key: 'comments' }, subItems: true });
    expect(modeFromText(MODES, 'Next Deadline', 'Tasks')).toMatchObject({ mode: { key: 'deadline' }, subItems: false });
    expect(modeFromText(MODES, 'Gantt', 'Tasks')).toBeUndefined();
    expect(modeFromText(MODES, 'Next Deadline + Tasks', 'Tasks')).toBeUndefined();
    expect(modeFromText(MODES, ' lead time + tasks ', 'Tasks')).toMatchObject({ mode: { key: 'lead' }, subItems: true });
    expect(normalMode(MODES, 'dates + tasks', 'Tasks')).toBe('Dates + Tasks');
    expect(normalMode(MODES, '', 'Tasks')).toBe('Dates');
    expect(normalMode(MODES, 'LEADTIME', 'Tasks')).toBe('Lead Time');
    expect(normalMode(MODES, 'FORECASTEDCOST', 'Tasks')).toBe('Forecasted Cost');
  });

  it('F-SMX-06, F-SMX-10, R-SMX-27, C-SCH-48 choosing Next Deadline turns the task columns off; turning them on serves the dates', () => {
    expect(chooseMode(MODES, 'deadline', true)).toEqual({ mode: 'deadline', subItems: false, subItemsTurnedOff: true });
    expect(chooseMode(MODES, 'comments', true)).toEqual({ mode: 'comments', subItems: true, subItemsTurnedOff: false });
    expect(chooseSubItems(MODES, 'deadline', true)).toEqual({ mode: 'dates', subItems: true });
    expect(chooseSubItems(MODES, 'lead', true)).toEqual({ mode: 'lead', subItems: true });
  });
});

describe('cell values (R-SMX-17..21, R-SMX-25)', () => {
  it('R-SMX-18 a closed item reads its state, an open one its date, else Missing', () => {
    expect(dateCell('done', '2026-01-02', W)).toEqual({ value: 'Completed', state: 'done' });
    expect(dateCell(null, '2026-01-02T12:00:00', W)).toEqual({ value: '2026-01-02', date: true });
    expect(dateCell(null, null, W)).toEqual({ value: 'Missing', state: 'missing' });
    expect(dateCell('cancelled', null, W).value).toBe('Cancelled');
    expect(closedWord(null, W)).toBe('');
  });

  it('R-SMX-19 combines the deadline: the earlier date; the task owns it when strictly earlier or alone', () => {
    expect(combineDeadline('2026-01-05', '2026-01-09')).toBe('2026-01-05');
    expect(combineDeadline(null, '2026-01-09')).toBe('2026-01-09');
    expect(combineDeadline(null, null)).toBeNull();
    expect(subItemOwnsDate('2026-01-05', '2026-01-09')).toBe(true);
    expect(subItemOwnsDate('2026-01-09', '2026-01-09')).toBe(false);
    expect(subItemOwnsDate('2026-01-09', null)).toBe(true);
    expect(deadlineCell(null, '2026-01-09', '2026-01-05', W)).toEqual({ value: '2026-01-05', date: true });
    expect(deadlineCell('done', '2026-01-09', '2026-01-05', W).state).toBe('done');
    expect(deadlineCell(null, null, null, W).state).toBe('missing');
  });

  it('R-SMX-20 shows the comment or its marker; the marker typed back is no comment', () => {
    expect(textCell(null, '  ', W)).toEqual({ value: '(no comment)', state: 'noText' });
    expect(textCell('done', 'ok', W)).toEqual({ value: 'ok', state: 'done' });
    expect(textFromCell('(No Comment)', W)).toBe('');
    expect(textFromCell(' ok ', W)).toBe('ok');
  });

  it('R-SMX-21 shows the own lead time, else the default of the type told apart, else nothing', () => {
    expect(leadCell(null, 10, 10, 7)).toEqual({ value: 10 });
    expect(leadCell(null, 0, 0, 7)).toEqual({ value: 0 });
    expect(leadCell(null, '', null, 7)).toEqual({ value: 7, state: 'default' });
    expect(leadCell(null, '  ', null, null)).toEqual({ value: null });
    expect(leadCell(null, ' abc ', null, 5)).toEqual({ value: 'abc' });
    expect(leadCell('done', null, null, 7)).toEqual({ value: 7, state: 'done' });
  });
});

describe('entries (R-SMX-43, R-SMX-63, R-SMX-64)', () => {
  it('R-SMX-43 classifies: blank, a status whatever its case before a date, a date, else invalid', () => {
    expect(classifyEntry('  ', resolve)).toEqual({ kind: 'blank' });
    expect(classifyEntry('completed', resolve)).toEqual({ kind: 'status', status: 'COMPLETED' });
    expect(classifyEntry('2026-03-15', resolve)).toEqual({ kind: 'date', date: '2026-03-15' });
    expect(classifyEntry('15-03-2026', resolve)).toEqual({ kind: 'date', date: '2026-03-15' });
    expect(classifyEntry('soon', resolve)).toEqual({ kind: 'invalid' });
    expect(classifyEntry('1999-12-31', resolve)).toEqual({ kind: 'invalid' });
  });

  it('R-SMX-63 decides Delete by what the cell showed; R-SMX-64 a pasted blank keeps a closed record', () => {
    const missing = dateCell(null, null, W);
    const done = dateCell('done', null, W);
    const dated = dateCell(null, '2026-12-01', W);
    expect(clearedKind(false, false, missing)).toBe('none');
    expect(clearedKind(true, false, missing)).toBe('state');
    expect(clearedKind(true, false, done)).toBe('state');
    expect(clearedKind(true, false, dateCell('cancelled', null, W))).toBe('state');
    expect(clearedKind(true, false, dated)).toBe('date');
    expect(clearedKind(true, true, missing)).toBe('field');
    expect(blankKeepsRecord(false, done)).toBe(true);
    expect(blankKeepsRecord(false, dated)).toBe(false);
    expect(blankKeepsRecord(false, missing)).toBe(false);
    expect(blankKeepsRecord(true, done)).toBe(false);
  });
});

import { cellState, deadlineState, lookOf } from '../../../src/domain/matrix/formats';
import { DEFAULT_LOOKS } from '../../../src/domain/matrix/options';

describe('conditional format of a cell', () => {
  it('F-SMX-38, R-SMX-35, C-SMX-44 the state first; then a date late before today, soon within the days of the option; never in a mode without deadline colours', () => {
    expect(deadlineState('2027-01-14', '2027-01-15', 14)).toBe('late');
    expect(deadlineState('2027-01-15', '2027-01-15', 14)).toBe('soon');
    expect(deadlineState('2027-01-29', '2027-01-15', 14)).toBe('soon');
    expect(deadlineState('2027-01-30', '2027-01-15', 14)).toBeUndefined();
    expect(cellState({ value: 'Completed', state: 'done' }, {}, '2027-01-15', 14)).toBe('done');
    expect(cellState({ value: '2027-01-10', date: true }, {}, '2027-01-15', 14)).toBe('late');
    expect(cellState({ value: '2027-01-10', date: true }, { noDeadlineColors: true }, '2027-01-15', 14)).toBeUndefined();
    expect(cellState({ value: 30, state: 'default' }, { noDeadlineColors: true }, '2027-01-15', 14)).toBe('default');
    expect(cellState({ value: 'text' }, {}, '2027-01-15', 14)).toBeUndefined();
    expect(lookOf(DEFAULT_LOOKS, 'late')).toMatchObject({ background: '#FFCDCE' });
    expect(lookOf(DEFAULT_LOOKS, undefined)).toBeUndefined();
  });
});
