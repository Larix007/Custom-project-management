import { describe, expect, it } from 'vitest';
import { packProblems } from '../../../src/domain/config/effective-pack';
import { createRecord, createRecords, deleteRecords } from '../../../src/application/records/actions';
import { listPolicy, selfParentField, sortFieldOf, treeRows } from '../../../src/domain/records';
import { MemoryAdapter } from '../../../src/infrastructure/storage/adapters';
import { demoRecords, GENERIC_PACK } from '../../../src/packs/generic';
import { openWorkspace } from '../../support/workspace';

async function open(adapter = new MemoryAdapter()) {
  return openWorkspace({ pack: GENERIC_PACK, adapter, user: () => 'alex', debounceMs: 0, clock: () => '2026-12-24T10:00:00Z' });
}

describe('generic pack', () => {
  it('is a sound configuration pack', () => {
    expect(packProblems(GENERIC_PACK)).toEqual([]);
  });

  it('gives every list a default value and every status list an open and a closed role', () => {
    for (const list of GENERIC_PACK.lists) {
      expect(list.values.filter((value) => value.roles?.includes('default')), list.id).toHaveLength(1);
    }
    for (const id of ['PROJECT_STATUS', 'PHASE_STATUS', 'WORK_STATUS', 'GATE_STATUS', 'APPROVAL']) {
      const list = GENERIC_PACK.lists.find((candidate) => candidate.id === id)!;
      expect(list.values.some((value) => value.roles?.includes('open')), id).toBe(true);
      expect(list.values.some((value) => value.roles?.includes('done')), id).toBe(true);
    }
  });

  it('declares views on entities and fields that exist', () => {
    for (const view of GENERIC_PACK.views) {
      const def = GENERIC_PACK.entities.find((entity) => entity.key === view.entity);
      expect(def, view.id).toBeDefined();
      for (const column of view.columns ?? []) {
        expect(def!.fields.some((field) => field.key === column.field), `${view.id}.${column.field}`).toBe(true);
      }
    }
  });

  it('opens an empty workspace, seeded with the lists and the phase templates', async () => {
    const ws = await open();
    expect(ws.created).toBe(true);
    expect(ws.store.table('phaseTemplate').count()).toBe(4);
    expect(ws.store.table('project').count()).toBe(0);
    expect(ws.lists.offered('WORK_STATUS').map((value) => value.value)).toEqual(['TODO', 'IN_PROGRESS', 'BLOCKED', 'DONE', 'CANCELLED']);
    expect(ws.lists.hasRole('WORK_STATUS', 'DONE', 'closed')).toBe(true);
    expect(ws.settings.def('organisation')?.scope).toBe('workspace');
    expect(ws.i18n.t('nav.projects')).toBe('Projets');
    await ws.persistence?.stop();
  });

  it('creates a project and a task with their defaults and readable ids', async () => {
    const ws = await open();
    const project = createRecord(ws.store, 'project', { name: 'Site web', code: 'web' });
    expect(project.ok && project.value).toMatchObject({ id: 'P001', code: 'web', status: 'DRAFT' });
    const task = createRecord(ws.store, 'workItem', { project: 'P001', title: 'Maquette' });
    expect(task.ok && task.value).toMatchObject({ id: 'T0001', status: 'TODO', priority: 'NORMAL', progress: 0 });
    const twin = createRecord(ws.store, 'project', { name: 'Autre', code: 'WEB' });
    expect(twin.ok).toBe(false);
    const orphan = createRecord(ws.store, 'workItem', { title: 'Sans projet' });
    expect(orphan.ok).toBe(false);
    await ws.persistence?.stop();
  });

  it('loads the demonstration in one gesture, twice without a clash, and undoes it in one step', async () => {
    const ws = await open();
    const loaded = createRecords(ws.store, demoRecords('2026-12-24'), { label: 'Demo' });
    expect(loaded).toEqual({ ok: true, value: demoRecords('2026-12-24').length });
    expect(ws.store.table('project').count()).toBe(1);
    expect(ws.store.table('workItem').count()).toBe(13);
    expect(ws.store.table('gateCriterion').count()).toBe(5);
    expect(createRecords(ws.store, demoRecords('2026-12-24', ' 2'), { label: 'Demo' }).ok).toBe(true);
    expect(ws.store.table('project').count()).toBe(2);
    ws.store.undo();
    ws.store.undo();
    expect(ws.store.table('project').count()).toBe(0);
    expect(ws.store.table('person').count()).toBe(0);
    await ws.persistence?.stop();
  });

  it('nests sub-tasks under their task and deletes them with it; the project takes everything', async () => {
    const ws = await open();
    createRecords(ws.store, demoRecords('2026-12-24'), { label: 'Demo' });
    const def = ws.store.entityDef('workItem')!;
    expect(selfParentField(def)).toBe('parent');
    expect(sortFieldOf(def)?.key).toBe('sort');
    const rows = treeRows(ws.store.table('workItem').all(), 'parent');
    const form = rows.find((row) => row.rec.title === 'Formulaire de demande')!;
    expect(form.depth).toBe(2);
    const deleted = deleteRecords(ws.store, 'workItem', ['T-DEMO05']);
    expect(deleted.ok && deleted.value.done).toBe(1);
    expect(ws.store.table('workItem').count()).toBe(9);
    deleteRecords(ws.store, 'project', ['P-DEMO']);
    expect(ws.store.table('workItem').count()).toBe(0);
    expect(ws.store.table('gateApprover').all().filter((rec) => !ws.store.isHidden('gateApprover', rec.id))).toHaveLength(0);
    expect(ws.store.restoreCandidates().length).toBeGreaterThan(0);
    await ws.persistence?.stop();
  });

  it('never deletes a person or a phase template: they are deactivated, and ordered', () => {
    for (const key of ['person', 'phaseTemplate']) {
      const policy = listPolicy(GENERIC_PACK.entities.find((entity) => entity.key === key)!);
      expect(policy).toEqual({ canDelete: false, restorable: false, canActivate: true, canMove: true });
    }
  });

  it('keeps the data across a reopening', async () => {
    const adapter = new MemoryAdapter();
    const first = await open(adapter);
    createRecord(first.store, 'project', { name: 'Site web', code: 'WEB' });
    await first.persistence?.stop();
    const second = await open(adapter);
    expect(second.created).toBe(false);
    expect(second.store.table('project').all().map((rec) => rec.name)).toEqual(['Site web']);
    await second.persistence?.stop();
  });
});
