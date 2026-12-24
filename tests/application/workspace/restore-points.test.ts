// The restore points of the workspace (architecture § 8 bis A): importing a
// file over the workspace, starting another one and restoring a point are
// all undone by restoring the copy set aside first.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { HISTORY_SETTINGS } from '../../../src/domain/model/kernel';
import {
  importOverWorkspace, keepStoredWorkspace, leaveWorkspace, listRestorePoints, removeRestorePoint, restoreWorkspace, takeRestorePoint,
} from '../../../src/application/workspace/restore-points';
import { bootWorkspace as boot, exportWorkspace, readWorkspaceFile, type BootOptions } from '../../../src/application/workspace/session';
import { IndexedDbAdapter } from '../../../src/infrastructure/storage/adapters';
import { WORKSPACE_ID } from '../../../src/infrastructure/storage/local-storage';
import { IndexedDbRestorePoints, localRestorePoints, MemoryRestorePoints } from '../../../src/infrastructure/storage/restore-points';
import { GENERIC_PACK } from '../../../src/packs/generic';
import { testEnvironment } from '../../support/workspace';

const onSaveState = (): void => {};
let tick = 0;
// A clock that moves: the points are listed the most recent first.
const clock = (): string => new Date(Date.UTC(2026, 2, 1, 9, 0, tick++)).toISOString().replace(/\.\d+Z$/, 'Z');
let env = testEnvironment({ clock });
const bootWorkspace = (options: Omit<BootOptions, 'onSaveState'>) => boot(env, { ...options, onSaveState });
const open = async () => bootWorkspace({ pack: GENERIC_PACK, storage: (await env.storage.open()).storage });
const addProject = (booted: Awaited<ReturnType<typeof open>>, code: string): string =>
  booted.ws.store.tx({ label: `Add ${code}` }, (w) => w.insert('project', { code, name: `Project ${code}` }).id);
const projectCodes = (booted: Awaited<ReturnType<typeof open>>): unknown[] => booted.ws.store.table('project').all().map((rec) => rec.code).sort();

beforeEach(async () => {
  await new IndexedDbAdapter({ workspaceId: WORKSPACE_ID }).clear();
  env = testEnvironment({ clock });
});

describe('restore points of the workspace', () => {
  it('sets the workspace aside before a file replaces it: the import is undone by restoring the point', async () => {
    const first = await open();
    addProject(first, 'KEEP');
    const exported = readWorkspaceFile(env, exportWorkspace(env, first.ws, 'x').text);
    if (!exported.ok) throw new Error(exported.refusal.message);
    addProject(first, 'LATER');
    const gestures = first.ws.store.undoStack().length;

    const point = await importOverWorkspace(env, first, exported.value);
    expect(point).toMatchObject({ reason: 'import', pack: { id: 'generic' }, gestures, takenBy: first.ws.user() });
    expect(point.records).toBeGreaterThanOrEqual(2);
    expect(await listRestorePoints(env)).toEqual([point]);
    const imported = await open();
    expect(projectCodes(imported)).toEqual(['KEEP']);

    // Undo of the import: the workspace replaced comes back whole, its history with it.
    const restored = await restoreWorkspace(env, imported, point.id, imported);
    expect(restored.ok).toBe(true);
    const back = await open();
    expect(projectCodes(back)).toEqual(['KEEP', 'LATER']);
    expect(back.ws.store.undoStack().map((gesture) => gesture.label).slice(-2)).toEqual(['Add KEEP', 'Add LATER']);
    expect(back.ws.store.undo()).toMatchObject({ ok: true, gesture: { label: 'Add LATER' } });
    // Restoring set the imported workspace aside too: the restoration can be undone the same way.
    const points = await listRestorePoints(env);
    expect(points.map((kept) => kept.reason)).toEqual(['restore', 'import']);
    await back.ws.persistence?.stop();
    expect((await restoreWorkspace(env, back, points[0]!.id, null)).ok).toBe(true);
    const again = await open();
    expect(projectCodes(again)).toEqual(['KEEP']);
    await again.ws.persistence?.stop();
  });

  it('sets the workspace aside before another one is started, and brings it back from the first-run screen', async () => {
    const first = await open();
    addProject(first, 'ONE');
    const { storage, point } = await leaveWorkspace(env, first);
    expect((await env.storage.open()).stored).toBeNull();
    expect(point).toMatchObject({ reason: 'startOver' });
    // Nothing runs: the point is restored into the empty storage.
    const restored = await restoreWorkspace(env, storage, point.id);
    expect(restored.ok && restored.value.pack.id).toBe('generic');
    const back = await open();
    expect(back.ws.created).toBe(false);
    expect(projectCodes(back)).toEqual(['ONE']);
    expect((await listRestorePoints(env)).map((kept) => kept.reason)).toEqual(['startOver']);
    await back.ws.persistence?.stop();
  });

  it('keeps as many points as the setting says, the oldest going first', async () => {
    const booted = await open();
    booted.ws.settings.set(HISTORY_SETTINGS.restorePoints, 2);
    const taken = [];
    for (let n = 0; n < 4; n++) taken.push(await takeRestorePoint(env, booted.ws, 'manual'));
    const kept = await listRestorePoints(env);
    expect(kept.map((point) => point.id)).toEqual([taken[3]!.id, taken[2]!.id]);
    expect(await env.restorePoints.load(taken[0]!.id)).toBeNull();
    await booted.ws.persistence?.stop();
  });

  it('erases a point for good, and says a point that is gone cannot be restored', async () => {
    const booted = await open();
    addProject(booted, 'ONE');
    const point = await takeRestorePoint(env, booted.ws, 'manual');
    await removeRestorePoint(env, point.id);
    expect(await listRestorePoints(env)).toEqual([]);
    const result = await restoreWorkspace(env, booted, point.id, booted);
    expect(result).toMatchObject({ ok: false, refusal: { code: 'RESTORE_POINT_GONE' } });
    // Nothing was set aside nor stopped for a restoration that did not happen.
    expect(await listRestorePoints(env)).toEqual([]);
    addProject(booted, 'TWO');
    await booted.ws.persistence?.flush();
    expect((await env.storage.open()).stored?.tables.project).toHaveLength(2);
    await booted.ws.persistence?.stop();
  });

  it('sets aside a stored workspace that cannot be opened here before it is replaced', async () => {
    const booted = await open();
    addProject(booted, 'ONE');
    await booted.ws.persistence?.stop();
    const stored = (await env.storage.open()).stored!;
    const point = await keepStoredWorkspace(env, { ...stored, pack: { id: 'elsewhere', version: 3 } });
    expect(point).toMatchObject({ reason: 'startOver', pack: { id: 'elsewhere', version: 3 }, takenBy: '' });
    expect((await env.restorePoints.load(point.id))?.tables.project).toHaveLength(1);
  });
});

