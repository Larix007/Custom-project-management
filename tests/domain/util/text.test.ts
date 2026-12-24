import { describe, expect, it } from 'vitest';
import {
  cappedList, clean, fillTemplate, isBlank, listKey, makeUniqueCode, naturalKey, normalizeCode, normalizeKey,
  normalizeWith, parseBool, sameName, sameText, stripAccents, textOf, truncate, TYPE_CODE_MAX_LENGTH, typeCodeFromName,
} from '../../../src/domain/util/text';
import { matches, testCondition } from '../../../src/domain/util/conditions';

describe('comparison keys — R-DAT-07, R-DAT-08, R-SCH-01', () => {
  it('writes any value as the same text everywhere', () => {
    expect(textOf(null)).toBe('');
    expect(textOf(undefined)).toBe('');
    expect(textOf('  a ')).toBe('  a ');
    expect(textOf(3017812)).toBe('3017812');
    expect(textOf(0.1 + 0.2)).toBe('0.3');
    expect(textOf(true)).toBe('True');
    expect(textOf({})).toBe('');
    expect(clean('  a b  ')).toBe('a b');
  });

  it('normalises codes: upper case, every space removed', () => {
    expect(normalizeCode(' ab 12 ')).toBe('AB12');
    expect(normalizeCode('ab\u00a012')).toBe('AB12');
    expect(normalizeCode('a\tb\nc')).toBe('ABC');
    expect(normalizeCode(3017812)).toBe('3017812');
    expect(normalizeCode('md-cram')).toBe('MD-CRAM');
    expect(normalizeCode(null)).toBe('');
  });

  it('normalises list values: hyphens and underscores ignored too (Dom_Rules.ValueKey)', () => {
    expect(listKey(' md-cram ')).toBe('MDCRAM');
    expect(listKey('New_Source')).toBe('NEWSOURCE');
    expect(listKey('on hold')).toBe('ONHOLD');
    expect(listKey('ON_HOLD')).toBe(listKey('On-Hold'));
  });

  it('keeps inner spaces for keys and names', () => {
    expect(normalizeKey('  Part Number ')).toBe('PART NUMBER');
    expect(normalizeWith(' Abc d ', 'text')).toBe('abc d');
    expect(normalizeWith(' Abc d ', 'code')).toBe('ABCD');
    expect(normalizeWith('a-b', 'listKey')).toBe('AB');
    expect(normalizeWith(' Abc ', 'none')).toBe(' Abc ');
    expect(sameText(' Abc', 'aBC ')).toBe(true);
    expect(sameText('a b', 'ab')).toBe(false);
    expect(sameName('Pilot Run', ' pilot  run')).toBe(true);
    expect(sameName('Pilot Run', 'Pilot-Run')).toBe(false);
  });

  it('builds natural keys from normalised segments', () => {
    expect(naturalKey(' p-01 ', 'ab 12')).toBe('P-01|AB12');
    expect(naturalKey('a')).toBe('A');
    expect(naturalKey('a', null, 3)).toBe('A||3');
  });

  it('tells blank values', () => {
    for (const v of [null, undefined, '', '   ', []]) expect(isBlank(v)).toBe(true);
    for (const v of [0, false, 'a', [1], {}]) expect(isBlank(v)).toBe(false);
  });

  it('strips accents and ligatures', () => {
    expect(stripAccents('Événement à Noël')).toBe('Evenement a Noel');
    expect(stripAccents('Œuvre Æ ß')).toBe('OEuvre AE ss');
  });
});

describe('parseBool — R-DAT-88', () => {
  it('reads the accepted spellings and falls back to the default', () => {
    for (const v of [true, 1, 'TRUE', ' yes ', 'Y', '1', 'Vrai', 'oui', 'x']) expect(parseBool(v)).toBe(true);
    for (const v of [false, 0, 'false', 'No', 'n', '0', 'faux', 'NON']) expect(parseBool(v, true)).toBe(false);
    expect(parseBool('', true)).toBe(true);
    expect(parseBool('maybe', true)).toBe(true);
    expect(parseBool('maybe')).toBe(false);
    expect(parseBool(null, true)).toBe(true);
    expect(parseBool(Number.NaN, true)).toBe(true);
  });
});

describe('typeCodeFromName — R-SCH-04, R-DAT-99 (Tst_Rules.TypeCodes)', () => {
  it('forms the code from the name', () => {
    expect(typeCodeFromName('Pilot Run')).toBe('PILOT_RUN');
    expect(typeCodeFromName('Pre-Gate A / Review')).toBe('PRE_GATE_A_REVIEW');
    expect(typeCodeFromName(' Fit, Form; Function ')).toBe('FIT_FORM_FUNCTION');
    expect(typeCodeFromName('Etude')).toBe('ETUDE');
    expect(typeCodeFromName('Étude')).toBe('ETUDE');
    expect(typeCodeFromName('AB')).toBe('AB');
    expect(typeCodeFromName('Phase 2 review')).toBe('PHASE_2_REVIEW');
  });

  it('falls back to TYPE and guards the reserved prefix', () => {
    expect(typeCodeFromName('???')).toBe('TYPE');
    expect(typeCodeFromName('')).toBe('TYPE');
    expect(typeCodeFromName('Custom Review')).toBe('TYPE_CUSTOM_REVIEW');
  });

  it('cuts the code at 30 characters, never ending on a separator', () => {
    expect(TYPE_CODE_MAX_LENGTH).toBe(30);
    expect(typeCodeFromName('A'.repeat(40))).toHaveLength(30);
    const cut = typeCodeFromName(`${'A'.repeat(29)} B`);
    expect(cut.length).toBeLessThanOrEqual(30);
    expect(cut.endsWith('_')).toBe(false);
  });
});

