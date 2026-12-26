// The opening beside the reading: the copy before a conversion, the words of
// the Tracker for a tracker written by a newer add-in, the automatic backups.
import { describe, expect, it } from 'vitest';
import { createI18n } from '../../../src/application/i18n/i18n';
import type { RestorePoint } from '../../../src/application/ports/storage';
import { backupDue, backupsToRemove, keepBeforeUpgrade, listRestorePoints, takeDailyBackup } from '../../../src/application/workspace/restore-points';
import { openingTexts, replacementWarning, stampWriter, storedSchemas, upgradePlan, WRITER_META, type Say } from '../../../src/application/workspace/upgrade';
import { compareSemver } from '../../../src/domain/maintenance/version';
import { GENERIC_PACK } from '../../../src/packs/generic';
import { trackerPack } from '../../../src/packs/tracker';
import { MemoryAdapter } from '../../../src/infrastructure/storage/adapters';
import { MemoryRestorePoints } from '../../../src/infrastructure/storage/restore-points';
import { buildSnapshot } from '../../../src/application/workspace/snapshot';
import { openWorkspace } from '../../support/workspace';
import { parseSnapshot, serializeSnapshot } from '../../../src/infrastructure/storage/snapshot-codec';
import { ENGINE_SCHEMA, SNAPSHOT_FORMAT } from '../../../src/domain/workspace/format';

const sayOf = (labels: Record<string, string>): Say => {
  const i18n = createI18n({ locale: 'en', labels: () => labels });
  return (key, fallback, params) => (i18n.has(key) ? i18n.t(key, params) : fallback);
};
const tracker = sayOf(trackerPack.labels);
const plain = sayOf({});
const point = (id: string, reason: RestorePoint['reason'], takenOn: string): RestorePoint => ({ id, reason, takenOn, takenBy: '', pack: { id: 'p', version: 1 }, records: 0, gestures: 0 });

