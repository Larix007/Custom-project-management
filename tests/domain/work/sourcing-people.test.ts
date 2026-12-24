// Oracles ported from the VBA tests of the Tracker (Tst_GuideSuppliers: the roles of a PN Level; Tst_Rules: roles, numbers).
import { describe, expect, it } from 'vitest';
import { itemKey, lineKeyOf, sameNumber } from '../../../src/domain/work/keys';
import { personName, personProblem, placeText, primaryAfterLeave, primaryAfterWrite, resolveScope, roleAccepts, scopeLoses, scopeRefusal } from '../../../src/domain/work/people';
import {
  designationStatus, distinctRole, erasedCount, linesState, mixKey, mixText, planRoleShares, quoteDifferences, quoteState, readShare, roleProblem,
  roleShares, shareText, shareValue,
} from '../../../src/domain/work/sourcing';

const LEVELS = ['PROJECT', 'TRANSITION'];

describe('suppliers of a role (R-SCH-43, R-SCH-44, R-SCH-45)', () => {
  it('R-SCH-43 accepts one supplier without share and several whose shares make 100', () => {
    expect(roleProblem('current', [], [])).toBeNull();
    expect(roleProblem('current', ['A'], [null])).toBeNull();
    expect(roleProblem('current', ['A'], [60])).toBeNull();
    expect(roleProblem('future', ['A', 'B'], [60, 40])).toBeNull();
    expect(roleProblem('future', ['A', 'B', 'C'], [33.3, 33.3, 33.4])).toBeNull();
    expect(roleProblem('future', ['A', 'B'], [100, 0])).toBeNull();
    expect(roleProblem('current', ['A', 'B', 'C'], [33.333, 33.333, 33.334])).toBeNull();
  });

  it('R-SCH-43 refuses a missing share, a total that is not 100, a share out of range, a supplier named twice', () => {
    expect(roleProblem('current', ['A', 'B'], [60, null])?.message).toBe('With several current suppliers, give each one its share in % (they add up to 100): B has none.');
    expect(roleProblem('current', ['A', 'B'], [60, 30])?.message).toBe('The current shares add up to 90%: they must make 100%.');
    expect(roleProblem('future', ['A', 'B'], [120, -20])?.message).toBe('The share of A must be between 0 and 100 (got 120).');
    expect(roleProblem('future', ['A', 'a'], [50, 50])?.message).toBe('The future suppliers name A twice: keep it once.');
    expect(roleProblem('future', ['A', 'A'], [null, null])?.code).toBe('WORK_SUPPLIER_TWICE');
  });

  it('R-SCH-43 reads and writes a share', () => {
    expect(readShare('  ', 'A').share).toBeNull();
    expect(readShare('60', 'A').share).toBe(60);
    expect(readShare('40 %', 'A').share).toBe(40);
    expect(readShare('sixty', 'A').problem?.message).toBe("The share of A must be a number between 0 and 100 (got 'sixty').");
    expect(shareText(60)).toBe('60');
    expect(shareText(null)).toBe('');
    expect(shareText(33.333)).toBe('33.333');
    expect(shareText(12.5)).toBe('12.5');
    expect(roleShares(['A'], [60])).toEqual([null]);
    expect(mixText(['Acme', 'Beta'], [60, 40])).toBe('Acme 60%, Beta 40%');
    expect(mixText(['Acme'], [null])).toBe('Acme');
    expect(mixText(['Acme', 'Beta'], [70, null])).toBe('Acme 70%, Beta');
    expect(mixText([], [])).toBe('');
    expect(mixKey(['a', 'B'], [readShare('33.333', 'A').share, readShare('66.667', 'B').share])).toBe(mixKey(['A', 'b'], [33.333, 66.667]));
  });

  it('R-SCH-44 plans the existing lines of a rewritten role', () => {
    let result = planRoleShares(['A', ''], [null, null], ['B'], [null], 'current');
    expect(result.problem).toBeUndefined();
    expect(result.plan).toEqual(['erase', 'keep']);
    expect(erasedCount(result.plan)).toBe(1);
    expect(planRoleShares(['A'], [60], ['A'], [null], 'current').plan).toEqual(['keep']);
    expect(planRoleShares(['A', 'B'], [60, 40], ['A'], [null], 'current').plan).toEqual([{ share: null }, 'erase']);
    expect(planRoleShares(['A'], [null], ['A', 'B'], [70, 30], 'future').plan).toEqual([{ share: 70 }]);
    expect(erasedCount(planRoleShares(['A'], [null], [], [], 'future').plan)).toBe(1);
    result = planRoleShares(['A', 'A'], [null, null], ['A'], [null], 'current');
    expect(result.plan).toEqual(['keep', 'keep']);
    result = planRoleShares(['A', 'A', 'B'], [30, 30, 40], ['A', 'B'], [60, 40], 'current');
    expect(result.problem).toBeUndefined();
    expect(result.plan).toEqual(['keep', 'keep', { share: 40 }]);
    result = planRoleShares(['A', 'A', 'B'], [30, 30, 40], ['A', 'B'], [50, 50], 'current');
    expect(result.problem?.message.startsWith('it has 2 current lines for A')).toBe(true);
    expect(result.problem?.message).toContain('(60%)');
    expect(erasedCount(planRoleShares(['A', 'A', 'B'], [30, 30, 40], ['B'], [null], 'current').plan)).toBe(2);
    expect(planRoleShares(['A', 'A', 'B'], [33.333, 33.333, 33.334], ['A', 'B'], [66.666, 33.334], 'current').problem).toBeUndefined();
  });

  it('R-SCH-44 shows each supplier of a role once, with the sum of its lines', () => {
    expect(distinctRole(['A', '', 'A', 'B'], [30, null, 30, 40])).toEqual({ numbers: ['A', 'B'], shares: [60, 40] });
    expect(distinctRole(['A', 'A'], [30, null]).shares).toEqual([null]);
    expect(shareValue('')).toBeNull();
    expect(shareValue(25)).toBe(25);
  });

  it('R-SCH-45 tells whether the lines of a form changed', () => {
    const state = (lines: Record<string, unknown>[]): string => linesState(lines, ['role', 'supplierNumber', 'currency'], ['role', 'currency'], ['unitCost']);
    const base = [{ role: 'CURRENT', supplierNumber: 'S1', currency: 'USD', unitCost: 12, supplierName: 'Acme' }];
    expect(state(base)).toBe(state([{ role: 'current', supplierNumber: ' S1 ', currency: 'usd', unitCost: '12.0', supplierName: 'Other name' }]));
    expect(state(base)).not.toBe(state([{ ...base[0], unitCost: 13 }]));
    expect(state(base)).not.toBe(state([...base, { role: 'FUTURE' }]));
  });

  it('R-SCH-120 tells the state of the quote a line designates', () => {
    expect(quoteState(null, '2027-01-15')).toBe('noExpiry');
    expect(quoteState('2027-01-15', '2027-01-15')).toBe('valid');
    expect(quoteState('2027-01-14', '2027-01-15')).toBe('expired');
    const compare = [{ line: 'unitCost', quote: 'unitPrice' }, { line: 'nre', quote: 'nre' }];
    const currency = { line: 'currency', quote: 'currency', base: 'USD' };
    expect(quoteDifferences({ unitCost: 10, nre: 5 }, { unitPrice: 10.004, nre: null, currency: 'USD' }, compare, currency)).toEqual([]);
    expect(quoteDifferences({ unitCost: 10.01, currency: 'EUR' }, { unitPrice: 10, currency: 'USD' }, compare, currency)).toEqual(['unitCost', 'currency']);
    expect(quoteDifferences({ unitCost: 10, currency: 'EUR' }, { currency: 'USD' }, compare, currency)).toEqual([]);
    expect(designationStatus(false, false, 'valid', false)).toBe('');
    expect(designationStatus(true, false, 'valid', false)).toBe('missing');
    expect(designationStatus(true, true, 'valid', false)).toBe('valid');
    expect(designationStatus(true, true, 'valid', true)).toBe('changed');
    expect(designationStatus(true, true, 'expired', true)).toBe('expiredChanged');
    expect(designationStatus(true, true, 'noExpiry', false)).toBe('noExpiry');
  });
});

