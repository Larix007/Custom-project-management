// Port of the Tracker's Tst_ImportDiff: the fill rule, the reading of cells,
// keys, the texts of the report. Same inputs, same expected values.
import { describe, expect, it } from 'vitest';
import {
  cellDisplay, choicesAllow, classifyChange, compositeKey, dateText, decideFill, describeChange, describeChoices, fallbackValue, groupedNames, isEmptyCell,
  isSamePerson, isZeroMask, normalizeLabel, normalizePersonName, personName, quotedList, quotedValue, readCode, readImportDate, readQuantity, recordLabel,
  rowOfLocation, rowRanges, sourceLocation, sourceLocationOfRows, stepKey, NO_SHARED_WRITING,
} from '../../../src/domain/imports';
import { matchValue } from '../../../src/domain/lists/rules';

const facts = (clearable: boolean, columnPresent = true, refused = false) => ({ clearable, columnPresent, refused });

describe('import diff (Tst_ImportDiff)', () => {
  it('R-IMP-09 decides field by field: a blank of the file writes nothing, a blank of the record is filled, texts compare without case', () => {
    expect(decideFill('Ops', '')).toBe('nothing');
    expect(decideFill('Ops', '   ')).toBe('nothing');
    expect(decideFill('', 'Engineering')).toBe('write');
    expect(decideFill('  ', 'Engineering')).toBe('write');
    expect(decideFill('Engineering', ' engineering ')).toBe('same');
    expect(decideFill('Ops', 'Engineering')).toBe('different');
  });

  it('R-IMP-09 classifies a change: fill, replace, same, and clear only for a clearable field whose column is in the file', () => {
    expect(classifyChange('', 'A', facts(false))).toBe('fill');
    expect(classifyChange('A', 'B', facts(false))).toBe('replace');
    expect(classifyChange('A', 'a', facts(false))).toBe('same');
    expect(classifyChange('A', '', facts(true))).toBe('clear');
    expect(classifyChange('A', '', facts(false))).toBe('none');
    expect(classifyChange('A', '', facts(true, false))).toBe('none');
    expect(classifyChange('A', '', facts(true, true, true))).toBe('none');
    expect(classifyChange('', '', facts(true))).toBe('none');
  });

  it('F-IMP-02 applies a change only when its box is checked, and names the boxes checked (C-IMP-04)', () => {
    const defaults = { fill: true, replace: false, clear: false };
    expect([choicesAllow('fill', defaults), choicesAllow('replace', defaults), choicesAllow('clear', defaults), choicesAllow('same', defaults)]).toEqual([true, false, false, false]);
    expect(choicesAllow('replace', { fill: false, replace: true, clear: false })).toBe(true);
    expect(choicesAllow('clear', { fill: false, replace: false, clear: true })).toBe(true);
    const names = { create: 'Create', fill: 'Fill', replace: 'Replace', clear: 'Clear' };
    expect(describeChoices({ create: true, fill: true, replace: false, clear: false }, names)).toBe('Create, Fill');
    expect(describeChoices({ create: false, fill: false, replace: false, clear: false }, names)).toBe('none');
    expect(describeChoices({ add: true, remove: true }, { add: 'Add', replace: 'Replace', remove: 'Remove' })).toBe('Add, Remove');
  });

  it('F-IMP-03 writes the lines of the report: record, value, location, change, rows in ranges, names in groups', () => {
    expect(recordLabel('Project', 'P1')).toBe("Project 'P1'");
    expect(quotedValue('')).toBe('(blank)');
    expect(quotedValue(' v ')).toBe("'v'");
    expect(sourceLocation('Book', 'Sheet', 5)).toBe('Book / Sheet / row 5');
    expect(rowOfLocation('Book / Sheet / row 5')).toBe(5);
    expect(rowOfLocation('nowhere')).toBe(0);
    expect(describeChange('Book / Sheet / row 5', "Project 'P1'", 'Business Unit', 'Ops', 'Engineering')).toBe("row 5 | Project 'P1' | Business Unit | 'Ops' -> 'Engineering'");
    expect(describeChange('Book / Sheet / row 5', "Project 'P1'", 'Business Unit', 'Ops', '')).toBe("row 5 | Project 'P1' | Business Unit | 'Ops' -> (blank)");
    expect(rowRanges([5, 6, 7, 8, 9, 12, 14, 15])).toBe('5-9, 12, 14-15');
    expect(rowRanges([])).toBe('');
    expect(sourceLocationOfRows('B.xlsx', 'Values', [5])).toBe('B.xlsx / Values / row 5');
    expect(sourceLocationOfRows('B.xlsx', 'Values', [5, 6, 7, 8, 9, 12, 14, 15])).toBe('B.xlsx / Values / rows 5-9, 12, 14-15 (8 rows)');
    expect(groupedNames([['Engineering', 'Design'], ['Engineering', 'Analysis'], ['Quality', 'FAI'], ['', 'Testing'], ['engineering', 'design'], ['', 'Packaging']]))
      .toBe('Engineering: Design, Analysis; Quality: FAI; Testing; Packaging');
    expect(quotedList(['Titan', 'TITAN ENGINEERING', 'Other'], 2)).toBe("'Titan', 'TITAN ENGINEERING' and 1 more");
    expect(quotedList(['a', 'b'], 5)).toBe("'a', 'b'");
  });

  it('R-IMP-03 reads a code as the file writes it: leading zeros under a mask, never a number no machine writes the same way', () => {
    expect(readCode('  P-100 ')).toEqual({ ok: true, code: 'P-100' });
    expect(readCode({ number: 332417130, format: '0000000000' })).toEqual({ ok: true, code: '0332417130' });
    expect(readCode(4500.1)).toEqual({ ok: true, code: '4500.1' });
    expect(readCode(3017812)).toEqual({ ok: true, code: '3017812' });
    expect(readCode(1e15)).toEqual({ ok: false, problem: NO_SHARED_WRITING });
    expect(readCode(1.5e300)).toEqual({ ok: false, problem: 'this value has no writing that every machine shares' });
    expect(readCode(null)).toEqual({ ok: true, code: '' });
    expect(readCode({ error: '#N/A' })).toEqual({ ok: true, code: '' });
    expect(isZeroMask('0000000000')).toBe(true);
    expect(isZeroMask('00000;-00000')).toBe(true);
    expect(isZeroMask('0.00')).toBe(false);
    expect(isZeroMask('General')).toBe(false);
  });

  it('R-IMP-01 compares headers without case, line breaks nor repeated spaces', () => {
    expect(normalizeLabel(' Instance\n  number ')).toBe('INSTANCE NUMBER');
    expect(normalizeLabel('Part\u00a0Number')).toBe('PART NUMBER');
  });

  it('R-IMP-17 reads a quantity only as a whole number from 0 to 999 999 999', () => {
    expect(readQuantity(1200)).toBe('1200');
    expect(readQuantity(0)).toBe('0');
    expect(readQuantity('0350')).toBe('350');
    expect(readQuantity(999999999)).toBe('999999999');
    for (const refused of ['1,200', '1 200', -5, 12.5, 1000000000, '1234567890', true, { date: '2026-01-10' as const }, '12a', '']) expect(readQuantity(refused)).toBeNull();
  });

  it('R-IMP-03 reads a date only from a real date or from the text yyyy-mm-dd; an error cell is not empty', () => {
    expect(readImportDate({ date: '2026-01-10' })).toBe('2026-01-10');
    expect(readImportDate('2026-01-10')).toBe('2026-01-10');
    expect(readImportDate(46032.6)).toBe('2026-01-10');
    expect(readImportDate('10/01/2026')).toBeNull();
    expect(readImportDate('2026-13-01')).toBeNull();
    expect(readImportDate(true)).toBeNull();
    expect(dateText('2026-01-10')).toBe('2026-01-10');
    expect(dateText('')).toBe('');
    expect(cellDisplay({ error: '#N/A' })).toBe('#error');
    expect(isEmptyCell({ error: '#N/A' })).toBe(false);
    expect(isEmptyCell('  ')).toBe(true);
  });

  it('R-IMP-05 matches records on codes: case and spaces aside', () => {
    expect(compositeKey('p 1', ' a1')).toBe('P1|A1');
    expect(stepKey('p1', '', 'Gate A Completion')).toBe('P1||GATE A COMPLETION');
  });

  it('R-IMP-12 and R-IMP-13 match a value of the file to a value of the list, and fall back on "Unknown" or on the first value', () => {
    const types = ['CRAM', 'MD-CRAM', 'NEW_SOURCE', 'Unknown'].map((value) => ({ value }));
    expect(matchValue('mdcram', types)?.value).toBe('MD-CRAM');
    expect(matchValue('New Source', types)?.value).toBe('NEW_SOURCE');
    expect(matchValue('', types)).toBeUndefined();
    expect(fallbackValue(['CRAM', 'Unknown'], 'Unknown')).toBe('Unknown');
    expect(fallbackValue(['CRAM', 'QS'], 'Unknown')).toBe('CRAM');
    expect(fallbackValue([], 'Unknown')).toBe('');
  });

  it('R-IMP-16 matches the name of a person in either order; a person without a first name never matches', () => {
    expect(isSamePerson('Jean Tremblay', 'Jean', 'Tremblay')).toBe(true);
    expect(isSamePerson('tremblay,jean', 'Jean', 'Tremblay')).toBe(true);
    expect(isSamePerson('  Tremblay ,  Jean ', 'Jean', 'Tremblay')).toBe(true);
    expect(isSamePerson('Jean Roy', 'Jean', 'Tremblay')).toBe(false);
    expect(isSamePerson('Tremblay', '', 'Tremblay')).toBe(false);
    expect(normalizePersonName('  Tremblay ,  Jean ')).toBe('TREMBLAY, JEAN');
    expect(personName('Jean', 'Tremblay')).toBe('Tremblay, Jean');
  });
});