describe('verdict of a stored workspace and the copy before a conversion (Dat_Migrations, Tst_Compat)', () => {
  it('R-APP-09 R-APP-63 C-APP-07 the verdicts of Tst_Compat: only a conversion sets a copy aside first', () => {
    const plan = (stored: number, min: number, engine: number) => upgradePlan({ schemaVersion: stored, minEngineSchema: min }, engine);
    expect(plan(2, 1, 2)).toEqual({ verdict: 'CURRENT', backup: false });
    expect(plan(1, 0, 2)).toEqual({ verdict: 'MIGRATE', backup: true });
    expect(plan(0, 0, 2)).toEqual({ verdict: 'MIGRATE', backup: true });
    expect(plan(3, 1, 2)).toEqual({ verdict: 'NEWER', backup: false });
    expect(plan(3, 2, 2)).toEqual({ verdict: 'NEWER', backup: false });
    expect(plan(3, 3, 2)).toEqual({ verdict: 'TOO_OLD', backup: false });
    expect(plan(2, 3, 2)).toEqual({ verdict: 'TOO_OLD', backup: false });
    expect(plan(2, 0, 2)).toEqual({ verdict: 'CURRENT', backup: false });
    expect(upgradePlan(null)).toEqual({ verdict: 'CURRENT', backup: false });
  });

  it('R-GAP-01 R-APP-09 R-DAT-14 TooOldMessage and NewerMessage say "read-only" with "schema 3", and "keep working" (Tst_Compat), for an application opened in a browser', () => {
    const facts = { storedSchema: 3, minEngine: 3, engine: 2, notices: [] };
    const tooOld = openingTexts({ ...facts, verdict: 'TOO_OLD', readOnly: 'engine reason' }, tracker);
    expect(tooOld.reason).toBe(
      'This tracker was updated by a newer version of the application (tracker schema 3, it needs schema 3 or later; this version is schema 2), so it is open read-only.\n\n'
      + 'Open it with the new version of the application file (index.html): ask the tracker owner for it.',
    );
    const newer = openingTexts({ ...facts, minEngine: 1, verdict: 'NEWER', readOnly: '', notices: ['engine notice'] }, tracker);
    expect(newer.reason).toBeUndefined();
    expect(newer.notices).toEqual([
      'This tracker was updated by a newer version of the application (tracker schema 3, this version is schema 2): you can keep working.\n\n'
      + 'When convenient, open it with the new version of the application file (index.html): ask the tracker owner for it.',
    ]);
    // A pack that words nothing keeps what the opening said.
    expect(openingTexts({ ...facts, verdict: 'TOO_OLD', readOnly: 'engine reason' }, plain).reason).toBe('engine reason');
    expect(openingTexts({ ...facts, verdict: 'NEWER', readOnly: '', notices: ['engine notice'] }, plain).notices).toEqual(['engine notice']);
  });

  it('R-GAP-01 R-DAT-14 a file that will open read-only is announced before it replaces the workspace; no sentence of the pack speaks of Excel or of %TEMP%', () => {
    const say = (params: Record<string, unknown>): string => `read-only: ${params.stored}/${params.min}/${params.engine}`;
    expect(replacementWarning({ schemaVersion: 3, minEngineSchema: 3 }, say, 2)).toBe('read-only: 3/3/2');
    expect(replacementWarning({ schemaVersion: 3, minEngineSchema: 1 }, say, 2)).toBe('');
    expect(replacementWarning({ schemaVersion: 1, minEngineSchema: 0 }, say, 2)).toBe('');
    const said = Object.entries(trackerPack.labels).filter(([key]) => /^(open|maintenance\.update)\./.test(key)).map(([, text]) => text);
    expect(said.length).toBeGreaterThan(5);
    expect(said.filter((text) => /Excel|add-in|%TEMP%/.test(text))).toEqual([]);
  });

  it('R-GAP-02 a converted workspace says so once, with where the copy taken before is; a failed step says the update is tried again', () => {
    const facts = { storedSchema: 1, minEngine: 0, engine: 2, notices: [] };
    expect(openingTexts({ ...facts, verdict: 'MIGRATE', readOnly: '', backup: 'History > Restore points' }, tracker).notices).toEqual([
      'This tracker was updated to this version of the application. Anyone who opens a copy of it needs this version of the application file (index.html), or a later one.\n\n'
      + 'A copy of the tracker as it was before the update: History > Restore points',
    ]);
    expect(openingTexts({ ...facts, verdict: 'MIGRATE', readOnly: 'the conversion to schema 2 failed (boom)' }, tracker).reason).toContain(
      'This tracker could not be fully updated to this version of the application (the conversion to schema 2 failed (boom)), so it is open read-only: the update is tried again the next time it is opened.',
    );
    expect(openingTexts({ ...facts, verdict: 'MIGRATE', readOnly: '' }, plain)).toEqual({ reason: undefined, notices: [] });
    expect(openingTexts({ ...facts, verdict: 'CURRENT', readOnly: 'another configuration', notices: ['n'] }, tracker)).toEqual({ reason: 'another configuration', notices: ['n'] });
  });

  it('R-GAP-02 R-APP-63 C-APP-08 the stored workspace is set aside as a restore point "before the conversion", as it was', async () => {
    const adapter = new MemoryAdapter();
    const ws = await openWorkspace({ pack: GENERIC_PACK, adapter, persist: false, user: () => 'Ana' });
    ws.store.tx({ label: 'fixture' }, (w) => void w.insert('project', { code: 'P-1', name: 'Alpha' }));
    const stored = buildSnapshot(ws.store, () => '2026-03-01T09:00:00.000Z');
    const env = { restorePoints: new MemoryRestorePoints(), newId: () => 'point-1', clock: () => '2026-03-02T08:00:00.000Z' };
    const kept = await keepBeforeUpgrade(env, stored);
    expect(kept).toMatchObject({ id: 'point-1', reason: 'migration', takenOn: '2026-03-02T08:00:00.000Z', pack: { id: 'generic' } });
    expect((await env.restorePoints.load('point-1'))?.tables.project).toHaveLength(1);
    expect(storedSchemas(ws.store)).toEqual({ storedSchema: 1, minEngine: 1 });
  });
});

