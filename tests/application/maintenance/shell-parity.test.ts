// Parity of the shell with the Tracker (inventory 10), on the real packs: a
// new workspace, the single writer and the read-only mode, the guards of the
// commands that repair or erase.
import { describe, expect, it } from 'vitest';
import { createCommandRegistry, type Ctx } from '../../../src/application/commands';
import { createI18n } from '../../../src/application/i18n/i18n';
import { rebuildWorkspace } from '../../../src/application/maintenance/rebuild';
import { previewReset, resetWorkspace } from '../../../src/application/maintenance/reset';
import { checkWorkspace, pendingUpdates } from '../../../src/application/maintenance/verify';
import type { Services } from '../../../src/application/ports/services';
import { claimWriting, otherWriterReason, storedSchemas, type Say } from '../../../src/application/workspace/upgrade';
import type { ResetOptions } from '../../../src/domain/maintenance/reset';
import { ENGINE_SCHEMA } from '../../../src/domain/workspace/format';
import { GENERIC_PACK } from '../../../src/packs/generic';
import { trackerPack } from '../../../src/packs/tracker';
import { seeds } from '../../../src/packs/tracker/seeds';
import { undoDepth, workspaceOf } from './support';

const trackerReset = (trackerPack.features.shell as { reset: ResetOptions }).reset;
const sayOf = (labels: Record<string, string>): Say => {
  const i18n = createI18n({ locale: 'en', labels: () => labels });
  return (key, fallback, params) => (i18n.has(key) ? i18n.t(key, params) : fallback);
};
const ENGINE_REASON = 'this workspace is open in another window';

describe('a new workspace (Set_Workbook.NewDataWorkbook)', () => {
  it('F-APP-03 F-APP-22 it holds every table of the pack, its markers and the delivered catalogue; made from nothing, it has received every delivered update', async () => {
    const ws = await workspaceOf(trackerPack);
    for (const def of ws.store.schema()) expect(ws.store.table(def.key).all({ includeDeleted: true }), def.key).toBeInstanceOf(Array);
    // tb_meta: schema_version, min_addin_schema, created_on, created_by.
    expect(storedSchemas(ws.store)).toEqual({ storedSchema: ENGINE_SCHEMA, minEngine: 1 });
    // The delivered catalogue is there, the work tables are empty.
    for (const [entity, rows] of Object.entries(seeds)) expect(ws.store.table(entity).count(), entity).toBe(rows.length);
    expect(ws.store.table('activityType').count()).toBe(76);
    expect(ws.store.table('stage').count()).toBe(5);
    for (const entity of ['project', 'part', 'supplier', 'transition', 'activity', 'task', 'budgetEntry']) expect(ws.store.table(entity).count(), entity).toBe(0);
    // A workspace just made verifies clean and has received every delivered update.
    expect(checkWorkspace(ws, { engineSchema: ENGINE_SCHEMA }).result.problems).toEqual([]);
    expect(pendingUpdates(ws)).toBe(0);
    expect(ws.updates.warnings).toEqual([]);
  });
});

