// A project that has a schedule baseline is archived with it (Dat_Archive.Perimeter: tb_schedule_baselines and
// tb_schedule_baseline_dates leave with their project), on the Tracker pack and on the generic one.
import { describe, expect, it } from 'vitest';
import { archiveCandidates, archiveProjects } from '../../../src/application/archive/export';
import { applyImport, planImport, readArchiveFile } from '../../../src/application/archive/import';
import { libraryOf } from '../../../src/application/documents/library';
import { takeBaseline } from '../../../src/application/planning/baselines';
import { MemoryAdapter } from '../../../src/infrastructure/storage/adapters';
import { GENERIC_PACK } from '../../../src/packs/generic';
import { testDocuments } from '../../support/documents';
import { openWorkspace } from '../../support/workspace';
import { docFixture } from '../documents/support';

describe('a project with a schedule baseline leaves with it', () => {
  it('R-IMP-84 C-IMP-52 R-DAT-45 C-DAT-64 Tracker: the versions and their lines are archived with the project, in one gesture that Undo brings back', async () => {
    const f = await docFixture('2026-11-23T14:05:09.000Z');
    const { store } = f.ws;
    const type = store.table('activityType').all().find((item) => item.level !== 'PROJECT')!;
    store.tx({ label: 'fixture' }, (w) => void w.insert('activity', { project: f.project, transition: f.x1, type: type.id, forecastDate: '2027-02-01' }));
    const taken = takeBaseline(f.ws, { projectIds: [f.project], name: 'Gate 2', reason: 'Approved plan', approvedBy: 'Ann Smith' });
    expect(taken.ok ? '' : taken.refusal.message).toBe('');
    expect(store.table('scheduleBaseline').count()).toBe(1);
    const lines = store.table('scheduleBaselineLine').count();
    expect(lines).toBeGreaterThan(0);
    // A version is still removed by no screen (R-PLN-28).
    const baseline = store.table('scheduleBaseline').all()[0]!;
    expect(store.tryTx({ label: 'Delete' }, (w) => void w.remove('scheduleBaseline', baseline.id)).ok).toBe(false);
    store.tx({ label: 'Close' }, (w) => w.update('project', f.project, { status: 'COMPLETED' }));
    const done = await archiveProjects(f.ws, {}, [f.project], 'Team-Tracker');
    expect(done.ok ? '' : done.refusal.message).toBe('');
    if (!done.ok) return;
    expect(store.table('project').get(f.project)).toBeUndefined();
    expect(store.table('scheduleBaseline').count()).toBe(0);
    expect(store.table('scheduleBaselineLine').count()).toBe(0);
    const text = new TextDecoder().decode(done.value.files[0]!.bytes);
    const doc = JSON.parse(text) as { tables: { name: string; rows: unknown[] }[] };
    expect(doc.tables.find((table) => table.name === 'tb_schedule_baselines')!.rows).toHaveLength(1);
    expect(doc.tables.find((table) => table.name === 'tb_schedule_baseline_dates')!.rows).toHaveLength(lines);
    // One gesture: Undo brings the project back with its version, unaltered.
    expect(store.undo().ok).toBe(true);
    expect(store.table('scheduleBaseline').get(baseline.id)).toMatchObject({ fingerprint: baseline.fingerprint });
    expect(store.table('scheduleBaselineLine').count()).toBe(lines);
    // And the file brings it back into a tracker that no longer has it.
    expect(store.redo().ok).toBe(true);
    const source = readArchiveFile(f.ws, undefined, done.value.files[0]!);
    expect(source.ok ? '' : source.refusal.message).toBe('');
    if (!source.ok) return;
    const planned = planImport(f.ws, source.value);
    expect(planned.ok ? '' : planned.refusal.message).toBe('');
    if (!planned.ok) return;
    const imported = await applyImport(f.ws, f.library, planned.value);
    expect(imported.ok ? '' : imported.refusal.message).toBe('');
    expect(store.table('scheduleBaseline').get(baseline.id)).toMatchObject({ fingerprint: baseline.fingerprint, versionName: 'Gate 2' });
    expect(store.table('scheduleBaselineLine').count()).toBe(lines);
  });

  it('R-IMP-84 generic pack: a finished project with a baseline of its schedule is archived, the baseline with it', async () => {
    const ws = await openWorkspace({ pack: GENERIC_PACK, adapter: new MemoryAdapter(), persist: false, clock: () => '2026-11-07T10:00:00.000Z', user: () => 'Ana' });
    const gateway = testDocuments();
    const library = libraryOf(gateway.files);
    const archivable = ws.lists.values('PROJECT_STATUS').find((value) => value.roles.includes('archivable'))!.value;
    const project = ws.store.tx({ label: 'fixture' }, (w) => {
      const made = w.insert('project', { code: 'ALPHA', name: 'Alpha' });
      w.insert('workItem', { project: made.id, title: 'Sign the contract', due: '2026-12-01' });
      return made.id;
    });
    const taken = takeBaseline(ws, { projectIds: [project], name: 'Lancement' });
    expect(taken.ok ? '' : taken.refusal.message).toBe('');
    ws.store.tx({ label: 'Close' }, (w) => w.update('project', project, { status: archivable }));
    expect(archiveCandidates(ws).map((candidate) => candidate.id)).toEqual([project]);
    const done = await archiveProjects(ws, { library, bundles: gateway.bundles }, [project], 'Jalons');
    expect(done.ok ? '' : done.refusal.message).toBe('');
    expect(ws.store.table('project').count({ includeDeleted: true })).toBe(0);
    expect(ws.store.table('scheduleBaseline').count()).toBe(0);
    expect(ws.store.table('scheduleBaselineLine').count()).toBe(0);
    if (!done.ok) return;
    // Into another workspace: the baseline comes back with the project.
    const other = await openWorkspace({ pack: GENERIC_PACK, adapter: new MemoryAdapter(), persist: false, clock: () => '2026-11-08T10:00:00.000Z', user: () => 'Ana' });
    const otherGateway = testDocuments();
    const source = readArchiveFile(other, otherGateway.bundles, done.value.files[0]!);
    expect(source.ok ? '' : source.refusal.message).toBe('');
    if (!source.ok) return;
    const planned = planImport(other, source.value);
    expect(planned.ok ? '' : planned.refusal.message).toBe('');
    if (!planned.ok) return;
    const imported = await applyImport(other, libraryOf(otherGateway.files), planned.value);
    expect(imported.ok ? '' : imported.refusal.message).toBe('');
    expect(other.store.table('scheduleBaseline').all().map((rec) => rec.name)).toEqual(['Lancement']);
    expect(other.store.table('scheduleBaselineLine').count()).toBe(1);
  });
});