describe('automatic backups, rotated', () => {
  it('one backup a day: due when none was taken today, never when none is kept', () => {
    const points = [point('b1', 'backup', '2026-03-01T08:00:00Z'), point('m1', 'manual', '2026-03-02T07:00:00Z')];
    expect(backupDue(points, '2026-03-02T09:00:00Z', 3)).toBe(true);
    expect(backupDue(points, '2026-03-01T23:00:00Z', 3)).toBe(false);
    expect(backupDue(points, '2026-03-02T09:00:00Z', 0)).toBe(false);
    expect(backupDue([], '2026-03-02T09:00:00Z', 1)).toBe(true);
  });

  it('the oldest automatic backups go beyond the number kept; points taken for another reason are never rotated', () => {
    const points = [
      point('b1', 'backup', '2026-03-01T08:00:00Z'), point('b3', 'backup', '2026-03-03T08:00:00Z'), point('m1', 'manual', '2026-02-01T07:00:00Z'),
      point('b2', 'backup', '2026-03-02T08:00:00Z'), point('i1', 'import', '2026-01-01T07:00:00Z'),
    ];
    expect(backupsToRemove(points, 2)).toEqual(['b1']);
    expect(backupsToRemove(points, 1)).toEqual(['b2', 'b1']);
    expect(backupsToRemove(points, 5)).toEqual([]);
  });

  it('opening the workspace on three days with two backups kept leaves the two most recent, and the points taken on demand', async () => {
    const ws = await openWorkspace({ pack: GENERIC_PACK, adapter: new MemoryAdapter(), persist: false, user: () => 'Ana' });
    let now = '2026-03-01T08:00:00.000Z';
    let n = 0;
    const env = { restorePoints: new MemoryRestorePoints(), newId: () => `id-${++n}`, clock: () => now };
    await env.restorePoints.save(point('manual-1', 'manual', '2026-02-20T08:00:00.000Z'), buildSnapshot(ws.store, env.clock));
    expect((await takeDailyBackup(env, ws, 2))?.reason).toBe('backup');
    expect(await takeDailyBackup(env, ws, 2)).toBeNull();
    now = '2026-03-02T08:00:00.000Z';
    await takeDailyBackup(env, ws, 2);
    now = '2026-03-03T08:00:00.000Z';
    await takeDailyBackup(env, ws, 2);
    const kept = await listRestorePoints(env);
    expect(kept.filter((one) => one.reason === 'backup').map((one) => one.takenOn.slice(0, 10)).sort()).toEqual(['2026-03-02', '2026-03-03']);
    expect(kept.some((one) => one.id === 'manual-1')).toBe(true);
    // "Take the backup now" takes one whatever the day; none is taken when the setting keeps none.
    expect((await takeDailyBackup(env, ws, 2, true))?.reason).toBe('backup');
    expect(await takeDailyBackup(env, ws, 0)).toBeNull();
  });
});

describe('a single file: the workspace remembers the application that wrote it last (R-APP-62)', () => {
  it('F-APP-23 R-APP-62 an older application is told of the newer one that wrote the workspace; the newer one marks it', async () => {
    const ws = await openWorkspace({ pack: GENERIC_PACK, adapter: new MemoryAdapter(), persist: false, user: () => 'Ana' });
    expect(stampWriter(ws.store, { version: '2.4.2', build: 'b100' }, compareSemver)).toBeUndefined();
    expect(ws.store.getMeta(WRITER_META)).toEqual({ version: '2.4.2', build: 'b100' });
    // A newer application opens it: it reads the older mark, then leaves its own.
    expect(stampWriter(ws.store, { version: '2.5.0', build: 'b200' }, compareSemver)).toEqual({ version: '2.4.2', build: 'b100' });
    expect(ws.store.getMeta(WRITER_META)).toEqual({ version: '2.5.0', build: 'b200' });
    // The older one again: it is told, and never puts its own mark back.
    expect(stampWriter(ws.store, { version: '2.4.2', build: 'b100' }, compareSemver)).toEqual({ version: '2.5.0', build: 'b200' });
    expect(ws.store.getMeta(WRITER_META)).toEqual({ version: '2.5.0', build: 'b200' });
    // A read-only workspace is never marked.
    ws.store.setReadOnly('test');
    stampWriter(ws.store, { version: '9.0.0', build: 'z' }, compareSemver);
    expect(ws.store.getMeta(WRITER_META)).toEqual({ version: '2.5.0', build: 'b200' });
  });
});

