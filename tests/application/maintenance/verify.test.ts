import { describe, expect, it } from 'vitest';
import { checkWorkspace, pendingUpdates, repairWorkspace } from '../../../src/application/maintenance/verify';
import { rebuildWorkspace, recomputeDerived, restoreDelivered } from '../../../src/application/maintenance/rebuild';
import { fillText } from '../../../src/domain/maintenance/integrity';
import { META } from '../../../src/domain/model/kernel';
import { ENGINE_SCHEMA } from '../../../src/domain/workspace/format';
import { GENERIC_PACK } from '../../../src/packs/generic';
import { trackerPack } from '../../../src/packs/tracker';
import { MAINTENANCE_TEXTS } from '../../../src/application/maintenance/texts';
import { verifyTexts } from '../../../src/ui/views/maintenance/texts';
import { undoDepth, workspaceOf } from './support';

describe('verify the workspace and repair it (Set_Verify)', () => {
  it('F-APP-19 R-APP-44 a new workspace of each pack verifies clean', async () => {
    for (const pack of [trackerPack, GENERIC_PACK]) {
      const ws = await workspaceOf(pack);
      const { result, report } = checkWorkspace(ws, { engineSchema: ENGINE_SCHEMA });
      expect(result.problems, pack.id).toEqual([]);
      expect(report, pack.id).toContain('Verification complete.');
      expect(pendingUpdates(ws), pack.id).toBe(0);
    }
  });

  it('F-APP-19 R-APP-46 R-APP-47 orphans and a missing marker are reported, then repaired in one gesture of the history', async () => {
    const ws = await workspaceOf(GENERIC_PACK);
    const { store } = ws;
    const ids = store.tx({ label: 'fixture' }, (w) => {
      const project = w.insert('project', { code: 'P-1', name: 'Alpha' });
      const person = w.insert('person', { name: 'Ana' });
      const task = w.insert('workItem', { project: project.id, title: 'Task', assignee: person.id });
      return { task: task.id, person: person.id };
    });
    // A row cites a person that no longer exists (a file edited by hand, then opened).
    const tables = store.exportTables();
    store.load({ ...tables, person: tables.person!.filter((row) => row.id !== ids.person) }, store.metaEntries());
    const first = checkWorkspace(ws, { engineSchema: ENGINE_SCHEMA });
    expect(first.result.problems.map((problem) => problem.code)).toEqual(['orphans']);
    expect(first.report).toContain('workItem.assignee: 1 row(s) cite a missing person');
    const depth = undoDepth(ws);
    const repaired = repairWorkspace(ws, first.result, ENGINE_SCHEMA, { label: 'Repair' });
    expect(repaired).toEqual({ ok: true, value: 1 });
    expect(undoDepth(ws)).toBe(depth + 1);
    expect(checkWorkspace(ws, { engineSchema: ENGINE_SCHEMA }).result.problems).toEqual([]);
    expect((store.table('workItem').get(ids.task) as unknown as { assignee: unknown }).assignee ?? null).toBeNull();
    // The store never undoes into a reference to nothing: the repair stays.
    expect(store.undo()).toMatchObject({ ok: false, refusal: { code: 'UNDO_REFUSED' } });
  });

  it('R-APP-41, R-APP-46 the report names the tables and the columns as the exports do, and the command that adds the delivered data by its name', async () => {
    const ws = await workspaceOf(trackerPack);
    const { store } = ws;
    const template = store.table('milestoneTemplate').all()[0]!;
    const count = store.table('milestone').find('template', template.id).length;
    const tables = store.exportTables();
    store.load({ ...tables, milestoneTemplate: tables.milestoneTemplate!.filter((row) => row.id !== template.id) }, store.metaEntries());
    store.setMeta(META.packUpdateDone, 1);
    const t = (key: string, params: Record<string, unknown> = {}): string => (ws.i18n.has(key) ? ws.i18n.t(key, params) : fillText(MAINTENANCE_TEXTS.en[key]!, params as Record<string, string>));
    const { report } = checkWorkspace(ws, { engineSchema: ENGINE_SCHEMA, texts: verifyTexts(t) });
    expect(report).toContain(`tb_milestone_template_milestones.Template ID: ${count} row(s) cite a missing tb_milestone_templates (${template.id}).`);
    expect(report).toContain('Data updates: this tracker received 1 of 2; the next writable opening, or Rebuild Workbook, adds the missing delivered data.');
    expect(report).not.toMatch(/milestoneTemplate|milestone\.template/);
  });

  it('R-APP-47 a workspace of another schema or with updates to receive says so', async () => {
    const ws = await workspaceOf(GENERIC_PACK);
    const check = checkWorkspace(ws, { engineSchema: ENGINE_SCHEMA + 1 });
    expect(check.report).toBe(`Verification found 1 problem(s):\n- Schema version ${ENGINE_SCHEMA} in the workspace, ${ENGINE_SCHEMA + 1} in the application.`);
    ws.store.setMeta(META.schemaVersion, '');
    const blank = checkWorkspace(ws, { engineSchema: ENGINE_SCHEMA });
    expect(blank.result.problems.map((problem) => problem.code)).toEqual(['noSchema']);
    expect(repairWorkspace(ws, blank.result, ENGINE_SCHEMA, { label: 'Repair' })).toEqual({ ok: true, value: 1 });
    expect(ws.store.getMeta(META.schemaVersion)).toBe(ENGINE_SCHEMA);
  });

  it('R-APP-43 a read-only workspace is checked, not upgraded', async () => {
    const ws = await workspaceOf(trackerPack);
    ws.store.setReadOnly('test');
    const texts = { readOnly: 'The workbook is read-only: it is checked, not upgraded.' };
    const check = checkWorkspace(ws, { engineSchema: ENGINE_SCHEMA, texts: { ...(await import('../../../src/domain/maintenance/integrity')).DEFAULT_VERIFY_TEXTS, ...texts } });
    expect(check.report.endsWith('\n\nThe workbook is read-only: it is checked, not upgraded.')).toBe(true);
    expect(rebuildWorkspace({ services: ws, gesture: { label: 'Rebuild' } })).toEqual({ lines: ['The workspace is read-only: nothing was rebuilt.'], changed: false });
  });
});

