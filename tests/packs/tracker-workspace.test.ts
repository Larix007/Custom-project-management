// The life of a Tracker workspace (inventory 02, sections A to F): its creation,
// its versions, its conversion step by step, the read-only openings, soft
// deletion and Restore Deleted. The Excel workbook is replaced by a workspace
// (docs/parite/remplacements.md): the rules below are the ones that remain.
// Oracles: Dat_Install.bas, Dat_Migrations.bas, Dat_Deleted.bas, Tst_Deleted.bas.
import { describe, expect, it } from 'vitest';
import { deleteRecords, restoreDeleted } from '../../src/application/records/actions';
import { META } from '../../src/domain/model/kernel';
import type { Snapshot } from '../../src/domain/model/records';
import { restoreChoices } from '../../src/domain/records/restore';
import { compatibility, ENGINE_SCHEMA, MIN_ENGINE_SCHEMA, SNAPSHOT_FORMAT, snapshotFileName } from '../../src/domain/workspace/format';
import { MemoryAdapter } from '../../src/infrastructure/storage/adapters';
import { trackerPack } from '../../src/packs/tracker';
import { TRACKER_DATA_UPDATE_LEVEL } from '../../src/packs/tracker/seeds';
import { trackerFixture } from '../application/work/support';
import { openWorkspace, type TestOpenOptions } from '../support/workspace';
import { pack } from './tracker-helpers';

const NOW = '2027-01-15T10:00:00.000Z';
const open = (adapter: MemoryAdapter, more: Partial<TestOpenOptions> = {}) =>
  openWorkspace({ pack: trackerPack, adapter, persist: true, debounceMs: 0, clock: () => NOW, user: () => 'Ana', ...more });

async function stored(change: (snapshot: Snapshot) => void = () => undefined): Promise<MemoryAdapter> {
  const adapter = new MemoryAdapter();
  const ws = await open(adapter);
  await ws.persistence?.stop();
  const snapshot = (await adapter.load())!;
  change(snapshot);
  return new MemoryAdapter(snapshot);
}

