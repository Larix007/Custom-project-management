// A workspace of each pack for the tests of the maintenance.
import type { Workspace } from '../../../src/application/workspace/open';
import type { ConfigPack } from '../../../src/domain/model/pack';
import { MemoryAdapter } from '../../../src/infrastructure/storage/adapters';
import { openWorkspace } from '../../support/workspace';

export const TODAY = '2026-03-02';

export async function workspaceOf(pack: ConfigPack): Promise<Workspace> {
  return openWorkspace({ pack, adapter: new MemoryAdapter(), persist: false, clock: () => `${TODAY}T10:00:00.000Z`, user: () => 'Ana' });
}

export const undoDepth = (ws: Workspace): number => ws.store.undoStack().length;
