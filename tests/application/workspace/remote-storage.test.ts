// The server-porting recipe (docs/architecture.md § 5.2 and § 10.4, docs/etendre.md § 7), written against the
// real port: a gateway whose adapter talks to a "server" that answers late and sometimes refuses. If the port
// changes, this file stops compiling and the two documents are to correct with it.
import { describe, expect, it } from 'vitest';
import type { ChangeSet, Snapshot } from '../../../src/domain/model/records';
import type { StorageAdapter, StorageGateway } from '../../../src/application/ports/storage';
import { bootWorkspace } from '../../../src/application/workspace/session';
import { createRecord } from '../../../src/application/records/actions';
import { GENERIC_PACK } from '../../../src/packs/generic';
import { testEnvironment } from '../../support/workspace';

const DOCS = import.meta.glob('../../../docs/{architecture,etendre}.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

/** What etendre.md § 7 tells to write: three requests and a gateway. */
function remoteWorkspaceStorage(server: { held: Snapshot | null; down: boolean; lots: ChangeSet[] }): StorageGateway {
  const answer = async <T>(value: () => T): Promise<T> => {
    await new Promise((resolve) => setTimeout(resolve, 1));
    if (server.down) throw new Error('remote: the server does not answer (503)');
    return value();
  };
  const adapter: StorageAdapter = {
    load: () => answer(() => (server.held ? structuredClone(server.held) : null)),
    save: (snapshot, changes) => answer(() => { server.held = structuredClone(snapshot); server.lots.push(changes); }),
    clear: () => answer(() => { server.held = null; }),
  };
  return { open: async () => ({ storage: { adapter, durable: true }, stored: await adapter.load() }) };
}

describe('a storage that is a server (architecture § 10.4)', () => {
  it('the documented shape of StorageGateway.open() is the one of the port', () => {
    expect(Object.keys(DOCS)).toHaveLength(2);
    for (const [file, text] of Object.entries(DOCS)) {
      expect(text, file).not.toMatch(/open\(\)[^\n{]{0,30}\{ adapter/);
      expect(text, file).toMatch(/storage: (WorkspaceStorage|\{ adapter, durable \})[;,] stored/);
    }
  });

  it('a workspace runs on it; a refused save is kept, said with its reason, and passes with the next gestures once the server is back', async () => {
    const server = { held: null as Snapshot | null, down: false, lots: [] as ChangeSet[] };
    const env = testEnvironment({ storage: remoteWorkspaceStorage(server) });
    const states: [string, string][] = [];
    const first = await env.storage.open();
    expect(first.stored).toBeNull();
    const booted = await bootWorkspace(env, { pack: GENERIC_PACK, storage: first.storage, onSaveState: (state, error) => states.push([state, error instanceof Error ? error.message : '']) });
    const { ws } = booted;
    await ws.persistence!.flush();
    const project = createRecord(ws.store, 'project', { name: 'Remote', code: 'R-1' });
    expect(project.ok).toBe(true);
    server.down = true;
    await ws.persistence!.flush();
    expect(ws.persistence!.state()).toBe('error');
    expect(states.at(-1)).toEqual(['error', 'remote: the server does not answer (503)']);
    expect((server.held?.tables.project ?? []).length).toBe(0);
    // Another gesture while the server is away, then the server comes back: one save carries both.
    expect(createRecord(ws.store, 'project', { name: 'Second', code: 'R-2' }).ok).toBe(true);
    server.down = false;
    await ws.persistence!.flush();
    expect(ws.persistence!.state()).toBe('saved');
    expect(server.held!.tables.project!.map((rec) => rec.code).sort()).toEqual(['R-1', 'R-2']);
    await ws.persistence!.stop();
    // The next opening reads what the server holds.
    const again = await env.storage.open();
    expect(again.stored?.pack.id).toBe(GENERIC_PACK.id);
  });
});