describe('opening a stored workspace (App_Main.PrepareWorkbook)', () => {
  it('R-APP-01 C-APP-04 a file is a workspace only when it carries the marker of the format; anything else is refused whole, never half read', () => {
    expect(SNAPSHOT_FORMAT).toBe('jalons');
    expect(parseSnapshot('{"tables":{"project":[]},"schemaVersion":1}')).toMatchObject({ ok: false, refusal: { code: 'FILE_NOT_JALONS' } });
    expect(parseSnapshot('not even json')).toMatchObject({ ok: false, refusal: { code: 'FILE_NOT_JSON' } });
    expect(parseSnapshot(`{"format":"${SNAPSHOT_FORMAT}","tables":{}}`)).toMatchObject({ ok: false, refusal: { code: 'FILE_NO_VERSION' } });
    expect(parseSnapshot(`{"format":"${SNAPSHOT_FORMAT}","schemaVersion":1,"tables":{"project":[{"id":"p1","name":"Alpha"}]}}`).ok).toBe(true);
  });

  it('F-APP-01 R-APP-02 the preparation in its order: the verdict, the copy before a conversion, the opening, then the mark of the application that opened it', async () => {
    // A workspace stored by an older engine (schema 1), opened by an engine of schema 2.
    const adapter = new MemoryAdapter();
    const before = await openWorkspace({ pack: GENERIC_PACK, adapter, persist: false, user: () => 'Ana' });
    before.store.tx({ label: 'fixture' }, (w) => void w.insert('project', { code: 'P-1', name: 'Alpha' }));
    const stored = parseSnapshot(serializeSnapshot(buildSnapshot(before.store, () => '2026-03-01T09:00:00.000Z')));
    expect(stored.ok).toBe(true);
    if (!stored.ok) return;
    await adapter.save(stored.value, { kind: 'load', gesture: { label: 'Import', undoable: false }, changes: [], entities: [] });
    const steps: string[] = [];
    // 1. The verdict, read from the markers of the stored workspace alone.
    const plan = upgradePlan({ schemaVersion: stored.value.schemaVersion, minEngineSchema: stored.value.minEngineSchema }, ENGINE_SCHEMA + 1);
    steps.push(`verdict ${plan.verdict}`);
    expect(plan).toEqual({ verdict: 'MIGRATE', backup: true });
    // 2. The copy, before anything is written.
    const env = { restorePoints: new MemoryRestorePoints(), newId: () => 'before-conversion', clock: () => '2026-03-02T08:00:00.000Z' };
    const kept = plan.backup ? await keepBeforeUpgrade(env, stored.value) : null;
    steps.push(`copy ${kept?.reason}`);
    // 3. The opening converts and seeds; 4. the application marks the workspace it opened (last_opened_by_version).
    const ws = await openWorkspace({ pack: GENERIC_PACK, adapter, persist: false, user: () => 'Ana', engineSchema: ENGINE_SCHEMA + 1 });
    steps.push(`opened ${ws.verdict}${ws.store.readOnly().on ? ' read-only' : ''}`);
    expect(stampWriter(ws.store, { version: '2.4.2', build: 'b1' }, compareSemver) ?? null).toBeNull();
    steps.push(`marked ${JSON.stringify(ws.store.getMeta(WRITER_META))}`);
    expect(steps).toEqual(['verdict MIGRATE', 'copy migration', 'opened MIGRATE', 'marked {"version":"2.4.2","build":"b1"}']);
    // The copy holds the workspace as it was: without the mark, at its former schema.
    const copy = await env.restorePoints.load('before-conversion');
    expect(copy?.schemaVersion).toBe(1);
    expect(copy?.tables.project).toHaveLength(1);
    expect(storedSchemas(ws.store).storedSchema).toBe(ENGINE_SCHEMA + 1);
    // A workspace that is current is opened without any copy.
    expect(upgradePlan({ schemaVersion: ENGINE_SCHEMA, minEngineSchema: 1 }, ENGINE_SCHEMA)).toEqual({ verdict: 'CURRENT', backup: false });
  });
});