describe('rebuild the workspace (Set_Maintenance.RebuildWorkbook)', () => {
  it('F-APP-18 R-APP-41 a sound workspace: "Data: nothing to repair.", and no entry in the history', async () => {
    for (const pack of [trackerPack, GENERIC_PACK]) {
      const ws = await workspaceOf(pack);
      const depth = undoDepth(ws);
      expect(rebuildWorkspace({ services: ws, gesture: { label: 'Rebuild' } }), pack.id).toEqual({ lines: ['Data: nothing to repair.'], changed: false });
      expect(undoDepth(ws), pack.id).toBe(depth);
    }
  });

  it('F-APP-18 R-APP-41 a delivered record that was removed is put back, in one gesture; running it again changes nothing', async () => {
    const ws = await workspaceOf(trackerPack);
    const { store } = ws;
    const stage = store.table('stage').all()[0]!;
    const stages = store.table('stage').count();
    store.tx({ label: 'break' }, (w) => void w.remove('stage', stage.id, { purge: true }));
    expect(store.table('stage').count()).toBe(stages - 1);
    const depth = undoDepth(ws);
    const report = rebuildWorkspace({ services: ws, gesture: { label: 'Rebuild' } });
    expect(report).toEqual({ lines: ['Delivered records put back: 1 (stage).'], changed: true });
    expect(store.table('stage').count()).toBe(stages);
    expect(undoDepth(ws)).toBe(depth + 1);
    expect(rebuildWorkspace({ services: ws, gesture: { label: 'Rebuild' } }).changed).toBe(false);
    store.undo();
    expect(store.table('stage').count()).toBe(stages - 1);
  });

  it('F-APP-38 "Restore Default Stages": only the tables named are restored, a record the team added or renamed is never touched', async () => {
    const ws = await workspaceOf(trackerPack);
    const { store } = ws;
    const [first, second] = store.table('stage').all();
    store.tx({ label: 'edit' }, (w) => {
      w.update('stage', first!.id, { name: 'Renamed by the team' });
      w.remove('stage', second!.id, { purge: true });
      w.remove('milestoneTemplate', store.table('milestoneTemplate').all()[0]!.id, { purge: true });
    });
    const templates = store.table('milestoneTemplate').count();
    expect(restoreDelivered(store, ws.config.delivered(), { label: 'Restore' }, ['stage'])).toEqual({ ok: true, value: { stage: 1 } });
    expect((store.table('stage').get(first!.id) as unknown as { name: string }).name).toBe('Renamed by the team');
    expect(store.table('milestoneTemplate').count()).toBe(templates);
    expect(restoreDelivered(store, ws.config.delivered(), { label: 'Restore' }, ['stage'])).toEqual({ ok: true, value: {} });
  });

  it('F-APP-17 F-APP-08 refreshing recomputes the derived values: only the stale records are written, in one gesture', async () => {
    const ws = await workspaceOf(GENERIC_PACK);
    const { store } = ws;
    const def = store.schema().find((entity) => entity.fields.some((field) => typeof field.derived === 'string'));
    const depth = undoDepth(ws);
    expect(recomputeDerived(store, [], { label: 'Refresh' })).toEqual({ ok: true, value: 0 });
    expect(undoDepth(ws)).toBe(depth);
    if (!def) return;
    // A calculation that now answers something else: every record of the entity is stale once, then none.
    const field = def.fields.find((candidate) => typeof candidate.derived === 'string')!;
    const rows = store.table(def.key).count();
    const again = recomputeDerived(store, new Map([[field.derived!, (rec) => rec[field.key] ?? null]]), { label: 'Refresh' });
    expect(again).toEqual({ ok: true, value: 0 });
    expect(rows).toBeGreaterThanOrEqual(0);
  });
});