describe('one writer at a time (Dat_Store.RefusalOf, ClaimWriter)', () => {
  it('R-APP-07 the first window writes; another one is refused; a host that cannot tell lets the page write', async () => {
    let held = false;
    const first = { claimWriter: async () => (held ? false : (held = true)) };
    expect(await claimWriting(first)).toBe(true);
    // A second window asks the same lock: refused.
    expect(await claimWriting({ claimWriter: async () => false })).toBe(false);
    // No host, no lock in this browser, a lock that fails: never a reason to lock the user out.
    expect(await claimWriting(undefined)).toBe(true);
    expect(await claimWriting({})).toBe(true);
    expect(await claimWriting({ claimWriter: async () => { throw new Error('locks are broken'); } })).toBe(true);
  });

  it('R-APP-07 a page reloaded asks again while the page it replaces lets go: granted at the third answer, after two waits', async () => {
    const answers = [false, false, true];
    let waits = 0;
    expect(await claimWriting({ claimWriter: async () => answers.shift() ?? true }, 4, async () => { waits += 1; })).toBe(true);
    expect(waits).toBe(2);
    // Still held after every attempt: this page reads.
    waits = 0;
    expect(await claimWriting({ claimWriter: async () => false }, 3, async () => { waits += 1; })).toBe(false);
    expect(waits).toBe(2);
  });

  it('R-APP-08 the reason is said in the words of the Tracker, in those of the engine for another pack', () => {
    expect(otherWriterReason(sayOf(trackerPack.labels), ENGINE_REASON)).toBe(
      'This tracker is open read-only (locked by someone else, opened as read-only, or a version from the history): your changes cannot be saved.\n\n'
      + 'To work in it, close it without saving and open it again when it is free.',
    );
    expect(otherWriterReason(sayOf(GENERIC_PACK.labels), ENGINE_REASON)).toBe(ENGINE_REASON);
  });

  it('F-APP-02 read-only: everything stays readable, every command that writes is refused with the reason, nothing is written', async () => {
    const ws = await workspaceOf(trackerPack);
    ws.store.tx({ label: 'fixture' }, (w) => void w.insert('project', { number: 'P1', name: 'Alpha' }));
    const reason = otherWriterReason(sayOf(trackerPack.labels), ENGINE_REASON);
    ws.store.setReadOnly(reason);
    const registry = createCommandRegistry();
    let ran = 0;
    registry.registerAll([
      { id: 'thing.write', label: 'Write', writes: true, run: () => void (ran += 1) },
      { id: 'thing.read', label: 'Read', writes: false, run: () => void (ran += 10) },
    ]);
    const ctx: Ctx = { services: { store: ws.store } as unknown as Services };
    expect(registry.state('thing.write', ctx)).toEqual({ enabled: false, reason: `Read-only: ${reason}` });
    expect(registry.state('thing.read', ctx)).toEqual({ enabled: true });
    await registry.run('thing.write', ctx);
    await registry.run('thing.read', ctx);
    expect(ran).toBe(10);
    // The views read on; a write is refused by the store itself, whatever asks.
    expect(ws.store.table('project').count()).toBe(1);
    const depth = undoDepth(ws);
    const refused = ws.store.tryTx({ label: 'x' }, (w) => void w.insert('project', { number: 'P2', name: 'Beta' }));
    expect(refused.ok).toBe(false);
    expect([ws.store.table('project').count(), undoDepth(ws)]).toEqual([1, depth]);
    // Verify checks without upgrading, Rebuild and Reset are refused (R-APP-43, R-APP-41, R-APP-48).
    expect(checkWorkspace(ws, { engineSchema: ENGINE_SCHEMA }).result.problems).toEqual([]);
    expect(rebuildWorkspace({ services: ws, gesture: { label: 'Rebuild' } }).changed).toBe(false);
  });
});

describe('guards of the commands that repair or erase', () => {
  it('R-APP-41 Rebuild is refused on a read-only workspace: one line says so, nothing is written', async () => {
    const ws = await workspaceOf(GENERIC_PACK);
    ws.store.setReadOnly('held elsewhere');
    const depth = undoDepth(ws);
    const report = rebuildWorkspace({ services: ws, gesture: { label: 'Rebuild' } });
    expect(report.changed).toBe(false);
    expect(report.lines).toHaveLength(1);
    expect(undoDepth(ws)).toBe(depth);
  });

  it('R-APP-48 Reset is refused on a read-only workspace: nothing was changed', async () => {
    const ws = await workspaceOf(trackerPack);
    ws.store.tx({ label: 'fixture' }, (w) => void w.insert('project', { number: 'P1', name: 'Alpha' }));
    ws.store.setReadOnly('held elsewhere');
    const done = resetWorkspace({ services: ws, restore: false, options: trackerReset, gesture: { label: 'Reset Workbook Data' } });
    expect(done.ok).toBe(false);
    expect(ws.store.table('project').count()).toBe(1);
  });

  it('R-APP-49 every question is asked before anything is touched: the plan says what is erased, restored and forgotten, and reading it changes nothing', async () => {
    const ws = await workspaceOf(trackerPack);
    ws.store.tx({ label: 'fixture' }, (w) => void w.insert('project', { number: 'P1', name: 'Alpha' }));
    const depth = undoDepth(ws);
    const keep = previewReset({ services: ws, restore: false, options: trackerReset });
    const restore = previewReset({ services: ws, restore: true, options: trackerReset });
    // The warning names the work tables; the question "keep or restore" only changes the reference lists.
    expect(keep.emptied).toEqual(restore.emptied);
    expect(keep.emptied).toContain('project');
    expect(keep.restored).toEqual([]);
    expect(restore.restored).toEqual(expect.arrayContaining(['stage', 'activityType', 'role']));
    expect([ws.store.table('project').count(), undoDepth(ws)]).toEqual([1, depth]);
  });
});
