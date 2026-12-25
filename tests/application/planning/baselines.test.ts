// The baselines of a schedule as use cases, on a Tracker workspace: take, list, state, details, compare, and what never changes.
import { describe, expect, it } from 'vitest';
import {
  approverNames, baselineDetails, baselineProjects, baselineVersions, compareBaselines, CURRENT_DATES, frozenDates, removedVersions, takeBaseline,
} from '../../../src/application/planning/baselines';
import {
  applyRevision, discardRevision, discardRevisionQuestion, revisionsOf, startRevision, startRevisionQuestion, writeTarget,
} from '../../../src/application/planning/revisions';
import type { Rec } from '../../../src/domain/model/records';
import { trackerFixture, type TrackerFixture } from '../work/support';

const FORM = { name: 'Gate 2', reason: 'Approved plan', approvedBy: 'Ann Smith' };

function schedule(f: TrackerFixture) {
  const ssrb = f.activity({ type: 'INIT_SSRB', forecastedCompletionDate: '2027-02-01' });
  const cr = f.activity({ type: 'LAUNCH_LINK_CR', transition: f.x1.id, forecastedCompletionDate: '2027-03-21' });
  const done = f.activity({ type: 'INIT_PN_LIST', forecastedCompletionDate: '2027-01-10', status: 'COMPLETED', completedOn: '2027-01-12' });
  const task = f.ws.store.tx({ label: 'task' }, (w) => w.insert('task', { activity: ssrb.id, title: 'Drawing', forecastDate: '2027-01-25' }).id);
  return { ssrb, cr, done, task };
}
const take = (f: TrackerFixture, projectIds: string[] | 'all' = [f.project.id], form = FORM) => {
  const taken = takeBaseline(f.ws, { projectIds, ...form });
  if (!taken.ok) throw new Error(taken.refusal.message);
  return taken.value;
};

