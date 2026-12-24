import { describe, expect, it } from 'vitest';
import { activeValues, checkAddValue, checkDeactivateValue, defaultValue, displayLabel, hasRole, isActive, isAmong, listValueProblem, matchLabel, matchValue, offeredValues, renumber, resolveClosed, resolveValue, selectableValues, sortValues, validateList, valuesWithRole, type ListItem } from '../../../src/domain/lists/rules';

const SOURCES: ListItem[] = [{ value: 'CR' }, { value: 'MD-CRAM' }, { value: 'QS' }];
const STATUSES: ListItem[] = [
  { value: 'ACTIVE', roles: ['open', 'default'] },
  { value: 'ON_HOLD', roles: ['open', 'blocked'] },
  { value: 'COMPLETED', roles: ['closed', 'done'] },
  { value: 'CANCELLED', roles: ['closed', 'cancelled'] },
];

describe('matching a value — R-SCH-01', () => {
  it('ignores case, spaces, hyphens and underscores, and keeps the spelling of the list', () => {
    expect(resolveValue('mdcram', SOURCES)).toBe('MD-CRAM');
    expect(resolveValue(' md cram ', SOURCES)).toBe('MD-CRAM');
    expect(resolveValue('Md_Cram', SOURCES)).toBe('MD-CRAM');
    expect(resolveValue('on hold', STATUSES)).toBe('ON_HOLD');
    expect(resolveValue('', SOURCES)).toBeUndefined();
    expect(resolveValue('   ', SOURCES)).toBeUndefined();
    expect(resolveValue('XX', SOURCES)).toBeUndefined();
    expect(isAmong('qs', SOURCES)).toBe(true);
    expect(isAmong('q', SOURCES)).toBe(false);
  });

  it('reads a former spelling as the value that replaced it', () => {
    const values: ListItem[] = [{ value: 'PLANNED' }, { value: 'COMPLETED', aliases: ['DONE', 'Finished'] }];
    expect(resolveValue('done', values)).toBe('COMPLETED');
    expect(resolveValue('finished', values)).toBe('COMPLETED');
    // A value wins over an alias with the same spelling.
    expect(matchValue('x', [{ value: 'A', aliases: ['X'] }, { value: 'X' }])?.value).toBe('X');
  });

  it('finds a value by the label shown, when one value only carries it', () => {
    const values: ListItem[] = [{ value: 'TODO', label: 'À faire' }, { value: 'DONE', label: 'Terminée' }, { value: 'A', label: 'Même' }, { value: 'B', label: 'Même' }, { value: 'PLAIN' }];
    expect(matchLabel(' terminée ', values)?.value).toBe('DONE');
    // A value without a label is shown as itself.
    expect(matchLabel('plain', values)?.value).toBe('PLAIN');
    expect(matchLabel('Même', values)).toBeUndefined();
    expect(matchLabel('', values)).toBeUndefined();
    expect(matchLabel('Terminé', values)).toBeUndefined();
  });

  it('resolves a closed vocabulary: blank gives the first value (Tst_Rules)', () => {
    expect(resolveClosed('', STATUSES)).toBe('ACTIVE');
    expect(resolveClosed(null, STATUSES)).toBe('ACTIVE');
    expect(resolveClosed('cancelled', STATUSES)).toBe('CANCELLED');
    expect(resolveClosed('SLEEPING', STATUSES)).toBeUndefined();
    expect(resolveClosed('', [])).toBeUndefined();
  });
});

