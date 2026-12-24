// Mass Update, pure rules: the VBA cases of Tst_Mass (TestFamilies, TestRefusals, TestHiddenAndDuplicates,
// TestAppendText, TestPlan*, TestClosingHeldWithDate, TestParentsReopened, TestTextOverCellLimit) as oracles.
import { describe, expect, it } from 'vitest';
import { appendText, buildPlan, closingDetails, resolveSelection, sameMassValue, type MassCell, type MassCellKind, type MassEntry, type MassRecord } from '../../../src/domain/matrix/mass';
import type { MassField, MassKind } from '../../../src/domain/matrix/options';

const cell = (row: number, kind: MassCellKind, key: string, id: string, hidden = false): MassCell => ({ rowId: `r${row}`, kind, key, id, hidden });
const field = (code: string, kind: MassKind, caption = code): MassField => ({ code, caption, field: code, kind });
const entry = (code: string, kind: MassKind, value: unknown, append = false, caption?: string): MassEntry => ({ field: field(code, kind, caption), value, append });
const rec = (label: string, exists: boolean, held: unknown[], closed = false, openSubItems = 0, createProblem = '', parentClosed?: boolean, parentId?: string): MassRecord =>
  ({ label, exists, held, closed, openSubItems, createProblem, parentClosed, parentId });
const rules = { isClosing: (status: unknown): boolean => status === 'COMPLETED' || status === 'CANCELLED' };
const TODAY = '2026-11-10';

describe('Mass Update: the selection (R-SMX-68, R-SMX-69)', () => {
  it('R-SMX-69 fixed cells and whole rows are lines; item cells are items, the empty one may be created; empty sub-item cells are counted', () => {
    const lines = resolveSelection([cell(1, 'fixed', 'T-1', 'T-1'), cell(2, 'row', 'T-2', 'T-2')], false);
    expect(lines).toMatchObject({ ok: true, family: 'line' });
    expect(lines.ok && lines.records).toHaveLength(2);
    const items = resolveSelection([cell(1, 'item', 'T-1|DESIGN', 'A-1'), cell(2, 'item', 'T-2|DESIGN', '')], false);
    expect(items).toMatchObject({ ok: true, family: 'item', empty: 1 });
    expect(items.ok && items.records).toHaveLength(2);
    const subs = resolveSelection([cell(1, 'subItem', 'K-1', 'K-1'), cell(2, 'subItem', 'r2|t', '')], false);
    expect(subs).toMatchObject({ ok: true, family: 'subItem', empty: 1 });
    expect(subs.ok && subs.records).toHaveLength(1);
    expect(resolveSelection([cell(1, 'item', 'P-1|CHARTER', 'A-9')], true)).toMatchObject({ ok: true, family: 'item' });
    expect(resolveSelection([cell(1, 'total', 'x', '')], false)).toMatchObject({ ok: false, code: 'NOTHING' });
  });

  it('R-SMX-69 refuses a mix, lines on a sheet of roots, hidden rows only, nothing, a row without id, no sub-item at all', () => {
    expect(resolveSelection([cell(1, 'fixed', 'T-1', 'T-1'), cell(1, 'item', 'T-1|DESIGN', 'A-1')], false)).toMatchObject({ ok: false, code: 'MIXED', kinds: ['line', 'item'] });
    expect(resolveSelection([cell(1, 'item', 'T-1|DESIGN', 'A-1'), cell(1, 'subItem', 'K-1', 'K-1')], false)).toMatchObject({ ok: false, code: 'MIXED' });
    expect(resolveSelection([cell(1, 'item', 'T-1|DESIGN', 'A-1'), cell(2, 'fixed', 'T-2', 'T-2', true)], false)).toMatchObject({ ok: true, family: 'item' });
    expect(resolveSelection([cell(1, 'row', 'P-1', 'P-1')], true)).toMatchObject({ ok: false, code: 'ROOT_ROWS' });
    expect(resolveSelection([cell(1, 'fixed', 'T-1', 'T-1', true)], false)).toMatchObject({ ok: false, code: 'ALL_HIDDEN', hiddenRows: 1 });
    expect(resolveSelection([], false)).toMatchObject({ ok: false, code: 'NOTHING' });
    expect(resolveSelection([cell(1, 'fixed', 'T-1', 'T-1'), cell(2, 'fixed', '', '')], false)).toMatchObject({ ok: false, code: 'NO_ID' });
    expect(resolveSelection([cell(1, 'subItem', 'r1|t', ''), cell(2, 'subItem', 'r2|t', '')], false)).toMatchObject({ ok: false, code: 'NO_SUB_ITEM', empty: 2 });
  });

  it('R-SMX-69 counts each record once and each hidden row once', () => {
    const lines = resolveSelection([
      cell(1, 'fixed', 'T-1', 'T-1'), cell(1, 'fixed', 'T-1', 'T-1'), cell(1, 'row', 'T-1', 'T-1'), cell(2, 'fixed', 'T-2', 'T-2', true),
      cell(2, 'fixed', 'T-2', 'T-2', true), cell(3, 'fixed', 'T-3', 'T-3', true), cell(4, 'fixed', 't-4', 'T-4'),
    ], false);
    expect(lines).toMatchObject({ ok: true, hiddenRows: 2 });
    expect(lines.ok && lines.records.map((record) => record.id)).toEqual(['T-1', 'T-4']);
    const items = resolveSelection([
      cell(1, 'item', 'T-1|DESIGN', 'A-1'), cell(1, 'item', 'T-1|DESIGN', 'A-1'), cell(2, 'item', 'T-2|DESIGN', ''), cell(3, 'item', 'T-3|DESIGN', ''),
      cell(3, 'item', 'T-3|DESIGN', ''),
    ], false);
    expect(items).toMatchObject({ ok: true, empty: 2, hiddenRows: 0 });
    expect(items.ok && items.records).toHaveLength(3);
  });
});

