// Everything the application needs from the outside, assembled once by the
// composition root (src/main.tsx) and handed to the use cases: no use case
// and no screen builds an adapter itself (architecture § 8 bis C).
import type { FileGateway } from './files';
import type { RestorePointStorage, SnapshotCodec, StorageGateway } from './storage';
import type { StoreFactory } from './store';
import type { Clock, DeviceMemory, IdGenerator } from './system';
import type { SheetWriter } from './tables';

export interface Environment {
  clock: Clock;
  newId: IdGenerator;
  createStore: StoreFactory;
  storage: StorageGateway;
  /** The restore points of this device: what a replaced or left workspace comes back from. */
  restorePoints: RestorePointStorage;
  snapshots: SnapshotCodec;
  files: FileGateway;
  /** Writes what a grid or a report displays as a workbook. */
  sheets: SheetWriter;
  memory: DeviceMemory;
}
