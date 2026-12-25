// The people and the catalogue rules of inventory 09 on the referential
// lists of a Tracker workspace: roles and their scope, the primary holder of
// a role, the predecessors of a type — the same rules whatever writes.
import { beforeEach, describe, expect, it } from 'vitest';
import { createRecord, deleteRecords, updateRecord } from '../../../src/application/records/actions';
import { recordUsage } from '../../../src/application/referentials/merge';
import { trackerFixture, type TrackerFixture } from '../work/support';

let f: TrackerFixture;
beforeEach(async () => { f = await trackerFixture(); });
const make = (entity: string, values: Record<string, unknown>): string => {
  const made = createRecord(f.ws.store, entity, values);
  if (!made.ok) throw new Error(`${entity}: ${made.refusal.message}`);
  return made.value.id;
};

describe('roles (F-CFG-09, R-CFG-12)', () => {
  it('requires a code and a name, refuses a code twice, and reads an empty scope as BOTH (R-CFG-12)', () => {
    expect(createRecord(f.ws.store, 'role', { name: 'No code' }).ok).toBe(false);
    expect(createRecord(f.ws.store, 'role', { code: 'TST' }).ok).toBe(false);
    const id = make('role', { code: 'TST', name: 'Tester' });
    const def = f.ws.store.entityDef('role')!;
    const role = f.get('role', id);
    expect([role.scope ?? def.fields.find((field) => field.key === 'scope')!.emptyMeans, role.isActive]).toEqual(['BOTH', true]);
    expect(createRecord(f.ws.store, 'role', { code: 'tst', name: 'Twin' }).ok).toBe(false);
    expect(createRecord(f.ws.store, 'role', { code: 'T2', name: 'Other', scope: 'EVERYWHERE' }).ok).toBe(false);
  });

  it('does not narrow the scope of a role while an assignment needs it, naming the places (R-CFG-12)', () => {
    const role = make('role', { code: 'TST', name: 'Tester', scope: 'BOTH' });
    const ana = make('employee', { firstName: 'Ana', lastName: 'Diaz' });
    make('assignment', { project: f.project.id, transition: f.x1.id, role, employee: ana });
    const narrowed = updateRecord(f.ws.store, 'role', role, { scope: 'PROJECT' });
    expect(!narrowed.ok && narrowed.refusal.code).toBe('WORK_ROLE_SCOPE_IN_USE');
    expect(!narrowed.ok && narrowed.refusal.message).toContain('- P-100 / 0332417130');
    expect(updateRecord(f.ws.store, 'role', role, { scope: 'TRANSITION' }).ok).toBe(true);
    expect(recordUsage(f.ws, 'role', role).map((line) => [line.entity, line.ids.length])).toEqual([['assignment', 1]]);
  });
});

describe('role assignments and their primary holder (F-CFG-10, R-CFG-13, R-CFG-14)', () => {
  it('keeps one primary holder per project, PN Level and role: the first, the one ticked, then the next one left (R-CFG-14)', () => {
    const role = make('role', { code: 'TST', name: 'Tester', scope: 'BOTH' });
    const ana = make('employee', { firstName: 'Ana', lastName: 'Diaz' });
    const bob = make('employee', { firstName: 'Bob' });
    const first = make('assignment', { project: f.project.id, role, employee: ana });
    expect(f.get('assignment', first).isPrimary).toBe(true);
    const second = make('assignment', { project: f.project.id, role, employee: bob });
    expect(f.get('assignment', second).isPrimary).toBeFalsy();
    expect(updateRecord(f.ws.store, 'assignment', second, { isPrimary: true }).ok).toBe(true);
    expect(f.get('assignment', first).isPrimary).toBe(false);
    // F-CFG-10: deleting an assignment really erases the line, and the holder left becomes primary.
    expect(deleteRecords(f.ws.store, 'assignment', [second]).ok).toBe(true);
    expect(f.ws.store.table('assignment').get(second)).toBeUndefined();
    expect(f.get('assignment', first).isPrimary).toBe(true);
  });

  it('refuses the same person twice in a role on the same line, and a role outside its scope (R-CFG-13)', () => {
    const role = make('role', { code: 'TST', name: 'Tester', scope: 'TRANSITION' });
    const ana = make('employee', { firstName: 'Ana', lastName: 'Diaz' });
    make('assignment', { project: f.project.id, transition: f.x1.id, role, employee: ana });
    expect(createRecord(f.ws.store, 'assignment', { project: f.project.id, transition: f.x1.id, role, employee: ana }).ok).toBe(false);
    const onProject = createRecord(f.ws.store, 'assignment', { project: f.project.id, role, employee: ana });
    expect(!onProject.ok && onProject.refusal.code).toBe('WORK_ROLE_SCOPE');
  });
});