describe('taking a baseline (F-PLN-10, F-PLN-11)', () => {
  it('F-PLN-10 R-PLN-27 freezes every activity and task of the project in one gesture, and says what it froze', async () => {
    const f = await trackerFixture();
    const { ssrb, cr, done, task } = schedule(f);
    const before = f.ws.store.undoStack().length;
    const taken = take(f);
    expect(taken.message).toBe('Schedule baseline taken: version 1 of project P-100, 4 activities and tasks frozen.');
    expect(f.ws.store.undoStack().length).toBe(before + 1);
    const header = f.get('scheduleBaseline', taken.taken[0]!.baselineId);
    expect(header).toMatchObject({ project: f.project.id, projectNumber: 'P-100', version: 1, versionName: 'Gate 2', takenBy: 'Ana', approvedBy: 'Ann Smith', reason: 'Approved plan' });
    expect(String(header.fingerprint)).toMatch(/^F1-[0-9A-F]{8}$/);
    const lines = f.ws.store.table('scheduleBaselineLine').find('baseline', header.id);
    expect(lines.map((line) => line.id)).toEqual([1, 2, 3, 4].map((n) => `${header.id}-000${n}`));
    const of = (activityId: string, taskId = '') => lines.find((line) => line.activityId === activityId && (line.taskId ?? '') === taskId)!;
    expect(of(ssrb.id)).toMatchObject({ partNumber: '', activityType: 'SSRB Sourcing Strategy', forecastedCompletionDate: '2027-02-01', status: 'OPEN', projectNumber: 'P-100', version: 1 });
    expect(of(ssrb.id).completedOn ?? null).toBeNull();
    expect(of(cr.id)).toMatchObject({ partNumber: '0332417130', activityType: 'CR / CRAM Created', forecastedCompletionDate: '2027-03-21' });
    // The completion date is frozen only on a closed activity.
    expect(of(done.id)).toMatchObject({ status: 'COMPLETED', completedOn: '2027-01-12' });
    expect(of(ssrb.id, task)).toMatchObject({ taskTitle: 'Drawing', activityType: 'SSRB Sourcing Strategy', forecastedCompletionDate: '2027-01-25' });
  });

  it('R-PLN-25 C-PLN-18 refuses a version without its name, reason and approver, in the words of the Tracker', async () => {
    const f = await trackerFixture();
    schedule(f);
    expect(takeBaseline(f.ws, { projectIds: [f.project.id], name: ' ', reason: '', approvedBy: 'Ann Smith' }))
      .toMatchObject({ ok: false, refusal: { code: 'PLAN_BL_NEEDS', message: 'A Schedule baseline needs: Version Name, Reason.' } });
    expect(takeBaseline(f.ws, { projectIds: [f.project.id], ...FORM, name: 'x'.repeat(81) })).toMatchObject({ ok: false, refusal: { code: 'PLAN_BL_NAME_LONG' } });
    expect(f.ws.store.table('scheduleBaseline').all()).toHaveLength(0);
  });

  it('R-PLN-26 numbers the versions of a project 1, 2, 3 and refuses a project without activity', async () => {
    const f = await trackerFixture();
    expect(takeBaseline(f.ws, { projectIds: [f.project.id], ...FORM })).toMatchObject({ ok: false, refusal: { message: 'Project P-100 has no activity: there is nothing to freeze.' } });
    schedule(f);
    expect([take(f).taken[0]!.version, take(f).taken[0]!.version]).toEqual([1, 2]);
    expect(baselineVersions(f.ws, f.project.id).map((version) => [version.version, version.label, version.intact])).toEqual([
      [1, 'Version 1 - Gate 2 (2027-01-15)', true], [2, 'Version 2 - Gate 2 (2027-01-15)', true],
    ]);
  });

  it('F-PLN-11 R-PLN-30 C-PLN-22 takes a version of every open project at once, names the projects skipped', async () => {
    const f = await trackerFixture();
    schedule(f);
    f.ws.store.tx({ label: 'fixture' }, (w) => {
      w.insert('project', { number: 'P-200', name: 'Beta' });
      const closed = w.insert('project', { number: 'P-300', name: 'Gamma', status: 'COMPLETED' });
      w.insert('activity', { project: closed.id, type: 'INIT_SSRB' });
    });
    expect(baselineProjects(f.ws).map((project) => project.label)).toEqual(['P-100 - Alpha', 'P-200 - Beta']);
    expect(baselineProjects(f.ws, false)).toHaveLength(3);
    const before = f.ws.store.undoStack().length;
    const taken = take(f, 'all');
    expect(taken.message).toBe('Schedule baselines taken: 1 project(s), 4 activities and tasks frozen. Skipped, no activity: P-200.');
    expect(f.ws.store.undoStack().length).toBe(before + 1);
    expect(f.ws.store.undo().ok).toBe(true);
    expect(f.ws.store.table('scheduleBaseline').all()).toHaveLength(0);
    expect(f.ws.store.table('scheduleBaselineLine').all()).toHaveLength(0);
  });

  it('C-PLN-21 offers the active employees as approvers, "First Last"', async () => {
    const f = await trackerFixture();
    f.ws.store.tx({ label: 'fixture' }, (w) => w.insert('employee', { employeeId: 'E1', firstName: 'Ann', lastName: 'Smith', email: 'ann@example.com' }));
    expect(approverNames(f.ws)).toContain('Ann Smith');
  });
});

