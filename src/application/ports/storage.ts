// The storage ports (architecture § 1, § 6): all persistence goes through
// them. One adapter holds one workspace; the gateway says where the workspace
// of this device is kept; the codec turns a snapshot into the text of a file.
import type { ChangeSet, Result, Snapshot } from '../../domain/model/records';

export interface StorageAdapter {
  load(): Promise<Snapshot | null>;
  save(snapshot: Snapshot, changes: ChangeSet): Promise<void>;
  /** Forgets the stored workspace: the next `load` finds nothing. */
  clear(): Promise<void>;
}

/** Where the workspace is kept on this device. */
export interface WorkspaceStorage {
  adapter: StorageAdapter;
  /** False when the device offers no lasting storage: the work lives in memory only. */
  durable: boolean;
}

export interface StorageGateway {
  /**
   * Opens the storage of this device and reads what it holds: the snapshot
   * names the pack the workspace was made with, null when nothing is stored yet.
   */
  open(): Promise<{ storage: WorkspaceStorage; stored: Snapshot | null }>;
}

/**
 * Why a restore point was taken: before a file replaced the workspace, before another one was started, on demand;
 * before the data was reset (F-APP-20), before the workspace was converted to a newer schema (R-GAP-02), or as the
 * automatic backup of the day (rotated: the setting says how many are kept).
 */
export type RestoreReason = 'import' | 'startOver' | 'restore' | 'manual' | 'reset' | 'migration' | 'backup';

/** A whole workspace kept aside so that replacing or leaving it can be undone (architecture § 8 bis A). */
export interface RestorePoint {
  id: string;
  takenOn: string;
  takenBy: string;
  reason: RestoreReason;
  pack: { id: string; version: number };
  /** How much the point holds: living and deleted records, gestures of its history. */
  records: number;
  gestures: number;
}

/** Where the restore points of this device are kept, beside the workspace. */
export interface RestorePointStorage {
  /** The points kept, the most recent first. */
  list(): Promise<RestorePoint[]>;
  save(point: RestorePoint, snapshot: Snapshot): Promise<void>;
  /** The workspace the point holds, null when the point is gone. */
  load(id: string): Promise<Snapshot | null>;
  remove(id: string): Promise<void>;
}

/** The text of a workspace file, written and read back. */
export interface SnapshotCodec {
  serialize(snapshot: Snapshot): string;
  /** A text that is not a workspace is refused, never half read. */
  parse(text: string): Result<Snapshot>;
}
