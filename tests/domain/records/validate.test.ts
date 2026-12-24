import { describe, expect, it } from 'vitest';
import { ERRORS_HEADING, problemsText, readDraft } from '../../../src/domain/records';
import { ENTITIES, fixture } from '../../support/records';

const project = ENTITIES.find((def) => def.key === 'project')!;

describe('readDraft: every problem of a form is found and listed together', () => {
  it('given a sound draft, reads the values and finds no problem', () => {
    const { lists } = fixture();
    const reading = readDraft(project, { code: ' p1 ', name: 'Alpha', budget: '1 000', start: '2026-01-05', status: 'done' }, { lists });
    expect(reading.problems).toEqual([]);
    expect(reading.values).toEqual({ code: 'p1', name: 'Alpha', budget: 100000, start: '2026-01-05', status: 'DONE' });
  });

  it('given several wrong entries, lists them all in the order of the fields', () => {
    const { lists } = fixture();
    const reading = readDraft(project, { code: '', name: '  ', budget: 'abc', start: 'soon', progress: '150' }, { lists });
    expect(reading.problems.map((p) => [p.field, p.code])).toEqual([
      ['code', 'REQUIRED'], ['name', 'REQUIRED'], ['budget', 'ENTRY_NUMBER'], ['start', 'ENTRY_DATE'], ['progress', 'INVALID_VALUE'],
    ]);
    expect(problemsText(reading.problems)).toBe([
      ERRORS_HEADING, '', 'Code is required.', 'Name is required.', "'Budget' must be a number.",
      "Start: 'soon' is not a date. Enter it as yyyy-mm-dd, or leave it empty.",
      'Progress: the value cannot be above 100.',
    ].join('\n'));
  });

  it('keeps the values that could be read when others are refused', () => {
    const reading = readDraft(project, { code: 'P1', name: 'Alpha', budget: 'abc' });
    expect(reading.values).toEqual({ code: 'P1', name: 'Alpha' });
    expect(reading.problems).toHaveLength(1);
  });

  it('at creation, a required field left out of the form is missing unless it has a default', () => {
    expect(readDraft(project, { name: 'Alpha' }).problems.map((p) => p.message)).toEqual(['Code is required.']);
    // Status has a default: not typing it is not a problem.
    expect(readDraft(project, { code: 'P1', name: 'Alpha' }).problems).toEqual([]);
  });

  it('in edit mode, fields left out keep the value of the record', () => {
    const before = { id: 'x', _v: 1, code: 'P1', name: 'Alpha' };
    expect(readDraft(project, { budget: '12' }, { before }).problems).toEqual([]);
    expect(readDraft(project, { name: '' }, { before }).problems.map((p) => p.code)).toEqual(['REQUIRED']);
  });

  it('ignores the entries of locked and engine-managed fields', () => {
    const before = { id: 'x', _v: 1, code: 'P1', name: 'Alpha' };
    const reading = readDraft(project, { code: 'P2', createdNote: 'typed', name: 'Beta' }, { before, locked: ['code'] });
    expect(reading.values).toEqual({ name: 'Beta' });
    expect(reading.problems).toEqual([]);
  });

  it('refuses a value the list no longer offers, but keeps the one the record already carries (R-CFG-46)', () => {
    const { lists } = fixture();
    const refusedNew = readDraft(project, { code: 'P1', name: 'A', status: 'LEGACY' }, { lists });
    expect(refusedNew.problems.map((p) => p.code)).toEqual(['NOT_OFFERED']);
    expect(refusedNew.problems[0]!.message).toBe("Status: 'LEGACY' is no longer offered. Choose another value.");
    const before = { id: 'x', _v: 1, code: 'P1', name: 'A', status: 'LEGACY' };
    expect(readDraft(project, { status: 'legacy' }, { lists, before }).problems).toEqual([]);
  });
});
