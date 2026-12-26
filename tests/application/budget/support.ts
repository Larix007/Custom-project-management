// A Tracker workspace with one project, two PN Levels, activities and a fixed clock, for the tests of the budget.
import { budgetContext, type BudgetContext, type BudgetServices } from '../../../src/application/budget/context';
import type { EntryStep } from '../../../src/application/budget/entries';
import type { Workspace } from '../../../src/application/workspace/open';
import type { Rec } from '../../../src/domain/model/records';
import type { MonthKey } from '../../../src/domain/util/dates';
import { GENERIC_PACK } from '../../../src/packs/generic';
import { trackerPack } from '../../../src/packs/tracker';
import { MemoryAdapter } from '../../../src/infrastructure/storage/adapters';
import { openWorkspace } from '../../support/workspace';

export interface BudgetFixture {
  ws: Workspace;
  services: BudgetServices;
  ctx(): BudgetContext;
  project: Rec;
  x1: Rec;
  x2: Rec;
  partTypes: Rec[];
  setToday(date: string): void;
  activity(values: Record<string, unknown>): Rec;
  get(entity: string, id: string): Rec;
  /** A step of the ACTUAL on a line of the fixture. */
  step(month: MonthKey, amount: unknown, dims?: Record<string, string>, more?: Partial<EntryStep>): EntryStep;
  entries(): Rec[];
}

export const M = (y: number, m: number): MonthKey => `${y}-${String(m).padStart(2, '0')}` as MonthKey;

export async function budgetFixture(today = '2026-12-10'): Promise<BudgetFixture> {
  let now = `${today}T10:00:00.000Z`;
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
  const types = store.table('activityType').all().sort((a, b) => Number(a.sortOrder) - Number(b.sortOrder));
  return {
    ws, services: ws,
    ctx: () => budgetContext(ws)!,
    project: store.table('project').get(made.project)!,
    x1: store.table('transition').get(made.x1)!,
    x2: store.table('transition').get(made.x2)!,
    partTypes: types.filter((type) => type.level !== 'PROJECT'),
    setToday: (date) => { now = `${date}T10:00:00.000Z`; },
    activity: (values) => {
      const id = store.tx({ label: 'New Activity' }, (w) => w.insert('activity', { project: made.project, ...values }).id);
      return store.table('activity').get(id)!;
    },
    get: (entity, id) => store.table(entity).get(id)!,
    step: (month, amount, dims = { type: 'MANAGED', category: 'TOOLING' }, more = {}) => ({ project: made.project, scenario: 'ACTUAL', dims, month, amount, ...more }),
    entries: () => store.table('budgetEntry').all(),
  };
}

export async function genericBudget(pack: typeof GENERIC_PACK = GENERIC_PACK, now = '2026-12-10T10:00:00.000Z'): Promise<{ ws: Workspace; services: BudgetServices; ctx(): BudgetContext | undefined }> {
  const ws = await openWorkspace({ pack, adapter: new MemoryAdapter(), persist: false, clock: () => now, user: () => 'Ana' });
  return { ws, services: ws, ctx: () => budgetContext(ws) };
}