describe('what a form offers — R-SCH-84, R-CFG-46', () => {
  const values: ListItem[] = [
    { value: 'C', sort: 30 }, { value: 'A', sort: 10 }, { value: 'B', sort: 20, active: false },
    { value: 'SYS', sort: 40, roles: ['reserved'] },
  ];

  it('treats an absent flag as active and sorts by order then value', () => {
    expect(isActive({ value: 'x' })).toBe(true);
    expect(isActive({ value: 'x', active: false })).toBe(false);
    expect(sortValues(values).map((v) => v.value)).toEqual(['A', 'B', 'C', 'SYS']);
    expect(sortValues([{ value: 'b', sort: 10 }, { value: 'a', sort: 10 }]).map((v) => v.value)).toEqual(['a', 'b']);
    // Without sort orders the given order is kept.
    expect(sortValues([{ value: 'z' }, { value: 'a' }]).map((v) => v.value)).toEqual(['z', 'a']);
    expect(sortValues([{ value: 'late' }, { value: 'first', sort: 1 }]).map((v) => v.value)).toEqual(['first', 'late']);
  });

  it('offers the active values only, and every value when none is active', () => {
    expect(activeValues(values).map((v) => v.value)).toEqual(['A', 'C', 'SYS']);
    const allOff: ListItem[] = [{ value: 'A', active: false }, { value: 'B', active: false }];
    expect(activeValues(allOff).map((v) => v.value)).toEqual(['A', 'B']);
    expect(activeValues([])).toEqual([]);
  });

  it('never offers a value reserved to the engine', () => {
    expect(selectableValues(values).map((v) => v.value)).toEqual(['A', 'C']);
  });

  it('keeps showing the value a record carries when it is no longer offered', () => {
    const make = (value: string): ListItem => ({ value, active: false });
    const show = (held: unknown) => offeredValues(values, held, make).map((o) => `${o.item.value}${o.held ? '*' : ''}`);
    expect(show('')).toEqual(['A', 'C']);
    expect(show('a')).toEqual(['A', 'C']);
    expect(show('b')).toEqual(['A', 'C', 'B*']); // inactive
    expect(show('sys')).toEqual(['A', 'C', 'SYS*']); // reserved
    expect(show(' Legacy ')).toEqual(['A', 'C', 'Legacy*']); // unknown to the list
  });

  it('marks an inactive value in its label', () => {
    expect(displayLabel({ value: 'CRAM', active: false })).toBe('CRAM (inactive)');
    expect(displayLabel({ value: 'CRAM', label: 'Cram' })).toBe('Cram');
    expect(displayLabel({ value: 'CRAM', label: '' })).toBe('CRAM');
    expect(displayLabel({ value: 'CRAM', active: false }, '')).toBe('CRAM');
  });
});

