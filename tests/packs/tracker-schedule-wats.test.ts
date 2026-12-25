// The Schedule rules of the WATS import (inventory 04: R-SCH-31, R-SCH-49, R-SCH-50), with the
// oracles of Tst_StartDate.TestImport and of Tst_WatsImport (Dom_WatsRules): the pure rules,
// then the same cases through the "From WATS" profile on the generic import engine.
import { beforeEach, describe, expect, it } from 'vitest';
import { commitImport, prepareImport, previewImport } from '../../src/application/imports/engine';
import { importProfile } from '../../src/application/imports/profiles';
import type { ImportChoices, SourceCell, SourceSheet } from '../../src/domain/imports';
import { importClosesStep, importStoresStart } from '../../src/domain/work/dates';
import { trackerFixture, type TrackerFixture } from '../application/work/support';

let f: TrackerFixture;
const HEADERS = ['Instance number', 'Project Name', 'Part Number', 'Description', 'Incumbent Vendor Code', 'Incumbent Vendor Name', 'Future vendor code', 'Future Vendor Name'];
type Row = Record<string, SourceCell>;
const row = (part: string, current = '', future = '', more: Row = {}): Row => ({
  'Instance number': 'P-1', 'Project Name': 'One', 'Part Number': part, Description: 'Bracket',
  'Incumbent Vendor Code': current, 'Incumbent Vendor Name': current === '' ? '' : 'Vendor', 'Future vendor code': future, 'Future Vendor Name': future === '' ? '' : 'Vendor', ...more,
});
const sheetOf = (rows: Row[]): SourceSheet[] => {
  const headers = [...HEADERS, ...new Set(rows.flatMap((one) => Object.keys(one)).filter((key) => !HEADERS.includes(key)))];
  return [{ name: 'Sheet1', rows: [headers, ...rows.map((one) => headers.map((header) => one[header] ?? null))] }];
};
const prepared = (rows: Row[]) => prepareImport(importProfile(f.ws.config, 'wats')!, sheetOf(rows), 'Report.xlsx')!;
const planOf = (...rows: Row[]) => previewImport(f.ws, prepared(rows), undefined, 2026);
const run = (rows: Row[], choices?: Partial<ImportChoices>) => {
  const done = commitImport(f.ws, prepared(rows), { create: true, fill: true, replace: false, clear: false, ...choices }, 2026);
  if (!done.ok) throw new Error(done.refusal.message);
  return done.value;
};
const all = (entity: string) => f.ws.store.table(entity).all();
const one = (entity: string, field: string, value: unknown) => all(entity).find((rec) => rec[field] === value)!;
let projectId: string;

beforeEach(async () => {
  f = await trackerFixture();
  // Tst_WatsImport.FillTables: project P-1, parts A-1 and A-2, suppliers, two PN Levels, the lines of the first.
  projectId = f.ws.store.tx({ label: 'fixture' }, (w) => {
    const project = w.insert('project', { number: 'P-1', name: 'One' });
    const a1 = w.insert('part', { number: 'A-1', description: 'Bracket' });
    const a2 = w.insert('part', { number: 'A-2', description: 'Bracket' });
    const [s1, s2, s3] = [['0100', 'Alpha'], ['0200', 'Beta'], ['AB 12', 'Gamma']].map((pair) => w.insert('supplier', { number: pair[0], name: pair[1] }));
    const l1 = w.insert('transition', { project: project.id, part: a1.id });
    w.insert('transition', { project: project.id, part: a2.id });
    w.insert('sourcing', { transition: l1.id, role: 'CURRENT', supplier: s1!.id });
    w.insert('sourcing', { transition: l1.id, role: 'FUTURE', supplier: s2!.id });
    w.insert('sourcing', { transition: l1.id, role: 'FUTURE', supplier: s3!.id });
    return project.id;
  });
});