describe('a version never changes (F-PLN-12..17)', () => {
  it('R-PLN-28 refuses any edit or removal of a version or of its lines', async () => {
    const f = await trackerFixture();
    schedule(f);
    const id = take(f).taken[0]!.baselineId;
    const edit = f.ws.store.tryTx({ label: 'edit' }, (w) => w.update('scheduleBaseline', id, { versionName: 'Other' }));
    expect(edit).toMatchObject({ ok: false, refusal: { code: 'PLAN_BL_IMMUTABLE' } });
    const line = f.ws.store.tryTx({ label: 'edit' }, (w) => w.update('scheduleBaselineLine', `${id}-0001`, { forecastedCompletionDate: '2028-01-01' }));
    expect(line.ok).toBe(false);
    // No Delete either, of the version or of a line; the project it belongs to may be deleted, the version stays.
    expect(f.ws.store.tryTx({ label: 'delete' }, (w) => w.remove('scheduleBaseline', id))).toMatchObject({ ok: false, refusal: { code: 'PLAN_BL_IMMUTABLE' } });
    expect(f.ws.store.tryTx({ label: 'delete' }, (w) => w.remove('scheduleBaselineLine', `${id}-0001`)).ok).toBe(false);
    expect(f.ws.store.tryTx({ label: 'delete' }, (w) => w.softDelete('scheduleBaseline', [id])).ok).toBe(false);
    expect(f.ws.store.table('scheduleBaselineLine').find('baseline', id)).toHaveLength(4);
    expect(baselineVersions(f.ws, f.project.id)[0]).toMatchObject({ name: 'Gate 2', intact: true });
  });

  it('F-PLN-13 F-PLN-16 R-PLN-29 reads a version Intact, with its statuses; Altered once a row was changed outside the application', async () => {
    const f = await trackerFixture();
    schedule(f);
    const id = take(f).taken[0]!.baselineId;
    expect(baselineDetails(f.ws, id)).toMatchObject({ version: 1, lineCount: 4, intact: true, statuses: 'OPEN 2, COMPLETED 1', reason: 'Approved plan' });
    // A snapshot loaded from a file changed by hand: the stored fingerprint no longer matches.
    const tables = JSON.parse(JSON.stringify(f.ws.store.exportTables())) as Record<string, Rec[]>;
    const first = (tables.scheduleBaselineLine ?? []).find((row) => row.id === `${id}-0001`);
    if (!first) throw new Error('no frozen line in the tables');
    first.forecastedCompletionDate = '2027-12-31';
    f.ws.store.load(tables, f.ws.store.metaEntries());
    expect(baselineVersions(f.ws, f.project.id)[0]).toMatchObject({ intact: false, label: 'Version 1 - Gate 2 (2027-01-15) - Altered' });
    expect(frozenDates(f.ws, id)).toMatchObject({ altered: true });
  });

  it('F-PLN-14 F-PLN-15 R-PLN-31..33 compares a version with the current dates: gap, Added, Removed, summary', async () => {
    const f = await trackerFixture();
    const { ssrb, cr, done } = schedule(f);
    const id = take(f).taken[0]!.baselineId;
    f.ws.store.tx({ label: 'edit' }, (w) => {
      w.update('activity', ssrb.id, { forecastedCompletionDate: '2027-02-13' });
      w.softDelete('activity', [done.id]);
      w.insert('activity', { project: f.project.id, transition: f.x2.id, type: 'LAUNCH_LINK_CR', forecastedCompletionDate: '2027-04-01' });
    });
    const compared = compareBaselines(f.ws, f.project.id, id);
    if (!compared.ok) throw new Error(compared.refusal.message);
    expect(compared.value).toMatchObject({ project: 'P-100', labelA: 'Version 1 - Gate 2 (2027-01-15)', labelB: 'Current dates', altered: false });
    expect(compared.value.rows.map((row) => [row.line, row.label, row.dateA, row.dateB, row.gap, row.change])).toEqual([
      ['', 'Part Number List', '2027-01-10', null, null, 'removed'],
      ['', 'SSRB Sourcing Strategy / Drawing', '2027-01-25', '2027-01-25', 0, ''],
      ['', 'SSRB Sourcing Strategy', '2027-02-01', '2027-02-13', 12, ''],
      ['0332417130', 'CR / CRAM Created', '2027-03-21', '2027-03-21', 0, ''],
      ['0332417131', 'CR / CRAM Created', null, '2027-04-01', null, 'added'],
    ]);
    expect(compared.value.summary).toMatchObject({ late: 1, slip: 12, slipLabel: 'SSRB Sourcing Strategy', endA: '2027-03-21', endB: '2027-04-01', endGap: 11, added: 1, removed: 1 });
    expect(cr.id).toBeTruthy();
    // Two versions: the second against the first; the same one twice is refused; a version that is gone too.
    const second = take(f).taken[0]!.baselineId;
    const versions = compareBaselines(f.ws, f.project.id, id, second);
    expect(versions.ok && versions.value.summary).toMatchObject({ late: 1, added: 1, removed: 1 });
    expect(compareBaselines(f.ws, f.project.id, id, id)).toMatchObject({ ok: false, refusal: { message: 'Choose two different versions.' } });
    expect(compareBaselines(f.ws, f.project.id, 'nope', CURRENT_DATES)).toMatchObject({ ok: false, refusal: { message: 'A version compared no longer exists: Compare Baselines... again.' } });
  });

  it('F-PLN-17 R-PLN-26 names a version removed outside the application and never gives its number again', async () => {
    const f = await trackerFixture();
    schedule(f);
    take(f);
    const second = take(f).taken[0]!.baselineId;
    const tables = JSON.parse(JSON.stringify(f.ws.store.exportTables())) as Record<string, Rec[]>;
    tables.scheduleBaseline = (tables.scheduleBaseline ?? []).filter((row) => row.id !== second);
    f.ws.store.load(tables, f.ws.store.metaEntries());
    expect(removedVersions(f.ws, f.project.id)).toEqual([2]);
    expect(take(f).taken[0]!.version).toBe(3);
  });
});

