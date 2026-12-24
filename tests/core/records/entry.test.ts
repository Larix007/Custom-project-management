import { describe, expect, it } from 'vitest';
import { editText, formatValue, parseColor, parseEntry, type Entry } from '../../../src/core/records';
import type { FieldDef } from '../../../src/core/model/schema';
import { fieldOf, fixture } from './fixture';

const value = (entry: Entry): unknown => {
  if (!entry.ok) throw new Error(`refused: ${entry.problem}`);
  return entry.value;
};
const problem = (entry: Entry): string => (entry.ok ? '' : entry.problem);
const field = (kind: FieldDef['kind'], extra: Partial<FieldDef> = {}): FieldDef => ({ key: 'f', label: 'Field', kind, ...extra });

describe('parseEntry: one reading of a typed value for forms, cells and pasted blocks', () => {
  it('reads an empty entry as nothing, never as zero', () => {
    expect(value(parseEntry(field('money'), ''))).toBeNull();
    expect(value(parseEntry(field('money'), '0'))).toBe(0);
    expect(value(parseEntry(field('integer'), '   '))).toBeNull();
    expect(value(parseEntry(field('text'), '  '))).toBeNull();
    expect(value(parseEntry(field('multilist'), ''))).toEqual([]);
  });

  it('reads amounts in whole cents with a point or a comma', () => {
    expect(value(parseEntry(field('money'), '1 500,50'))).toBe(150050);
    expect(value(parseEntry(field('money'), '$1,200.00'))).toBe(120000);
    expect(value(parseEntry(field('money'), '-75'))).toBe(-7500);
  });

  it('refuses an ambiguous number with the wording of the Tracker (R-SCH-85)', () => {
    const entry = parseEntry(field('number', { label: 'Estimate' }), '12,000');
    expect(problem(entry)).toContain("'Estimate' 12,000 is ambiguous");
    expect(entry.ok ? '' : entry.code).toBe('ENTRY_AMBIGUOUS');
    expect(problem(parseEntry(field('number', { label: 'Estimate' }), 'abc'))).toBe("'Estimate' must be a number.");
  });

  it('refuses a decimal in a whole-number field', () => {
    expect(value(parseEntry(field('integer'), '12'))).toBe(12);
    expect(problem(parseEntry(field('integer', { label: 'Lead time' }), '1.5'))).toBe("'Lead time' must be a whole number.");
  });

  it('reads dates in the accepted writings and refuses the others', () => {
    expect(value(parseEntry(field('date'), '2026-03-09'))).toBe('2026-03-09');
    expect(value(parseEntry(field('date'), '09/03/2026'))).toBe('2026-03-09');
    expect(problem(parseEntry(field('date', { label: 'Due' }), 'soon')))
      .toBe("Due: 'soon' is not a date. Enter it as yyyy-mm-dd, or leave it empty.");
  });

  it('reads months, booleans and percentages', () => {
    expect(value(parseEntry(field('month'), '2026-03'))).toBe('2026-03');
    expect(value(parseEntry(field('month'), '2026-03-15'))).toBe('2026-03');
    expect(value(parseEntry(field('bool'), 'Oui'))).toBe(true);
    expect(value(parseEntry(field('bool'), 'no'))).toBe(false);
    expect(value(parseEntry(field('bool'), true))).toBe(true);
    expect(problem(parseEntry(field('bool', { label: 'Active' }), 'maybe'))).toBe('Active: type Yes or No.');
    expect(value(parseEntry(field('percent'), '12,5 %'))).toBe(12.5);
  });

  it('resolves a list value to the spelling of the list, and keeps a free value of an open list', () => {
    const { lists } = fixture();
    const status = fieldOf('project', 'status');
    expect(value(parseEntry(status, 'in progress', { lists }))).toBe('IN_PROGRESS');
    expect(problem(parseEntry(status, 'nope', { lists }))).toBe("Status: 'nope' is not in the list.");
    expect(value(parseEntry(field('list', { list: 'SOURCE' }), 'Mail', { lists }))).toBe('Mail');
  });

  it('reads a reference by id, by label or by key, and refuses an ambiguous or unknown name', () => {
    const owner = fieldOf('project', 'owner');
    const refs = () => [
      { id: 'p1', label: 'Ada Lovelace', keys: ['AL'] }, { id: 'p2', label: 'Alan Turing' }, { id: 'p3', label: 'alan turing' },
    ];
    expect(value(parseEntry(owner, 'p1', { refs }))).toBe('p1');
    expect(value(parseEntry(owner, 'ada lovelace', { refs }))).toBe('p1');
    expect(value(parseEntry(owner, 'al', { refs }))).toBe('p1');
    expect(problem(parseEntry(owner, 'Alan Turing', { refs }))).toContain('names 2 elements');
    expect(problem(parseEntry(owner, 'Grace', { refs }))).toBe("Owner: 'Grace' was not found.");
  });

  it('reads several values separated by semicolons, once each', () => {
    const { lists } = fixture();
    expect(value(parseEntry(field('multilist', { list: 'STATUS' }), 'open; done; OPEN', { lists }))).toEqual(['OPEN', 'DONE']);
  });
});

describe('parseColor (C-APP-62)', () => {
  it('accepts #RRGGBB, "R, G, B" and a whole number with red in the low byte', () => {
    expect(parseColor('#305496')).toBe('#305496');
    expect(parseColor('305496')).toBe('#305496');
    expect(parseColor('48, 84, 150')).toBe('#305496');
    expect(parseColor('48;84;150')).toBe('#305496');
    expect(parseColor('255')).toBe('#ff0000');
    expect(parseColor('#abc')).toBe('#aabbcc');
  });
  it('gives nothing for an unreadable colour', () => {
    expect(parseColor('300, 0, 0')).toBeNull();
    expect(parseColor('blue')).toBeNull();
    expect(parseColor('99999999')).toBeNull();
  });
});

describe('formatValue and editText', () => {
  it('writes values as shown and as edited', () => {
    expect(formatValue(field('money'), 123456, { group: ' ' })).toBe('1 234.56');
    expect(formatValue(field('money'), null)).toBe('');
    expect(formatValue(field('money'), 0)).toBe('0.00');
    expect(formatValue(field('percent'), 12.5)).toBe('12.5 %');
    expect(formatValue(field('bool'), true, { yes: 'Oui', no: 'Non' })).toBe('Oui');
    expect(editText(field('percent'), 12.5)).toBe('12.5');
    expect(formatValue(field('integer'), 1234567, { group: ' ' })).toBe('1 234 567');
  });

  it('shows the label of a list value and of a referenced record', () => {
    const { lists } = fixture();
    expect(formatValue(fieldOf('project', 'status'), 'IN_PROGRESS', { lists })).toBe('In progress');
    expect(editText(fieldOf('project', 'status'), 'IN_PROGRESS', { lists })).toBe('IN_PROGRESS');
    expect(formatValue(fieldOf('project', 'owner'), 'p1', { refs: () => [{ id: 'p1', label: 'Ada' }] })).toBe('Ada');
  });

  it('what the editor shows reads back to the same value', () => {
    const cases: [FieldDef, unknown][] = [
      [field('money'), 150050], [field('integer'), 42], [field('number'), 0.3], [field('date'), '2026-03-09'],
      [field('bool'), false], [field('percent'), 7.25], [field('color'), '#305496'], [field('month'), '2026-11'],
    ];
    for (const [def, stored] of cases) expect(value(parseEntry(def, editText(def, stored)))).toEqual(stored);
  });
});