describe('roles, people and numbers (R-SCH-10, R-SCH-11, R-SCH-12, R-SCH-47)', () => {
  it('R-SCH-10 composes the keys and compares the numbers', () => {
    expect(itemKey('p-100', ' 0332417130 ', 'gate b')).toBe('P-100|0332417130||GATEB');
    expect(itemKey('P-100', '', 'KICKOFF')).toBe('P-100|||KICKOFF');
    expect(lineKeyOf('p-100', '0332417130')).toBe('P-100|0332417130');
    expect(sameNumber('332417130', '0332417130')).toBe(true);
    expect(sameNumber(332417130, '0332417130')).toBe(true);
    expect(sameNumber('ab 12', 'AB12')).toBe(true);
    expect(sameNumber('0123', '1230')).toBe(false);
    expect(sameNumber('', '')).toBe(false);
  });

  it('R-SCH-11 reads the scope of a role and what it accepts', () => {
    expect(resolveScope('', LEVELS, 'BOTH')).toBe('BOTH');
    expect(resolveScope(' project ', LEVELS, 'BOTH')).toBe('PROJECT');
    expect(resolveScope('SOMEWHERE', LEVELS, 'BOTH')).toBeNull();
    expect(roleAccepts('BOTH', 'TRANSITION', LEVELS, 'BOTH')).toBe(true);
    expect(roleAccepts('PROJECT', 'TRANSITION', LEVELS, 'BOTH')).toBe(false);
    expect(roleAccepts('TRANSITION', 'TRANSITION', LEVELS, 'BOTH')).toBe(true);
  });

  it('R-SCH-47 tells which assignments a narrower scope would lose', () => {
    const loses = (stored: string, wanted: string, level: string): boolean => scopeLoses(stored, wanted, level, LEVELS, 'BOTH');
    expect(loses('BOTH', 'PROJECT', 'TRANSITION')).toBe(true);
    expect(loses('BOTH', 'PROJECT', 'PROJECT')).toBe(false);
    expect(loses('', 'TRANSITION', 'PROJECT')).toBe(true);
    expect(loses('BOTH', 'TRANSITION', 'TRANSITION')).toBe(false);
    expect(loses('TRANSITION', 'PROJECT', 'TRANSITION')).toBe(true);
    expect(loses('PROJECT', 'BOTH', 'PROJECT')).toBe(false);
    expect(loses('PROJECT', 'PROJECT', 'TRANSITION')).toBe(false);
  });

  it('R-SCH-47 names at most five places, the living ones first', () => {
    expect(placeText(' P1 ', true)).toBe('P1 (deleted)');
    expect(scopeRefusal('PCE', 'PROJECT', 'PN Level(s)', [])).toBeNull();
    const one = scopeRefusal('PCE', 'PN Level', 'project(s)', [{ label: 'P1', deleted: false }], ' Restore it first.')!;
    expect(one.message).toContain("'PCE' cannot become PN Level: the role is assigned on 1 project(s):");
    expect(one.message).not.toContain('Restore');
    const seven = Array.from({ length: 7 }, (_, i) => ({ label: `P1 / ${i + 1}`, deleted: i === 6 }));
    const text = scopeRefusal('PCE', 'PROJECT', 'PN Level(s)', seven, ' A deleted PN Level must first be brought back.')!.message;
    expect(text).toContain('7 PN Level(s)');
    expect(text).toContain('- P1 / 5\n- and 2 more (1 deleted)');
    expect(text).toContain('A deleted PN Level must first');
    const mixed = [{ label: 'P1 / 1 (deleted)', deleted: true }, ...[2, 3, 4].map((i) => ({ label: `P1 / ${i}`, deleted: false }))];
    expect(scopeRefusal('PCE', 'PROJECT', 'PN Level(s)', mixed)!.message).toContain('- P1 / 4\n- P1 / 1 (deleted)\n\n');
    const more = [...mixed, { label: 'P1 / 5', deleted: false }, { label: 'P1 / 6', deleted: false }];
    expect(scopeRefusal('PCE', 'PROJECT', 'PN Level(s)', more)!.message).toContain('- P1 / 6\n- and 1 more (1 deleted)');
  });

  it('R-SCH-11 keeps one primary holder per role and line', () => {
    expect(primaryAfterWrite([], { id: 'a', primary: false })).toEqual(new Map([['a', true]]));
    expect(primaryAfterWrite([{ id: 'a', primary: true }], { id: 'b', primary: false })).toEqual(new Map());
    expect(primaryAfterWrite([{ id: 'a', primary: true }], { id: 'b', primary: true })).toEqual(new Map([['a', false]]));
    expect(primaryAfterLeave([{ id: 'b', primary: false }, { id: 'c', primary: false }])).toBe('b');
    expect(primaryAfterLeave([{ id: 'b', primary: true }])).toBeNull();
    expect(primaryAfterLeave([])).toBeNull();
  });

  it('R-SCH-12 a person has a name, and an e-mail that is an address', () => {
    expect(personProblem('', ' ', '')?.code).toBe('WORK_EMPLOYEE_NAME');
    expect(personProblem('Ana', '', 'ana')?.code).toBe('WORK_EMAIL');
    expect(personProblem('Ana', '', 'ana@example.com')).toBeNull();
    expect(personName('Ana', 'Diaz')).toBe('Diaz, Ana');
    expect(personName('', 'Diaz')).toBe('Diaz');
    expect(personName('Ana', '')).toBe('Ana');
  });
});