describe('R-SCH-31: a Start Date an import brings (Dom_StartDate.ImportClosesStep / ImportStoresStart)', () => {
  it('R-SCH-31 the import closes a step when the file brings a completion date that differs from the one stored (Tst_StartDate.TestImport)', () => {
    expect(importClosesStep('2027-01-10', null)).toBe(false); // no date in the file
    expect(importClosesStep(null, '2027-01-10')).toBe(true); // a date for a step without one
    expect(importClosesStep('2027-01-09', '2027-01-10')).toBe(true); // another date
    expect(importClosesStep('2027-01-10', '2027-01-10')).toBe(false); // a reopened step with the same Completed On is not closed again
    expect(importClosesStep('2027-01-10', ' 2027-01-10 ')).toBe(false); // the same day as a text
  });

  it('R-SCH-31 stored on a closed step, on a step closed now, on an open one without end (setting (a)); never on an open step with an end', () => {
    expect(importStoresStart(false, false, '2027-01-10')).toBe(true);
    expect(importStoresStart(true, true, '2027-01-10')).toBe(true);
    expect(importStoresStart(true, false, '2027-01-10')).toBe(false);
    expect(importStoresStart(true, false, null)).toBe(true);
    expect(importStoresStart(true, false, null, { createsEnds: true })).toBe(false);
  });

  it('R-SCH-31 through "From WATS": the Gate A Created Date is the Start Date of a closed step and of an open step without end; an open step with an end keeps its derived start, its lead time and its end', () => {
    const closed = f.activity({ project: projectId, type: 'LAUNCH_GATE_A', status: 'COMPLETED', completedOn: '2026-02-20', forecastedCompletionDate: '2026-02-20', leadTime: 10 });
    run([row('A-1', '', '', { 'Gate A Created Date': '2026-01-10' })]);
    expect(f.get('activity', closed.id)).toMatchObject({ status: 'COMPLETED', startDate: '2026-01-10', forecastedCompletionDate: '2026-02-20', leadTime: 10 });

    // Reopened with an end: the start is derived again (end - lead time); the file changes nothing.
    f.ws.store.tx({ label: 'Reopen' }, (w) => { w.update('activity', closed.id, { status: 'OPEN', completedOn: null }); });
    expect(f.get('activity', closed.id).startDate).toBe('2026-02-10');
    run([row('A-1', '', '', { 'Gate A Created Date': '2026-01-05' })], { replace: true });
    expect(f.get('activity', closed.id)).toMatchObject({ status: 'OPEN', startDate: '2026-02-10', forecastedCompletionDate: '2026-02-20', leadTime: 10 });

    // Open without an end: it keeps the start it is given (setting (a)).
    f.ws.store.tx({ label: 'No end' }, (w) => { w.update('activity', closed.id, { forecastedCompletionDate: null }); });
    run([row('A-1', '', '', { 'Gate A Created Date': '2026-01-05' })], { replace: true });
    expect(f.get('activity', closed.id)).toMatchObject({ status: 'OPEN', startDate: '2026-01-05', leadTime: 10 });
    expect(f.get('activity', closed.id).forecastedCompletionDate ?? null).toBeNull();

    // A step the import closes now (its completion date written in the same import) stores the start of the file.
    run([row('A-1', '', '', { 'Gate A Created Date': '2026-01-07', 'GateA Completion Date': '2026-03-01' })], { replace: true });
    expect(f.get('activity', closed.id)).toMatchObject({ status: 'COMPLETED', completedOn: '2026-03-01', startDate: '2026-01-07' });
  });
});

describe('R-SCH-49: the supplier of an existing PN Level is never written (Dom_WatsRules)', () => {
  const report = (...rows: Row[]): string => planOf(...rows).result.buildReport();

  it('R-SCH-49 suppliers compare by their normalized number, never by their name; a blank cell of the report says nothing (Tst_WatsImport)', () => {
    // Blank in the report: nothing, whatever the PN Level has.
    expect(report(row('A-1'), row('A-2'))).not.toContain('supplier differs');
    // The same number; the same number written with other blanks and case ("ab12" for "AB 12").
    expect(report(row('A-1', '0100', '0200'))).not.toContain('supplier differs');
    expect(report(row('A-1', '', 'ab12'))).not.toContain('supplier differs');
    // Another number; "100" is not "0100" (a number is a text: its zeros count).
    expect(report(row('A-1', '0900'))).toContain("'P-1|A-1 (tracker: 0100; file: 0900)'");
    expect(report(row('A-1', '100'))).toContain("'P-1|A-1 (tracker: 0100; file: 100)'");
  });

  it('R-SCH-49 the difference is told with its head and "<PN Level> (tracker: <numbers>; file: <number>)", "none" for a PN Level without supplier', () => {
    const text = report(row('A-1', '', '0900'), row('A-2', '', '0900'));
    expect(text).toContain('Future supplier differs, not changed: the import never changes the supplier of an existing PN Level.');
    expect(text).toContain("'P-1|A-1 (tracker: 0200, AB 12; file: 0900)'");
    expect(text).toContain("'P-1|A-2 (tracker: none; file: 0900)'");
    expect(report(row('A-1', '0900'))).toContain('Current supplier differs, not changed: the import never changes the supplier of an existing PN Level.');
    // Nothing is written: the lines of the PN Level are those it had.
    const before = all('sourcing').map((line) => [line.role, line.supplier]);
    run([row('A-1', '0900', '0900'), row('A-2', '', '0900')]);
    expect(all('sourcing').map((line) => [line.role, line.supplier])).toEqual(before);
  });
});

describe('R-SCH-50: an import never leaves the tracker half written', () => {
  it('R-SCH-50 the supplier lines come with a NEW PN Level only; the same file imported again brings only what is missing, and one undo takes the import back', () => {
    const lines = all('sourcing').length;
    const levels = all('transition').length;
    const stack = f.ws.store.undoStack().length;
    run([row('A-9', '0100', '0200')]);
    expect([all('transition').length, all('sourcing').length]).toEqual([levels + 1, lines + 2]);
    const created = all('transition').find((level) => level.part === one('part', 'number', 'A-9').id)!;
    expect(all('sourcing').filter((line) => line.transition === created.id).map((line) => line.role).sort()).toEqual(['CURRENT', 'FUTURE']);
    // Again: nothing to create, nothing to change (the advice "import the same file again" needs no half-written state).
    expect(planOf(row('A-9', '0100', '0200')).creations).toHaveLength(0);
    // The whole import is ONE gesture of the history (no "close WITHOUT saving"): undone at once.
    expect(f.ws.store.undoStack().length).toBe(stack + 1);
    f.ws.store.undo();
    expect([all('transition').length, all('sourcing').length]).toEqual([levels, lines]);
  });
});