describe('creating and opening a Tracker workspace', () => {
  it('F-DAT-01, C-DAT-53, C-DAT-54, C-DAT-56, C-DAT-57 a new workspace: every table of the pack, the delivered data, its versions, who created it and when', async () => {
    const adapter = new MemoryAdapter();
    const ws = await open(adapter);
    expect(ws.created).toBe(true);
    expect(ws.verdict).toBe('CURRENT');
    // The 37 tables exist from the start, each under its own name.
    for (const def of pack.entities) expect(ws.store.entityDef(def.key)?.exportTable, def.key).toBe(def.exportTable);
    expect(pack.entities).toHaveLength(37);
    // The versions: the schema of the storage, the lowest application that may write it, the level of the delivered data.
    expect(ws.store.getMeta(META.schemaVersion)).toBe(ENGINE_SCHEMA);
    expect(ws.store.getMeta(META.minEngineSchema)).toBe(MIN_ENGINE_SCHEMA);
    // A new workspace starts at the level of the ten data updates of the Tracker; the updates of the pack are numbered from 1 on top of it.
    expect(TRACKER_DATA_UPDATE_LEVEL).toBe(10);
    expect(ws.store.getMeta(META.packUpdateDone)).toBe(trackerPack.updates!.length);
    expect(ws.updates.done).toEqual(trackerPack.updates!.map((update) => update.number));
    expect(ws.store.getMeta(META.pack)).toMatchObject({ id: trackerPack.id });
    expect(ws.store.getMeta(META.createdOn)).toBe(NOW);
    expect(ws.store.getMeta(META.createdBy)).toBe('Ana');
    // The referentials are filled (R-DAT-98), the business tables are empty.
    expect(ws.store.table('activityType').count()).toBe(76);
    expect(ws.store.table('project').count()).toBe(0);
    await ws.persistence?.stop();
    expect(await adapter.load()).toMatchObject({ format: SNAPSHOT_FORMAT, schemaVersion: ENGINE_SCHEMA });
  });

  it('R-DAT-01, C-DAT-59, C-DAT-60 a workspace is told by its format and its configuration, never by its name; one file per team', async () => {
    const adapter = await stored();
    expect((await adapter.load())!.format).toBe('jalons');
    expect(snapshotFileName('Team A-Tracker')).toBe('Team A-Tracker.jalons.json');
    expect(snapshotFileName('Team A-Tracker.jalons.json')).toBe('Team A-Tracker.jalons.json');
    // A workspace made with another configuration is not a Tracker: it opens read-only.
    const other = await openWorkspace({ pack: { ...trackerPack, id: 'other' }, adapter, persist: false, clock: () => NOW, user: () => 'Ana' });
    expect(other.store.readOnly().on).toBe(true);
    expect(other.store.readOnly().reason).toContain("made with the configuration 'tracker'");
  });

  it('F-DAT-03, R-DAT-10, R-DAT-14, R-DAT-16, R-DAT-23, R-DAT-24, C-DAT-55 an older workspace is converted at the opening, step by step, each step recorded once', async () => {
    const adapter = await stored();
    const ran: number[] = [];
    const migrations = [
      { to: 3, description: 'third', run: () => void ran.push(3) },
      { to: 2, description: 'second', run: () => void ran.push(2) },
      { to: 1, description: 'already there', run: () => void ran.push(1) },
      { to: 5, description: 'not of this application yet', run: () => void ran.push(5) },
    ];
    const ws = await open(adapter, { engineSchema: 3, migrations });
    expect(ws.verdict).toBe('MIGRATE');
    // In ascending order, only the steps between the stored version and the one of the application.
    expect(ran).toEqual([2, 3]);
    expect(ws.store.getMeta(META.schemaVersion)).toBe(3);
    expect(ws.store.readOnly().on).toBe(false);
    await ws.persistence?.stop();
    // Opened again: nothing is converted twice.
    const again = await open(adapter, { engineSchema: 3, migrations });
    expect(again.verdict).toBe('CURRENT');
    expect(ran).toEqual([2, 3]);
    // The version reads as a whole number; anything else is the first schema.
    expect(compatibility(3, 1, 3)).toBe('CURRENT');
    expect(compatibility(2, 1, 3)).toBe('MIGRATE');
  });

  it('R-DAT-20 a step that fails: the workspace stays at the last good step, read-only, and the failure is logged', async () => {
    const adapter = await stored();
    const logs: string[] = [];
    const migrations = [
      { to: 2, description: 'fine', run: () => undefined },
      { to: 3, description: 'broken', run: () => { throw new Error('bad data'); } },
    ];
    const ws = await open(adapter, { engineSchema: 3, migrations, log: (level, message) => void logs.push(`${level} ${message}`) });
    expect(ws.store.getMeta(META.schemaVersion)).toBe(2);
    expect(ws.store.readOnly()).toEqual({ on: true, reason: 'the conversion to schema 3 failed (bad data)' });
    expect(logs).toContain('WARN Conversion to schema 3 (broken) failed: bad data');
    // The data are still read.
    expect(ws.store.table('activityType').count()).toBe(76);
  });

  it('F-DAT-05, R-DAT-12, R-DAT-25 a workspace that asks for a newer application opens read-only: it is read, never written', async () => {
    const adapter = await stored((snapshot) => {
      snapshot.schemaVersion = ENGINE_SCHEMA + 2;
      snapshot.minEngineSchema = ENGINE_SCHEMA + 1;
    });
    const ws = await open(adapter);
    expect(ws.verdict).toBe('TOO_OLD');
    expect(ws.store.readOnly()).toEqual({ on: true, reason: 'this workspace was written by a newer version of the application: update the application to change it' });
    expect(ws.store.table('stage').count()).toBe(5);
    expect(ws.store.tryTx({ label: 'x' }, (w) => w.insert('project', { number: 'P-1', name: 'One' }))).toMatchObject({ ok: false, refusal: { code: 'READ_ONLY' } });
    expect(ws.settings.set('Tracker_GanttScale', 'MONTHS')).toMatchObject({ ok: false, refusal: { code: 'READ_ONLY' } });
    // The delivered data are not updated either: nothing is written at the opening.
    await ws.persistence?.stop();
    expect(adapter.saves).toBe(0);
  });

  it('F-DAT-06, R-DAT-11 a workspace written by a newer schema that this application may still write: one notice, once; its version is kept', async () => {
    const adapter = await stored((snapshot) => { snapshot.schemaVersion = ENGINE_SCHEMA + 1; });
    const first = await open(adapter);
    expect(first.verdict).toBe('NEWER');
    expect(first.store.readOnly().on).toBe(false);
    expect(first.notices).toEqual(['This workspace was written by a newer version of the application: some of its data may not show here.']);
    // Tolerant reading: what this application knows is read; the stored version is not claimed down.
    expect(first.store.getMeta(META.schemaVersion)).toBe(ENGINE_SCHEMA + 1);
    expect(first.store.table('activityType').count()).toBe(76);
    await first.persistence?.stop();
    const second = await open(adapter);
    expect(second.notices).toEqual([]);
  });
});

