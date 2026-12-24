// A Tracker workspace with one project, two PN Levels and a fixed clock, for the tests of the work rules.
import { contextOf, type WorkServices } from '../../../src/application/work/context';
import type { Workspace } from '../../../src/application/workspace/open';
import type { Rec } from '../../../src/domain/model/records';
import type { WorkContext } from '../../../src/domain/work/model';
import { GENERIC_PACK } from '../../../src/packs/generic';
import { trackerPack } from '../../../src/packs/tracker';
import { MemoryAdapter } from '../../../src/infrastructure/storage/adapters';
import { openWorkspace } from '../../support/workspace';

export interface TrackerFixture {
  ws: Workspace;
  services: WorkServices;
  ctx(): WorkContext;
  project: Rec;
  x1: Rec;
  x2: Rec;
  /** Types of the catalogue by level, in display order. */
  projectTypes: Rec[];
  partTypes: Rec[];
  setToday(date: string): void;
  activity(values: Record<string, unknown>): Rec;
  get(entity: string, id: string): Rec;
}

export async function trackerFixture(): Promise<TrackerFixture> {
  let now = '2027-01-15T10:00:00.000Z';
  const ws = await openWorkspace({ pack: trackerPack, adapter: new MemoryAdapter(), persist: false, clock: () => now, user: () => 'Ana' });
  const { store } = ws;
  const made = store.tx({ label: 'fixture' }, (w) => {
    const project = w.insert('project', { number: 'P-100', name: 'Alpha' });
    const partA = w.insert('part', { number: '0332417130', description: 'Bracket' });
    const partB = w.insert('part', { number: '0332417131', description: 'Housing' });
    const x1 = w.insert('transition', { project: project.id, part: partA.id });
    const x2 = w.insert('transition', { project: project.id, part: partB.id });
    return { project: project.id, x1: x1.id, x2: x2.id };
  });
  const services: WorkServices = ws;
  const types = store.table('activityType').all().sort((a, b) => Number(a.sortOrder) - Number(b.sortOrder));
  return {
    ws, services,
    ctx: () => contextOf(services)!,
    project: store.table('project').get(made.project)!,
    x1: store.table('transition').get(made.x1)!,
    x2: store.table('transition').get(made.x2)!,
    projectTypes: types.filter((type) => type.level === 'PROJECT'),
    partTypes: types.filter((type) => type.level !== 'PROJECT'),
    setToday: (date) => { now = `${date}T10:00:00.000Z`; },
    activity: (values) => {
      const id = store.tx({ label: 'New Activity' }, (w) => w.insert('activity', { project: made.project, ...values }).id);
      return store.table('activity').get(id)!;
    },
    get: (entity, id) => store.table(entity).get(id)!,
  };
}

export async function genericFixture(): Promise<{ ws: Workspace; services: WorkServices; ctx(): WorkContext; project: Rec }> {
  const ws = await openWorkspace({ pack: GENERIC_PACK, adapter: new MemoryAdapter(), persist: false, clock: () => '2027-01-15T10:00:00.000Z', user: () => 'Ana' });
  const id = ws.store.tx({ label: 'fixture' }, (w) => w.insert('project', { code: 'CH1', name: 'Chantier' }).id);
  return { ws, services: ws, ctx: () => contextOf(ws)!, project: ws.store.table('project').get(id)! };
}
