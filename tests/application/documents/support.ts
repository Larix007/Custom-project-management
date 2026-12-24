// A Tracker workspace with a project, two PN Levels, suppliers, and the library of the files in memory.
import { libraryOf, type Library } from '../../../src/application/documents/library';
import type { Workspace } from '../../../src/application/workspace/open';
import type { Rec } from '../../../src/domain/model/records';
import { MemoryAdapter } from '../../../src/infrastructure/storage/adapters';
import { trackerPack } from '../../../src/packs/tracker';
import { testDocuments, type TestDocuments } from '../../support/documents';
import { openWorkspace } from '../../support/workspace';

export interface DocFixture {
  ws: Workspace;
  gateway: TestDocuments;
  library: Library;
  project: string;
  x1: string;
  x2: string;
  s1: string;
  s2: string;
  setNow(stamp: string): void;
  get(entity: string, id: string): Rec;
  insert(entity: string, values: Record<string, unknown>): Rec;
  /** The message of a refused write, "" when it went through. */
  refusal(run: () => unknown): string;
}

export const pdf = (name: string, text = 'content'): { name: string; type: string; bytes: Uint8Array } =>
  ({ name, type: 'application/pdf', bytes: new TextEncoder().encode(text) });

export async function docFixture(now = '2026-11-07T10:00:00.000Z'): Promise<DocFixture> {
  let clock = now;
  const ws = await openWorkspace({ pack: trackerPack, adapter: new MemoryAdapter(), persist: false, clock: () => clock, user: () => 'Ana' });
  const { store } = ws;
  const made = store.tx({ label: 'fixture' }, (w) => {
    const project = w.insert('project', { number: 'P100', name: 'Alpha' });
    const partA = w.insert('part', { number: '0332417130', description: 'Bracket' });
    const partB = w.insert('part', { number: '0332417131', description: 'Housing' });
    const x1 = w.insert('transition', { project: project.id, part: partA.id });
    const x2 = w.insert('transition', { project: project.id, part: partB.id });
    const s1 = w.insert('supplier', { number: 'S1', name: 'Acme' });
    const s2 = w.insert('supplier', { number: 'S2', name: 'Bolt', status: 'Inactive' });
    return { project: project.id, x1: x1.id, x2: x2.id, s1: s1.id, s2: s2.id };
  });
  const gateway = testDocuments();
  return {
    ws, gateway, library: libraryOf(gateway.files), ...made,
    setNow: (stamp) => { clock = stamp; },
    get: (entity, id) => store.table(entity).get(id)!,
    insert: (entity, values) => {
      const id = store.tx({ label: `New ${entity}` }, (w) => w.insert(entity, values).id);
      return store.table(entity).get(id)!;
    },
    refusal: (run) => {
      const done = store.tryTx({ label: 'try' }, () => { run(); });
      return done.ok ? '' : done.refusal.message;
    },
  };
}
