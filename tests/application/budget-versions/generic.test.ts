// The versions of the plan on the generic pack: the same engine as the
// baseline of the Tracker (F-PLN-18..22, F-BUD-32..37, R-PLN-34..40), with the
// names of this pack - the scenario PLAN, the categories and the tasks, its
// own table of versions. Nothing of the Tracker is read.
import { describe, expect, it } from 'vitest';
import { compareVersions, versionList } from '../../../src/application/budget-versions/compare';
import { draftState, typeDraft } from '../../../src/application/budget-versions/draft';
import { applyRevision, discardRevision, startRevision } from '../../../src/application/budget-versions/revisions';
import { versionContext } from '../../../src/application/budget-versions/context';
import { varianceContext } from '../../../src/application/variance/context';
import { hasVersions } from '../../../src/application/variance/reader';
import { varianceReport } from '../../../src/application/variance/report';
import { cellText } from '../../../src/domain/variance/report';
import type { Rec } from '../../../src/domain/model/records';
import { GENERIC_PACK } from '../../../src/packs/generic';
import { genericBudget } from '../budget/support';

async function site() {
  const g = await genericBudget();
  const made = g.ws.store.tx({ label: 'fixture' }, (w) => {
    const project = w.insert('project', { name: 'Site web', code: 'WEB' });
    const task = w.insert('workItem', { project: project.id, title: 'Étude', start: '2026-12-01', due: '2026-12-31', cost: 90000, budgetCategory: 'SERVICES' });
    return { project: project.id, task: task.id };
  });
  const plan = (): Rec[] => g.ws.store.table('budgetEntry').all().filter((rec) => rec.scenario === 'PLAN');
  const versions = (): unknown[][] => g.ws.store.table('budgetVersion').all().sort((a, b) => Number(a.version) - Number(b.version)).map((rec) => [rec.version, rec.status, rec.approvedBy ?? '']);
  return { ...g, ...made, plan, versions, history: () => g.ws.store.undoStack().length };
}

describe('the versions of the plan of the generic pack (F-PLN-18..22, F-BUD-32..37)', () => {
  it('F-PLN-18, F-BUD-32, R-PLN-37: the pack keeps versions; a first draft copies the forecast of the tasks to the cent, in one entry of the history', async () => {
    const f = await site();
    expect(versionContext(f.services)).toBeDefined();
    expect(hasVersions(varianceContext(f.services)!)).toBe(true);
    const before = f.history();
    const started = startRevision(f.services, f.project, 'forecast');
    expect(started.ok).toBe(true);
    expect(f.history()).toBe(before + 1);
    expect(f.versions()).toEqual([[1, 'DRAFT', '']]);
    expect(f.plan().map((rec) => [rec.category, rec.task, rec.month, rec.amount])).toEqual([['SERVICES', f.task, '2026-12', 90000]]);
    expect(draftState(f.services, f.project, 0)).toMatchObject({ draft: 1 });
    f.ws.store.undo();
    expect([f.versions(), f.plan()]).toEqual([[], []]);
  });

  it('F-PLN-20, F-PLN-21, F-BUD-33, F-BUD-35, R-PLN-38: the draft takes amounts, is approved by someone and comes in force; the report compares with it', async () => {
    const f = await site();
    startRevision(f.services, f.project, 'forecast');
    const typed = typeDraft(f.services, f.project, [{ dims: { category: 'SERVICES', item: f.task }, month: '2026-12', typed: { cents: 80000 }, label: 'Étude' }]);
    expect(typed.kind).not.toBe('refused');
    expect(f.plan().map((rec) => rec.amount)).toEqual([80000]);
    // R-BUD-83: a version is approved by someone.
    expect(applyRevision(f.services, f.project, { approvedBy: '' }).ok).toBe(false);
    expect(applyRevision(f.services, f.project, { approvedBy: 'Ana' }).ok).toBe(true);
    expect(f.versions()).toEqual([[1, 'CURRENT', 'Ana']]);
    // The plan in force is read-only: an amount typed without a draft is refused.
    expect(typeDraft(f.services, f.project, [{ dims: { category: 'SERVICES', item: f.task }, month: '2026-12', typed: { cents: 1 }, label: 'Étude' }]).kind).toBe('refused');
    const lines = varianceReport(f.services, f.project)!.report.sections.find((part) => part.id === 'lines')!;
    const french = { group: ' ', decimal: ',' };
    expect(lines.columns.slice(0, 2).map((column) => cellText(column, lines.rows[0]!.cells[column.id], french))).toEqual(['800,00', '900,00']);
  });

  it('F-PLN-19, F-PLN-22, F-BUD-36, F-BUD-37, R-PLN-39, R-PLN-40: a second draft is discarded with its amounts, or approved and compared with the first', async () => {
    const f = await site();
    startRevision(f.services, f.project, 'forecast');
    applyRevision(f.services, f.project, { approvedBy: 'Ana' });
    f.ws.store.tx({ label: 'fixture' }, (w) => { w.update('workItem', f.task, { cost: 120000 }); });
    expect(startRevision(f.services, f.project, 'forecast').ok).toBe(true);
    expect(f.versions()).toEqual([[1, 'CURRENT', 'Ana'], [2, 'DRAFT', '']]);
    const before = f.history();
    expect(discardRevision(f.services, f.project).ok).toBe(true);
    expect(f.history()).toBe(before + 1);
    expect([f.versions(), f.plan().map((rec) => rec.amount)]).toEqual([[[1, 'CURRENT', 'Ana']], [90000]]);
    startRevision(f.services, f.project, 'forecast');
    applyRevision(f.services, f.project, { approvedBy: 'Bo' });
    expect(f.versions()).toEqual([[1, 'SUPERSEDED', 'Ana'], [2, 'CURRENT', 'Bo']]);
    // The manager lists the newest first.
    expect(versionList(f.services, f.project).map((version) => [version.number, version.state])).toEqual([[2, 'current'], [1, 'superseded']]);
    const compared = compareVersions(f.services, f.project, { previous: 1, current: 2 });
    expect(compared.ok).toBe(true);
    if (compared.ok) expect([compared.value.previous, compared.value.current, compared.value.variance]).toEqual([1, 2, 30000]);
  });

  it('a pack that names no table of versions keeps none: its plan is typed as before', async () => {
    const { revisions: _revisions, ...planning } = GENERIC_PACK.features!.planning as Record<string, unknown>;
    const bare = await genericBudget({ ...GENERIC_PACK, features: { ...GENERIC_PACK.features, planning } });
    expect(versionContext(bare.services)).toBeUndefined();
    expect(hasVersions(varianceContext(bare.services)!)).toBe(false);
  });
});