describe('Mass Update: the plan (R-SMX-72..74)', () => {
  it('R-SMX-72 appends: new text, date, rule, old comment; no rule without an old comment', () => {
    expect(appendText('Call the supplier', 'Old note', TODAY)).toBe('Call the supplier\n2026-11-10\n__________\nOld note');
    expect(appendText('Call the supplier', '', TODAY)).toBe('Call the supplier\n2026-11-10');
    expect(appendText('A', 'B\nC', TODAY)).toBe('A\n2026-11-10\n__________\nB\nC');
    expect(sameMassValue(null, '  ')).toBe(true);
    expect(sameMassValue(' a ', 'a')).toBe(true);
    expect(sameMassValue('a', 'A')).toBe(false);
  });

  it('R-SMX-73 lines: a value already held is not written again; the comment is appended on the record\'s own', () => {
    const entries = [entry('T.STAT', 'status', 'ON HOLD'), entry('T.COM', 'comment', 'Checked', true)];
    const plan = buildPlan('line', entries, [rec('P-1 / 100', true, ['ON HOLD', 'Old']), rec('P-1 / 200', true, ['OPEN', null])], false, TODAY, rules);
    expect(plan.steps).toHaveLength(2);
    expect(plan.counts).toMatchObject({ records: 2, fields: 2, writes: 3, unchanged: 1 });
    expect(plan.steps[0]!.writes[0]).toBe(false);
    expect(plan.steps[0]!.values[1]).toBe('Checked\n2026-11-10\n__________\nOld');
    expect(plan.steps[1]!.values[1]).toBe('Checked\n2026-11-10');
  });

  it('R-SMX-73, R-SMX-74 items: creation of the missing ones when asked, closings counted with the open sub-items, a date reopens', () => {
    const entries = [entry('A.STAT', 'status', 'COMPLETED'), entry('A.FCST', 'date', '2026-12-01')];
    const records = [
      rec('P-1 / 100 - Design', true, ['OPEN', null], false, 3), rec('P-1 / 200 - Design', true, ['COMPLETED', '2026-12-01'], true),
      rec('P-1 / 300 - Design', false, [null, null]), rec('P-1 / 400 - Design', false, [null, null], false, 0, 'The catalogue has no active type'),
    ];
    const created = buildPlan('item', entries, records, true, TODAY, rules);
    expect(created.steps).toHaveLength(2);
    expect(created.counts).toMatchObject({ created: 1, refused: 1, closed: 2, subItemsClosed: 3, unchanged: 2 });
    expect(created.refusals).toEqual([{ label: 'P-1 / 400 - Design', code: 'NOT_CREATED', reason: 'The catalogue has no active type' }]);
    expect(created.steps[1]).toMatchObject({ create: true, record: 3 });
    const only = buildPlan('item', entries, records, false, TODAY, rules);
    expect(only.steps).toHaveLength(1);
    expect(only.counts).toMatchObject({ skipped: 2, created: 0 });
    const nothing = buildPlan('item', [entry('A.STAT', 'status', 'OPEN')], [rec('a', true, ['OPEN']), rec('b', false, [null])], false, TODAY, rules);
    expect(nothing.steps).toHaveLength(0);
    expect(nothing.counts.skipped).toBe(1);
    const reopened = buildPlan('item', [entry('A.FCST', 'date', '2027-01-15')], [rec('a', true, ['2026-12-01'], true)], false, TODAY, rules);
    expect(reopened.counts).toMatchObject({ reopened: 1, closed: 0 });
  });

  it('R-SMX-73 sub-items: a cancelled one without date changes nothing; status and cleared date are two values', () => {
    const entries = [entry('K.STAT', 'status', 'CANCELLED'), entry('K.FCST', 'date', null)];
    const plan = buildPlan('subItem', entries, [rec('t1', true, ['OPEN', '2026-12-01']), rec('t2', true, ['CANCELLED', null], true)], false, TODAY, rules);
    expect(plan.steps).toHaveLength(1);
    expect(plan.counts).toMatchObject({ closed: 1, writes: 2 });
  });

  it('R-SMX-73 a closing status already held is written again after a new date, and reopens nothing', () => {
    const entries = [entry('A.STAT', 'status', 'COMPLETED'), entry('A.FCST', 'date', '2026-12-15')];
    const plan = buildPlan('item', entries, [rec('a', true, ['COMPLETED', '2026-12-01'], true)], false, TODAY, rules);
    expect(plan.steps[0]).toMatchObject({ writes: [true, true], values: ['COMPLETED', '2026-12-15'] });
    expect(plan.counts).toMatchObject({ reopened: 0, closed: 0, unchanged: 0, writes: 2 });
    expect(buildPlan('item', entries, [rec('a', true, ['COMPLETED', '2026-12-15'], true)], false, TODAY, rules).steps).toHaveLength(0);
    const sub = buildPlan('subItem', [entry('K.STAT', 'status', 'COMPLETED'), entry('K.FCST', 'date', '2026-12-15')], [rec('t1', true, ['COMPLETED', null], true, 0, '', true, 'A-1')], false, TODAY, rules);
    expect(sub.steps[0]!.writes[0]).toBe(true);
    expect(sub.counts).toMatchObject({ reopened: 0, parentsReopened: 0 });
  });

  it('R-SMX-74 a date on closed sub-items reopens them and their closed parents, once per parent; an open status too; a closing one does not', () => {
    const records = [
      rec('t1', true, [null], true, 0, '', true, 'A-1'), rec('t2', true, [null], true, 0, '', true, 'a-1'), rec('t3', true, [null], true, 0, '', true, 'A-2'),
      rec('t4', true, [null], false, 0, '', false, 'A-3'), rec('t5', true, [null]),
    ];
    expect(buildPlan('subItem', [entry('K.FCST', 'date', '2026-12-15')], records, false, TODAY, rules).counts).toMatchObject({ parentsReopened: 2, reopened: 3 });
    const one = [rec('t1', true, ['OPEN'], false, 0, '', true, 'A-1')];
    expect(buildPlan('subItem', [entry('K.STAT', 'status', 'CANCELLED')], one, false, TODAY, rules).counts.parentsReopened).toBe(0);
    expect(buildPlan('subItem', [entry('K.STAT', 'status', 'IN PROGRESS')], one, false, TODAY, rules).counts.parentsReopened).toBe(1);
  });

  it('R-SMX-73 a comment that would pass the limit leaves its record as it is, its other fields too', () => {
    const max = 500;
    const fitting = 'o'.repeat(max - 100 - 12 - 10 - 1);
    expect(appendText('n'.repeat(100), fitting, TODAY)).toHaveLength(max);
    const entries = [entry('T.STAT', 'status', 'OPEN'), entry('T.COM', 'comment', 'n'.repeat(100), true, 'Comments')];
    const plan = buildPlan('line', entries, [rec('P-1 / 100', true, ['ON HOLD', `${fitting}o`]), rec('P-1 / 200', true, ['ON HOLD', fitting])], false, TODAY, { ...rules, maxText: max });
    expect(plan.steps.map((step) => step.record)).toEqual([2]);
    expect(plan.counts).toMatchObject({ tooLong: 1, writes: 2 });
    expect(plan.refusals).toEqual([{ label: 'P-1 / 100', code: 'TOO_LONG', reason: 'Comments' }]);
  });

  it('R-SMX-74 a line is neither closed nor reopened by its status; the details name items closed with their open sub-items, sub-items closed alone (Smx_MassPlan.CountClosing, ConfirmDetails)', () => {
    // PN Levels take their status from the same list: writing a closing one on them closes nothing.
    const lines = buildPlan('line', [entry('T.STAT', 'status', 'COMPLETED')], [rec('T-1', true, ['OPEN']), rec('T-2', true, ['OPEN'])], false, TODAY, rules);
    expect(lines.counts).toMatchObject({ records: 2, writes: 2, closed: 0, subItemsClosed: 0, reopened: 0 });
    expect(closingDetails('line', { ...lines.counts, closed: 3 })).toEqual([]);

    const items = buildPlan('item', [entry('A.STAT', 'status', 'COMPLETED')], [rec('A-1', true, ['OPEN'], false, 2), rec('A-2', true, ['COMPLETED'], true)], false, TODAY, rules);
    expect(closingDetails('item', items.counts)).toEqual([
      { key: 'matrix.mass.closing.item', counts: { closed: { noun: 'item', count: 1 }, subItems: { noun: 'openSubItem', count: 2 } } },
    ]);
    const reopened = buildPlan('item', [entry('A.FCST', 'date', '2027-02-01')], [rec('A-1', true, [''], true)], false, TODAY, rules);
    expect(closingDetails('item', reopened.counts)).toEqual([{ key: 'matrix.mass.reopened', counts: { closed: { noun: 'closedItem', count: 1 } } }]);

    const subs = buildPlan('subItem', [entry('K.STAT', 'status', 'CANCELLED')], [rec('K-1', true, ['OPEN']), rec('K-2', true, ['OPEN'])], false, TODAY, rules);
    expect(closingDetails('subItem', subs.counts)).toEqual([{ key: 'matrix.mass.closing.subItem', counts: { closed: { noun: 'subItem', count: 2 } } }]);
    const parents = buildPlan('subItem', [entry('K.FCST', 'date', '2027-02-01')], [rec('K-1', true, [''], true, 0, '', true, 'A-1')], false, TODAY, rules);
    expect(closingDetails('subItem', parents.counts).map((line) => line.key)).toEqual(['matrix.mass.reopened', 'matrix.mass.parents']);
  });
});
