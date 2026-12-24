// The restore points of the workspace (architecture § 8 bis A): importing a
// file over the workspace and starting another one replace everything, which
// no undo of a gesture can bring back. A whole copy of the workspace, its
// history included, is therefore set aside first, and can be restored from
// the "Points de restauration" list - a restoration that can itself be undone.
import { DEFAULT_RESTORE_POINTS, HISTORY_SETTINGS } from '../../domain/model/kernel';
import { ok, refused, type Result, type Snapshot } from '../../domain/model/records';
import type { Environment } from '../ports/environment';
import type { RestorePoint, RestoreReason, WorkspaceStorage } from '../ports/storage';
import type { Workspace } from './open';
import { forgetWorkspace, replaceWorkspace, writeSnapshot, type Booted } from './session';
import { buildSnapshot } from './snapshot';

type PointEnv = Pick<Environment, 'restorePoints' | 'newId' | 'clock'>;

function describe(id: string, snapshot: Snapshot, takenBy: string, reason: RestoreReason): RestorePoint {
  return {
    id, takenOn: snapshot.savedOn, takenBy, reason, pack: { ...snapshot.pack },
    records: Object.values(snapshot.tables).reduce((sum, rows) => sum + rows.length, 0),
    gestures: (snapshot.history?.undo.length ?? 0) + (snapshot.history?.redo.length ?? 0),
  };
}

/** The day (yyyy-mm-dd) of an instant. */
const dayOf = (instant: string): string => instant.slice(0, 10);

/**
 * The automatic backups to remove once a new one is taken: those beyond the
 * number kept, the most recent ones staying. Points taken for another reason
 * are never rotated here (they follow the setting of the restore points).
 */
export function backupsToRemove(points: readonly RestorePoint[], keep: number): string[] {
  const backups = points.filter((point) => point.reason === 'backup').sort((a, b) => (a.takenOn < b.takenOn ? 1 : a.takenOn > b.takenOn ? -1 : 0));
  return backups.slice(Math.max(0, Math.floor(keep))).map((point) => point.id);
}

/** Whether the automatic backup of the day is still to take: none kept (`keep` 0) or one already taken today means no. */
export function backupDue(points: readonly RestorePoint[], today: string, keep: number): boolean {
  if (Math.floor(keep) < 1) return false;
  return !points.some((point) => point.reason === 'backup' && dayOf(point.takenOn) === dayOf(today));
}

/**
 * The automatic backup (autosave keeps the workspace current, the backup keeps
 * yesterday's): one restore point a day, taken at the first opening of the day,
 * the oldest going beyond `keep`. Resolves with the point taken, null when none
 * was due. `force` takes one now whatever the day.
 */
export async function takeDailyBackup(env: PointEnv, ws: Workspace, keep: number, force = false): Promise<RestorePoint | null> {
  const points = await env.restorePoints.list();
  if (!force && !backupDue(points, env.clock(), keep)) return null;
  await ws.persistence?.flush();
  const snapshot = buildSnapshot(ws.store, env.clock);
  const point = describe(env.newId(), snapshot, ws.user(), 'backup');
  await env.restorePoints.save(point, snapshot);
  for (const id of backupsToRemove(await env.restorePoints.list(), Math.max(1, keep))) await env.restorePoints.remove(id);
  return point;
}

/** Sets aside the workspace as it is stored, before it is converted to a newer schema (R-GAP-02): the copy "as it was before the update". */
export function keepBeforeUpgrade(env: PointEnv, stored: Snapshot): Promise<RestorePoint> {
  return setAside(env, { ...stored, savedOn: env.clock() }, '', 'migration', DEFAULT_RESTORE_POINTS + 1);
}

/** The points kept on this device, the most recent first. */
export function listRestorePoints(env: Pick<Environment, 'restorePoints'>): Promise<RestorePoint[]> {
  return env.restorePoints.list();
}

/**
 * Sets the workspace aside as it is now; the oldest points beyond the number
 * kept (setting `history.restorePoints`) are removed.
 */
export async function takeRestorePoint(env: PointEnv, ws: Workspace, reason: RestoreReason): Promise<RestorePoint> {
  await ws.persistence?.flush();
  const kept = ws.settings.getNumber(HISTORY_SETTINGS.restorePoints, DEFAULT_RESTORE_POINTS);
  return setAside(env, buildSnapshot(ws.store, env.clock), ws.user(), reason, kept);
}

/**
 * Sets aside a workspace read from the storage that cannot be opened here (its
 * pack is not delivered) before another one takes its place.
 */
export function keepStoredWorkspace(env: PointEnv, stored: Snapshot): Promise<RestorePoint> {
  return setAside(env, { ...stored, savedOn: env.clock() }, '', 'startOver', DEFAULT_RESTORE_POINTS);
}

async function setAside(env: PointEnv, snapshot: Snapshot, takenBy: string, reason: RestoreReason, kept: number): Promise<RestorePoint> {
  const point = describe(env.newId(), snapshot, takenBy, reason);
  await env.restorePoints.save(point, snapshot);
  const all = await env.restorePoints.list();
  for (const old of all.slice(Math.max(1, Math.floor(kept)))) await env.restorePoints.remove(old.id);
  return point;
}

/** Replaces the workspace by an imported one, the one replaced being set aside first. The caller reopens. */
export async function importOverWorkspace(env: PointEnv, booted: Booted, snapshot: Snapshot): Promise<RestorePoint> {
  const point = await takeRestorePoint(env, booted.ws, 'import');
  await replaceWorkspace(booted, snapshot);
  return point;
}

/** Leaves the workspace for another one, the one left being set aside first. */
export async function leaveWorkspace(env: PointEnv, booted: Booted): Promise<{ storage: WorkspaceStorage; point: RestorePoint }> {
  const point = await takeRestorePoint(env, booted.ws, 'startOver');
  return { storage: await forgetWorkspace(booted), point };
}

/**
 * Puts the workspace of a restore point back into the storage. The workspace
 * running now, if any, is set aside first: restoring can be undone too. The
 * caller reopens with the pack the snapshot names.
 */
export async function restoreWorkspace(
  env: PointEnv, storage: WorkspaceStorage, pointId: string, current?: Booted | null,
): Promise<Result<Snapshot>> {
  const snapshot = await env.restorePoints.load(pointId);
  if (!snapshot) return refused({ code: 'RESTORE_POINT_GONE', message: 'This restore point no longer exists.' });
  if (current) {
    await takeRestorePoint(env, current.ws, 'restore');
    await current.ws.persistence?.stop();
  }
  await writeSnapshot(storage, snapshot);
  return ok(snapshot);
}

/**
 * Erases a restore point for good. The one gesture of the history feature
 * that cannot be undone: it destroys a resource kept outside the workspace,
 * and its command says so before it runs.
 */
export function removeRestorePoint(env: Pick<Environment, 'restorePoints'>, pointId: string): Promise<void> {
  return env.restorePoints.remove(pointId);
}