describe('editing a list — R-SCH-02, R-DAT-98, R-CFG-15', () => {
  it('checks a value to add (Tst_Rules)', () => {
    expect(checkAddValue(SOURCES, '  ')).toMatchObject({ code: 'LIST_VALUE_BLANK', message: 'Type the value to add.' });
    expect(checkAddValue(SOURCES, '--')).toMatchObject({ code: 'LIST_VALUE_BLANK' });
    expect(checkAddValue(SOURCES, 'NEW')).toBeNull();
    expect(checkAddValue(SOURCES, 'md cram')).toMatchObject({
      code: 'LIST_VALUE_EXISTS',
      message: "'md cram' is already in the list, as 'MD-CRAM'. Case, spaces and hyphens do not count.",
    });
    const withInactive: ListItem[] = [{ value: 'CR' }, { value: 'QS', active: false }];
    expect(checkAddValue(withInactive, 'qs')).toMatchObject({
      code: 'LIST_VALUE_INACTIVE',
      message: "'QS' is already in the list, inactive: select it and click Activate to offer it again.",
    });
  });

  it('protects the last active value (Tst_Rules)', () => {
    const oneLeft: ListItem[] = [{ value: 'CR', active: false }, { value: 'MD-CRAM', active: false }, { value: 'QS' }];
    expect(checkDeactivateValue(SOURCES, 'QS')).toBeNull();
    expect(checkDeactivateValue([{ value: 'CR', active: false }, { value: 'MD-CRAM' }, { value: 'QS' }], 'QS')).toBeNull();
    expect(checkDeactivateValue(oneLeft, 'qs')).toMatchObject({
      code: 'LIST_LAST_ACTIVE',
      message: "'qs' is the last active value of the list: the forms would have nothing to offer. Activate another value first.",
    });
    expect(checkDeactivateValue([], 'x')).toBeNull();
  });

  it('checks a value typed for a closed list (Tst_Rules)', () => {
    expect(listValueProblem('Project Phase', 'planning', [{ value: 'PLANNING' }])).toEqual({ resolved: 'PLANNING' });
    expect(listValueProblem('Project Status', 'on hold', STATUSES)).toEqual({ resolved: 'ON_HOLD' });
    expect(listValueProblem('Project Status', '  ', STATUSES)).toEqual({});
    const unknown = listValueProblem('Project Status', ' Paused ', STATUSES);
    expect(unknown.resolved).toBeUndefined();
    expect(unknown.refusal).toMatchObject({
      code: 'LIST_VALUE_UNKNOWN',
      message: "Unknown Project Status: 'Paused' (accepted: ACTIVE, ON_HOLD, COMPLETED, CANCELLED).",
    });
    expect(listValueProblem('Project Type', 'X', []).refusal?.message).toBe("Unknown Project Type: 'X' (the list is empty).");
  });

  it('renumbers 10, 20, 30 in the order given', () => {
    expect(renumber([{ value: 'b', sort: 5 }, { value: 'a' }, { value: 'c', sort: 1 }]).map((v) => [v.value, v.sort])).toEqual([
      ['b', 10], ['a', 20], ['c', 30],
    ]);
  });

  it('checks a whole edited list before anything is written', () => {
    expect(validateList('Sources', SOURCES)).toBeNull();
    expect(validateList('Sources', [])).toMatchObject({ code: 'LIST_EMPTY', message: 'Sources: a list needs at least one value.' });
    expect(validateList('Sources', [{ value: 'A' }, { value: ' ' }])?.code).toBe('LIST_VALUE_BLANK');
    expect(validateList('Sources', [{ value: 'MD-CRAM' }, { value: 'md cram' }])).toMatchObject({
      code: 'LIST_VALUE_TWICE', message: "Sources: 'MD-CRAM' and 'md cram' are the same value.",
    });
    expect(validateList('Sources', [{ value: 'A', active: false }])?.code).toBe('LIST_NONE_ACTIVE');
  });
});

describe('semantic roles — architecture § 4, principle 2', () => {
  it('tests a role, never a literal value', () => {
    expect(hasRole(STATUSES, 'completed', 'closed')).toBe(true);
    expect(hasRole(STATUSES, 'Completed', 'done')).toBe(true);
    expect(hasRole(STATUSES, 'on hold', 'closed')).toBe(false);
    expect(hasRole(STATUSES, 'on hold', 'blocked')).toBe(true);
    expect(hasRole(STATUSES, '', 'open')).toBe(false);
    expect(hasRole(STATUSES, 'UNKNOWN', 'open')).toBe(false);
    // A pack that renames its statuses keeps its rules: the role follows the value.
    const renamed: ListItem[] = [{ value: 'Terminé', roles: ['closed', 'done'] }, { value: 'En cours', roles: ['open'] }];
    expect(hasRole(renamed, 'terminé', 'closed')).toBe(true);
    expect(hasRole(renamed, 'En cours', 'my-own-role')).toBe(false);
  });

  it('lists the values of a role and finds the default', () => {
    expect(valuesWithRole(STATUSES, 'closed').map((v) => v.value)).toEqual(['COMPLETED', 'CANCELLED']);
    expect(valuesWithRole(STATUSES, 'archivable')).toEqual([]);
    expect(defaultValue(STATUSES)).toBe('ACTIVE');
    expect(defaultValue([{ value: 'A' }, { value: 'B', roles: ['default'] }])).toBe('B');
    expect(defaultValue([{ value: 'A', roles: ['default'], active: false }, { value: 'B' }])).toBe('B');
    expect(defaultValue([{ value: 'A' }, { value: 'B' }])).toBe('A');
    expect(defaultValue([])).toBeUndefined();
  });
});