describe('the predecessors of a type (R-CFG-18)', () => {
  it('refuses a type that names itself and a loop, naming its path (R-CFG-18)', () => {
    const [a, b, c] = f.partTypes;
    const self = updateRecord(f.ws.store, 'activityType', a!.id, { predecessors: [a!.id] });
    expect(!self.ok && self.refusal.code).toBe('WORK_PREDECESSOR_SELF');
    expect(updateRecord(f.ws.store, 'activityType', a!.id, { predecessors: [] }).ok).toBe(true);
    expect(updateRecord(f.ws.store, 'activityType', b!.id, { predecessors: [a!.id] }).ok).toBe(true);
    expect(updateRecord(f.ws.store, 'activityType', c!.id, { predecessors: [b!.id] }).ok).toBe(true);
    const loop = updateRecord(f.ws.store, 'activityType', a!.id, { predecessors: [c!.id] });
    expect(!loop.ok && loop.refusal.code).toBe('WORK_PREDECESSOR_LOOP');
    expect(!loop.ok && loop.refusal.message).toContain(`${a!.id} -> ${b!.id} -> ${c!.id} -> ${a!.id}`);
  });

  it('R-CFG-13 (Ref_Roles.AssignmentProblem) the PN Level of an assignment is one of its project: form, grid, paste and import take the same refusal', async () => {
    const { refusalText } = await import('../../../src/application/i18n/i18n');
    const role = make('role', { code: 'BUY', name: 'Buyer', scope: 'BOTH' });
    const ana = make('employee', { number: 'E1', firstName: 'Ana', lastName: 'Diaz' });
    const other = make('project', { number: 'P-200', name: 'Beta' });
    const part = f.ws.store.table('part').get(String(f.x1.part))!;
    const elsewhere = make('transition', { project: other, part: part.id });
    // A PN Level of another project: refused with the sentence of the Tracker, on the PN Level.
    const refused = createRecord(f.ws.store, 'assignment', { project: f.project.id, transition: elsewhere, role, employee: ana });
    expect(refused.ok).toBe(false);
    if (refused.ok) return;
    expect(refused.refusal).toMatchObject({ code: 'WORK_ASSIGNMENT_OTHER_LINE', field: 'transition' });
    expect(refusalText(f.ws.i18n, refused.refusal)).toBe(`The PN Level P-200|${String(part.number)} is not one of project ${String(f.project.number)}.`);
    expect(f.ws.store.table('assignment').count()).toBe(0);
    // Its own PN Level is taken; moving it afterwards to the other project alone is refused the same way (a cell typed in the grid).
    const own = make('assignment', { project: f.project.id, transition: f.x1.id, role, employee: ana });
    const moved = updateRecord(f.ws.store, 'assignment', own, { project: other });
    expect(!moved.ok && moved.refusal.code).toBe('WORK_ASSIGNMENT_OTHER_LINE');
    expect(f.get('assignment', own).project).toBe(f.project.id);
    // Both moved together agree again; another field of an assignment is edited freely.
    expect(updateRecord(f.ws.store, 'assignment', own, { project: other, transition: elsewhere }).ok).toBe(true);
    expect(updateRecord(f.ws.store, 'assignment', own, { comments: 'Lead buyer' }).ok).toBe(true);
  });
});