describe('the revisions of an approved baseline (F-PLN-18, F-PLN-20)', () => {
  it('R-PLN-34..36 opens a draft, applies it with an approver, supersedes the version in force; a draft discarded gives its number back to nobody', async () => {
    const f = await trackerFixture();
    const id = f.project.id;
    expect(writeTarget(f.ws, id)).toEqual({ ok: true, value: { version: 1, needsDraft: true } });
    expect(startRevisionQuestion(f.ws, id)).toMatchObject({ ok: true });
    expect(startRevision(f.ws, id)).toMatchObject({ ok: true, value: { version: 1 } });
    expect(startRevision(f.ws, id)).toMatchObject({ ok: false, refusal: { code: 'PLAN_RV_ALREADY_OPEN' } });
    expect(applyRevision(f.ws, id, ' ')).toMatchObject({ ok: false, refusal: { message: 'State who approves this revision.' } });
    expect(applyRevision(f.ws, id, 'Ann Smith')).toEqual({ ok: true, value: { version: 1 } });
    expect(revisionsOf(f.ws, id)).toEqual([{ number: 1, state: 'current' }]);
    expect(f.ws.store.table('baselineVersion').all()[0]).toMatchObject({ status: 'CURRENT', approvedBy: 'Ann Smith' });
    expect(writeTarget(f.ws, id)).toMatchObject({ ok: false, refusal: { message: 'Baseline v1 is approved and cannot be modified. Start a baseline revision to change it.' } });
    expect(applyRevision(f.ws, id, 'Ann Smith')).toMatchObject({ ok: false, refusal: { code: 'PLAN_RV_ALREADY_APPROVED' } });
    expect(startRevision(f.ws, id)).toMatchObject({ ok: true, value: { version: 2 } });
    expect(writeTarget(f.ws, id)).toEqual({ ok: true, value: { version: 2, needsDraft: false } });
    expect(discardRevisionQuestion(f.ws, id)).toEqual({ ok: true, value: 'Discard the open revision, draft v2? Its 0 line(s) are deleted; the version in force is not touched.' });
    expect(discardRevision(f.ws, id)).toEqual({ ok: true, value: { version: 2, lines: 0 } });
    expect(discardRevision(f.ws, id)).toMatchObject({ ok: false, refusal: { message: 'No revision is open for this project.' } });
    expect(startRevision(f.ws, id)).toMatchObject({ ok: true, value: { version: 2 } });
    expect(applyRevision(f.ws, id, 'Bob Jones')).toEqual({ ok: true, value: { version: 2 } });
    expect(revisionsOf(f.ws, id)).toEqual([{ number: 1, state: 'superseded' }, { number: 2, state: 'current' }]);
    // One gesture per command: the approval is undone as one.
    expect(f.ws.store.undo().ok).toBe(true);
    expect(revisionsOf(f.ws, id)).toEqual([{ number: 1, state: 'current' }, { number: 2, state: 'draft' }]);
  });

  it('R-BUD-83 C-BUD-35 completes the approval trace of the version it supersedes, as the budget versions do: one rule for both', async () => {
    const f = await trackerFixture();
    const id = f.project.id;
    // A version in force that a migration left without its approval trace.
    const old = f.ws.store.tx({ label: 'migrated' }, (w) => w.insert('baselineVersion', { project: id, version: 1, status: 'CURRENT' }));
    expect(startRevision(f.ws, id)).toMatchObject({ ok: true, value: { version: 2 } });
    expect(applyRevision(f.ws, id, { approvedBy: ' Bob Jones ', reference: 'ECR-9', comments: 'Gate review' })).toEqual({ ok: true, value: { version: 2 } });
    const versions = f.ws.store.table('baselineVersion').all().sort((a, b) => Number(a.version) - Number(b.version));
    // Approved when it was opened, by "Unknown"; the new version carries who approved it, when and under what.
    expect(versions[0]).toMatchObject({ status: 'SUPERSEDED', approvedBy: 'Unknown', appliedOn: old.createdOn });
    expect(versions[1]).toMatchObject({ status: 'CURRENT', approvedBy: 'Bob Jones', changeReference: 'ECR-9', comments: 'Gate review' });
    expect(String(versions[1]!.appliedOn)).not.toBe('');
    // A complete trace is kept as it is.
    expect(startRevision(f.ws, id)).toMatchObject({ ok: true, value: { version: 3 } });
    expect(applyRevision(f.ws, id, 'Ann Smith')).toEqual({ ok: true, value: { version: 3 } });
    expect(f.ws.store.table('baselineVersion').all().find((rec) => rec.version === 2)).toMatchObject({ status: 'SUPERSEDED', approvedBy: 'Bob Jones', changeReference: 'ECR-9' });
  });
});