describe('where the restore points are kept', () => {
  const point = (id: string, takenOn: string) => ({ id, takenOn, takenBy: 'alex', reason: 'manual' as const, pack: { id: 'generic', version: 1 }, records: 1, gestures: 0 });
  const snapshot = async () => {
    const booted = await open();
    await booted.ws.persistence?.stop();
    return (await env.storage.open()).stored!;
  };

  for (const [name, make] of [
    ['memory', () => new MemoryRestorePoints()],
    ['IndexedDB', () => new IndexedDbRestorePoints(indexedDB, `points-${tick++}`)],
    ['the browser gateway', () => localRestorePoints()],
  ] as const) {
    it(`saves, lists the most recent first, loads and removes (${name})`, async () => {
      const storage = make();
      const snap = await snapshot();
      // The gateway shares the database of the browser with the other tests: only its own points are looked at.
      if (name !== 'the browser gateway') expect(await storage.list()).toEqual([]);
      await storage.save(point(`a-${name}`, '2026-01-01T10:00:00Z'), snap);
      await storage.save(point(`b-${name}`, '2026-01-02T10:00:00Z'), { ...snap, savedOn: 'later' });
      const listed = (await storage.list()).filter((kept) => kept.id.endsWith(name));
      expect(listed.map((kept) => kept.id)).toEqual([`b-${name}`, `a-${name}`]);
      expect((await storage.load(`b-${name}`))?.savedOn).toBe('later');
      expect((await storage.load(`a-${name}`))?.tables).toEqual(snap.tables);
      await storage.remove(`a-${name}`);
      expect(await storage.load(`a-${name}`)).toBeNull();
      expect((await storage.list()).filter((kept) => kept.id.endsWith(name)).map((kept) => kept.id)).toEqual([`b-${name}`]);
      expect(await storage.load('unknown')).toBeNull();
      await storage.remove(`b-${name}`);
    });
  }

  it('hands out copies: what is read back cannot change what is kept (memory)', async () => {
    const storage = new MemoryRestorePoints();
    const snap = await snapshot();
    await storage.save(point('a', '2026-01-01T10:00:00Z'), snap);
    const read = (await storage.load('a'))!;
    read.tables = {};
    expect(Object.keys((await storage.load('a'))!.tables).length).toBeGreaterThan(0);
  });

  it('falls back to memory when the browser refuses to store', async () => {
    const refusing = { open: () => { throw Object.assign(new Error('denied'), { name: 'SecurityError' }); } } as unknown as IDBFactory;
    const storage = localRestorePoints({ factory: refusing });
    const snap = await snapshot();
    await storage.save(point('a', '2026-01-01T10:00:00Z'), snap);
    expect((await storage.list()).map((kept) => kept.id)).toEqual(['a']);
    expect((await storage.load('a'))?.pack.id).toBe('generic');
  });
});