describe('soft deletion and Restore Deleted on a Tracker workspace', () => {
  it('F-DAT-08 Delete marks the record and its living descendants with one stamp; they leave every reading but stay in the tables', async () => {
    const fx = await trackerFixture();
    const a = fx.activity({ transition: fx.x1.id, type: fx.partTypes[0]!.id });
    const task = fx.ws.store.tx({ label: 'task' }, (w) => w.insert('task', { activity: a.id, title: 'Check' }).id);
    // The confirmation says what goes with it.
    expect(fx.ws.store.deleteImpact('transition', [fx.x1.id])).toMatchObject({ counts: { transition: 1, activity: 1, task: 1 }, total: 3 });
    const deleted = deleteRecords(fx.ws.store, 'transition', [fx.x1.id], { label: 'Delete PN Level' });
    expect(deleted.ok).toBe(true);
    const marks = [fx.get('transition', fx.x1.id), fx.get('activity', a.id), fx.get('task', task)].map((rec) => [rec._deletedOn, rec._deletedBy]);
    expect(marks).toEqual([[NOW, 'Ana'], [NOW, 'Ana'], [NOW, 'Ana']]);
    expect(fx.ws.store.table('activity').all()).toEqual([]);
    expect(fx.ws.store.table('activity').all({ includeDeleted: true })).toHaveLength(1);
    expect(fx.ws.store.table('transition').all().map((rec) => rec.id)).toEqual([fx.x2.id]);
    // The other PN Level and the project are untouched.
    expect(fx.get('project', fx.project.id)._deletedOn ?? '').toBe('');
  });

  it('F-DAT-09, C-DAT-100 Restore Deleted lists what is deleted under a living parent; restoring brings back what was deleted with it; a deleted parent comes first', async () => {
    const fx = await trackerFixture();
    const a = fx.activity({ transition: fx.x1.id, type: fx.partTypes[0]!.id });
    expect(fx.ws.store.restoreCandidates()).toEqual([]);
    expect(fx.ws.i18n.t('restore.nothing')).toBe('Nothing is deleted.');
    deleteRecords(fx.ws.store, 'transition', [fx.x1.id], { label: 'Delete PN Level' });
    // Only the PN Level is offered: its activity went with it and comes back with it.
    const candidates = fx.ws.store.restoreCandidates();
    expect(candidates.map((candidate) => [candidate.entity, candidate.id])).toEqual([['transition', fx.x1.id]]);
    const choices = restoreChoices(candidates, (key) => fx.ws.store.entityDef(key));
    expect(choices[0]!.label).toContain('PN Level');
    // The words of the five kinds of records that are deleted this way.
    expect(['project', 'part', 'transition', 'activity', 'task'].map((key) => fx.ws.store.entityDef(key)!.label)).toEqual(['Project', 'Part', 'PN Level', 'Activity', 'Task']);
    const restored = restoreDeleted(fx.ws.store, { entity: 'transition', id: fx.x1.id }, { label: 'Restore Deleted' });
    expect(restored.ok).toBe(true);
    expect(fx.get('activity', a.id)._deletedOn ?? '').toBe('');
    expect(fx.ws.store.restoreCandidates()).toEqual([]);
    // A deleted record holds its place: it is restored, never created again (Dat_Deleted, "restore it with Setup > Restore Deleted...").
    deleteRecords(fx.ws.store, 'activity', [a.id], { label: 'Delete Activity' });
    const twin = fx.ws.store.tryTx({ label: 'New Activity' }, (w) => w.insert('activity', { project: fx.project.id, transition: fx.x1.id, type: fx.partTypes[0]!.id }));
    // The store hands the refusal over in the words of the Tracker (Dom_Deleted, Tst_Deleted l. 77).
    expect(twin.ok ? '' : twin.refusal.message).toMatch(/^The activity P-100 \/ 0332417130 - CR \/ CRAM Created was deleted on \d{4}-\d\d-\d\d by .+: restore it with Setup > Restore Deleted\.\.\.$/);
    // A record whose parent is deleted is not offered: the parent first.
    deleteRecords(fx.ws.store, 'transition', [fx.x1.id], { label: 'Delete PN Level' });
    expect(fx.ws.store.restoreCandidates().map((candidate) => candidate.entity)).toEqual(['transition']);
    const refused = restoreDeleted(fx.ws.store, { entity: 'activity', id: a.id }, { label: 'Restore Deleted' });
    expect(refused.ok).toBe(false);
    expect(fx.get('activity', a.id)._deletedOn).toBe(NOW);
  });

  it('R-DAT-44, C-DAT-63 a project is archivable once COMPLETED, CANCELLED or deleted, and only with a number', async () => {
    const fx = await trackerFixture();
    const archivable = (rec: Record<string, unknown>): boolean =>
      String(rec['number'] ?? '') !== '' && (String(rec['_deletedOn'] ?? '') !== '' || fx.ws.lists.hasRole('PROJECT_STATUS', rec['status'], 'archivable'));
    const make = (values: Record<string, unknown>) => fx.ws.store.tx({ label: 'p' }, (w) => w.insert('project', values).id);
    const done = make({ number: 'P-200', name: 'Done', status: 'COMPLETED' });
    const cancelled = make({ number: 'P-300', name: 'Stopped', status: 'CANCELLED' });
    const held = make({ number: 'P-400', name: 'Held', status: 'ON_HOLD' });
    fx.ws.store.softDelete('project', [held], { label: 'Delete Project' });
    const all = fx.ws.store.table('project').all({ includeDeleted: true });
    expect(all.filter(archivable).map((rec) => rec.id).sort()).toEqual([done, cancelled, held].sort());
    // An active project is not; neither is an empty status (it reads ACTIVE).
    expect(archivable(fx.get('project', fx.project.id))).toBe(false);
  });
});