describe('makeUniqueCode (Tst_Rules.TypeCodes)', () => {
  it('adds _2, _3… to a taken code, compared without case', () => {
    const taken = new Set(['PILOT_RUN']);
    expect(makeUniqueCode('pilot_run', taken)).toBe('PILOT_RUN_2');
    taken.add('PILOT_RUN_2');
    expect(makeUniqueCode('PILOT_RUN', taken)).toBe('PILOT_RUN_3');
    expect(makeUniqueCode('NEW', taken)).toBe('NEW');
    expect(makeUniqueCode('new', ['New'])).toBe('NEW_2');
  });

  it('cuts the base so that the suffix fits in 30 characters', () => {
    const long = 'B'.repeat(30);
    expect(makeUniqueCode(long, [long])).toBe(`${'B'.repeat(28)}_2`);
    expect(makeUniqueCode(long, [])).toBe(long);
  });

  it('does not add the result to the taken codes', () => {
    const taken = ['X'];
    makeUniqueCode('X', taken);
    expect(taken).toEqual(['X']);
  });
});

describe('messages', () => {
  it('caps lists as "... and N other(s)"', () => {
    expect(cappedList(['a', 'b', 'c'], 5)).toBe('a, b, c');
    expect(cappedList(['a', 'b', 'c'], 3)).toBe('a, b, c');
    expect(cappedList(['a', 'b', 'c'], 2)).toBe('a, b ... and 1 other(s)');
    expect(cappedList(['a', 'b', 'c', 'd'], 1, { separator: '; ', more: ' (+{n})' })).toBe('a (+3)');
    expect(cappedList([], 3)).toBe('');
    expect(cappedList(['a', 'b'], 0)).toBe(' ... and 2 other(s)');
  });

  it('cuts and fills texts', () => {
    expect(truncate('abcdef', 3)).toBe('abc');
    expect(truncate('abc', 3)).toBe('abc');
    expect(fillTemplate('{a} of {b}', { a: 2, b: 'x' })).toBe('2 of x');
    expect(fillTemplate('{a} {missing}', { a: 1 })).toBe('1 {missing}');
    expect(fillTemplate('{a}', { a: null })).toBe('');
  });
});

describe('conditions', () => {
  const rec = { status: 'On Hold', budget: 1200, code: 'ab 12', empty: '', when: '2026-05-01', flag: false };

  it('tests equality without case, blanks equal to blanks', () => {
    expect(testCondition(rec, { field: 'status', op: 'eq', value: 'on hold' })).toBe(true);
    expect(testCondition(rec, { field: 'status', op: 'eq', value: 'ON_HOLD' })).toBe(false);
    expect(testCondition(rec, { field: 'status', op: 'eq', value: 'ON_HOLD', normalize: 'listKey' })).toBe(true);
    expect(testCondition(rec, { field: 'code', op: 'eq', value: 'AB12', normalize: 'code' })).toBe(true);
    expect(testCondition(rec, { field: 'status', op: 'ne', value: 'Active' })).toBe(true);
    expect(testCondition(rec, { field: 'empty', op: 'eq', value: null })).toBe(true);
    expect(testCondition(rec, { field: 'missing', op: 'eq', value: '' })).toBe(true);
    expect(testCondition(rec, { field: 'budget', op: 'eq', value: 1200 })).toBe(true);
    expect(testCondition(rec, { field: 'flag', op: 'eq', value: false })).toBe(true);
  });

  it('tests membership, emptiness and order', () => {
    expect(testCondition(rec, { field: 'status', op: 'in', value: ['active', 'on hold'] })).toBe(true);
    expect(testCondition(rec, { field: 'status', op: 'notIn', value: ['active'] })).toBe(true);
    expect(testCondition(rec, { field: 'status', op: 'in', value: 'on hold' })).toBe(false);
    expect(testCondition(rec, { field: 'empty', op: 'empty' })).toBe(true);
    expect(testCondition(rec, { field: 'status', op: 'notEmpty' })).toBe(true);
    expect(testCondition(rec, { field: 'flag', op: 'notEmpty' })).toBe(true);
    expect(testCondition(rec, { field: 'budget', op: 'gt', value: 1000 })).toBe(true);
    expect(testCondition(rec, { field: 'budget', op: 'gte', value: 1200 })).toBe(true);
    expect(testCondition(rec, { field: 'budget', op: 'lt', value: 1200 })).toBe(false);
    expect(testCondition(rec, { field: 'budget', op: 'lte', value: 1200 })).toBe(true);
    expect(testCondition(rec, { field: 'when', op: 'gte', value: '2026-01-01' })).toBe(true);
    // No order between a blank and a value, nor between a number and a text.
    expect(testCondition(rec, { field: 'empty', op: 'lt', value: 5 })).toBe(false);
    expect(testCondition(rec, { field: 'budget', op: 'gt', value: 'abc' })).toBe(false);
  });

  it('requires every condition; none is always satisfied', () => {
    expect(matches(rec, undefined)).toBe(true);
    expect(matches(rec, [])).toBe(true);
    expect(matches(rec, [{ field: 'budget', op: 'gt', value: 0 }, { field: 'status', op: 'eq', value: 'on hold' }])).toBe(true);
    expect(matches(rec, [{ field: 'budget', op: 'gt', value: 0 }, { field: 'status', op: 'eq', value: 'x' }])).toBe(false);
  });
});
