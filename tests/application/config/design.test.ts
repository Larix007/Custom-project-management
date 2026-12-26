// § 8 bis D, "maximum configuration": the model of the workspace is changed
// from the application — entities, views and project tabs, the workflow of a
// value list — each as one undoable gesture kept in the overrides, which the
// configuration file carries to another workspace.
import { describe, expect, it } from 'vitest';
import {
  addEntity, addView, buildConfigFile, importConfiguration, moveViewBy, removeEntity, removeView, renameEntity, restoreDeliveredView, saveView, setTransitions,
} from '../../../src/application/config';
import { customEntityKey, isCustomEntity, orderedViews, viewOrigin } from '../../../src/domain/config/design';
import { listUsage, transitionsOf } from '../../../src/domain/lists/workflow';
import { demoPack, open, reopen } from '../../support/config';

const KINDS = ['grid', 'gantt', 'board', 'report'];

describe('entities created in the application (§ 8 bis D)', () => {
  it('forms the key from the name, unique among the entities', () => {
    expect(customEntityKey('Risque majeur', [])).toBe('ce_risque_majeur');
    expect(customEntityKey('???', [])).toBe('ce_entity');
    expect(customEntityKey('Risk', ['ce_risk'])).not.toBe('ce_risk');
  });

  it('creates an entity under the projects: its table, its title, its link, its tab on the shared grid — one gesture, undone and redone', async () => {
    const { ws } = await open();
    const added = addEntity(ws, { label: ' Risk ', labelPlural: 'Risks', parent: 'project' }, 'project');
    expect(added).toMatchObject({ ok: true, value: { key: 'ce_risk', label: 'Risk', labelPlural: 'Risks', titleField: 'name', class: 'work', parent: { entity: 'project', field: 'parent' } } });
    const def = ws.config.entity('ce_risk')!;
    expect(isCustomEntity(def)).toBe(true);
    expect(def.fields.map((field) => [field.key, field.kind, field.required])).toEqual([['name', 'text', true], ['parent', 'ref', true]]);
    expect(ws.config.pack().views.find((view) => view.id === 'cv_ce_risk')).toMatchObject({ label: 'Risks', kind: 'grid', scope: 'project', entity: 'ce_risk', order: 3 });
    expect(ws.store.undoStack().at(-1)?.label).toBe('Add Entity: Risk');
    // The store knows the table at once: records are written, the required title and the link are enforced.
    const project = ws.store.tx({ label: 'Add' }, (w) => w.insert('project', { code: 'P1', name: 'One' }).id);
    expect(ws.store.tryTx({ label: 'Add' }, (w) => w.insert('ce_risk', { parent: project })).ok).toBe(false);
    const risk = ws.store.tx({ label: 'Add' }, (w) => w.insert('ce_risk', { name: 'Late supplier', parent: project }).id);
    expect(ws.store.table('ce_risk').get(risk)?.name).toBe('Late supplier');
    // It takes fields like any entity, and another entity refers to it.
    expect(ws.config.addCustomField('ce_risk', { key: '', label: 'Level', kind: 'list', list: 'STATUS' }).ok).toBe(true);
    expect(ws.config.addCustomField('project', { key: '', label: 'Main risk', kind: 'ref', ref: 'ce_risk' }).ok).toBe(true);
    expect(ws.store.tryTx({ label: 'Edit' }, (w) => w.update('project', project, { cf_main_risk: risk })).ok).toBe(true);
    // Deleting the project takes its risks with it (the parent link cascades).
    ws.store.tx({ label: 'Delete' }, (w) => w.softDelete('project', [project]));
    expect(ws.store.table('ce_risk').all()).toHaveLength(0);
    ws.store.undo();
    expect(ws.store.table('ce_risk').all()).toHaveLength(1);
  });

  it('creates a table of its own as a reference table, and refuses a name already taken or a parent that does not exist', async () => {
    const { ws } = await open();
    expect(addEntity(ws, { label: 'Site', titleLabel: 'Site name' })).toMatchObject({ ok: true, value: { key: 'ce_site', class: 'reference', labelPlural: 'Site', fields: [{ key: 'name', label: 'Site name' }] } });
    expect(ws.config.pack().views.some((view) => view.entity === 'ce_site')).toBe(false);
    expect(addEntity(ws, { label: 'site' })).toMatchObject({ ok: false, refusal: { code: 'ENTITY_EXISTS', message: "An entity named 'site' already exists." } });
    expect(addEntity(ws, { label: 'Project' })).toMatchObject({ ok: false, refusal: { code: 'ENTITY_EXISTS' } });
    expect(addEntity(ws, { label: '  ' })).toMatchObject({ ok: false, refusal: { code: 'ENTITY_NO_LABEL' } });
    expect(addEntity(ws, { label: 'Zone', parent: 'ghost' })).toMatchObject({ ok: false, refusal: { code: 'ENTITY_NO_PARENT' } });
  });

  it('renames an entity of the workspace and a delivered one, each as one gesture', async () => {
    const { ws } = await open();
    addEntity(ws, { label: 'Risk' });
    expect(renameEntity(ws, 'ce_risk', 'Hazard', 'Hazards').ok).toBe(true);
    expect(ws.config.entity('ce_risk')).toMatchObject({ key: 'ce_risk', label: 'Hazard', labelPlural: 'Hazards' });
    expect(ws.store.undoStack().at(-1)?.label).toBe('Rename Entity: Hazard');
    expect(renameEntity(ws, 'project', 'Programme', 'Programmes').ok).toBe(true);
    expect(ws.config.entity('project')?.labelPlural).toBe('Programmes');
    expect(renameEntity(ws, 'ce_risk', 'programme')).toMatchObject({ ok: false, refusal: { code: 'ENTITY_EXISTS' } });
    ws.store.undo();
    expect(ws.config.entity('project')?.label).toBe('Project');
  });

  it('removes an entity with in-use protection: never a delivered one, never while a field refers to it, its records only when asked — one undo brings all back', async () => {
    const { ws } = await open();
    addEntity(ws, { label: 'Risk', parent: 'project' }, 'project');
    expect(removeEntity(ws, 'project')).toMatchObject({ ok: false, refusal: { code: 'ENTITY_NOT_CUSTOM' } });
    ws.config.addCustomField('project', { key: '', label: 'Main risk', kind: 'ref', ref: 'ce_risk' });
    expect(removeEntity(ws, 'ce_risk')).toMatchObject({ ok: false, refusal: { code: 'ENTITY_IN_USE', message: 'Risk is referred to by Project - Main risk: remove these first.' } });
    expect(ws.config.removeCustomField('project', 'cf_main_risk').ok).toBe(true);
    const project = ws.store.tx({ label: 'Add' }, (w) => w.insert('project', { code: 'P1', name: 'One' }).id);
    ws.store.tx({ label: 'Add' }, (w) => w.insert('ce_risk', { name: 'Late supplier', parent: project }));
    expect(removeEntity(ws, 'ce_risk')).toMatchObject({ ok: false, refusal: { code: 'ENTITY_HAS_DATA', params: { count: 1 } } });
    const depth = ws.store.undoStack().length;
    expect(removeEntity(ws, 'ce_risk', { withRecords: true }).ok).toBe(true);
    expect(ws.store.undoStack().length).toBe(depth + 1);
    expect(ws.store.undoStack().at(-1)?.label).toBe('Remove Entity: Risk');
    expect(ws.config.entity('ce_risk')).toBeUndefined();
    expect(ws.config.pack().views.some((view) => view.entity === 'ce_risk')).toBe(false);
    expect(ws.config.overrides().customEntities).toBeUndefined();
    expect(ws.store.schema().some((entity) => entity.key === 'ce_risk')).toBe(false);
    const undone = ws.store.undo();
    expect(undone).toMatchObject({ ok: true });
    expect(ws.config.entity('ce_risk')?.label).toBe('Risk');
    expect(ws.store.table('ce_risk').all().map((rec) => rec.name)).toEqual(['Late supplier']);
    expect(ws.config.pack().views.some((view) => view.id === 'cv_ce_risk')).toBe(true);
  });

  it('is found again after a reload and travels with the configuration file', async () => {
    const opened = await open();
    addEntity(opened.ws, { label: 'Risk', parent: 'project' }, 'project');
    opened.ws.config.addCustomField('ce_risk', { key: '', label: 'Owner', kind: 'text' });
    const again = await reopen(opened, demoPack());
    expect(again.ws.config.entity('ce_risk')?.fields.map((field) => field.key)).toEqual(['name', 'parent', 'cf_owner']);
    const file = JSON.stringify(buildConfigFile(opened.ws));
    const other = await open();
    expect(importConfiguration(other.ws, file).ok).toBe(true);
    expect(other.ws.config.entity('ce_risk')?.fields.map((field) => field.key)).toEqual(['name', 'parent', 'cf_owner']);
    expect(other.ws.store.tryTx({ label: 'Add' }, (w) => w.insert('ce_risk', { name: 'x', parent: w.insert('project', { code: 'P', name: 'P' }).id })).ok).toBe(true);
    other.ws.store.undo();
    other.ws.store.undo();
    expect(other.ws.config.entity('ce_risk')).toBeUndefined();
  });
});

describe('views and project tabs edited in the application (§ 8 bis D)', () => {
  it('creates a view of any registered kind, last of its scope, with its options; refuses an unknown kind, entity or a name taken', async () => {
    const { ws } = await open();
    const added = addView(ws, { label: 'Board', kind: 'board', scope: 'project', entity: 'project', options: { groupBy: 'status' } }, KINDS);
    expect(added).toMatchObject({ ok: true, value: { id: 'cv_board', label: 'Board', kind: 'board', scope: 'project', entity: 'project', order: 3, options: { groupBy: 'status' } } });
    expect(viewOrigin(ws.config.delivered(), ws.config.overrides(), 'cv_board')).toBe('added');
    expect(ws.store.undoStack().at(-1)?.label).toBe('Add View: Board');
    expect(addView(ws, { label: 'List', kind: 'grid', scope: 'workspace', entity: 'activityType' }, KINDS)).toMatchObject({ ok: true, value: { order: 1, columns: [{ field: 'code', pinned: true }] } });
    expect(addView(ws, { label: 'Pivot', kind: 'pivot', scope: 'project' }, KINDS)).toMatchObject({ ok: false, refusal: { code: 'VIEW_BAD_KIND' } });
    expect(addView(ws, { label: 'board', kind: 'grid', scope: 'project', entity: 'project' }, KINDS)).toMatchObject({ ok: false, refusal: { code: 'VIEW_EXISTS' } });
    expect(addView(ws, { label: 'Ghosts', kind: 'grid', scope: 'project', entity: 'ghost' }, KINDS)).toMatchObject({ ok: false, refusal: { code: 'VIEW_NO_ENTITY' } });
    expect(addView(ws, { label: ' ', kind: 'grid', scope: 'project' }, KINDS)).toMatchObject({ ok: false, refusal: { code: 'VIEW_NO_LABEL' } });
  });

  it('renames, moves, removes and restores a view; each is one gesture and a delivered view comes back as delivered', async () => {
    const { ws } = await open();
    const gantt = ws.config.pack().views.find((view) => view.id === 'gantt')!;
    expect(saveView(ws, { ...gantt, label: 'Schedule', options: { scale: 'week' } }, KINDS).ok).toBe(true);
    expect(ws.config.pack().views.find((view) => view.id === 'gantt')).toMatchObject({ label: 'Schedule', options: { scale: 'week' } });
    expect(viewOrigin(ws.config.delivered(), ws.config.overrides(), 'gantt')).toBe('changed');
    expect(saveView(ws, { ...gantt, columns: [{ field: 'ghost' }] }, KINDS)).toMatchObject({ ok: false, refusal: { code: 'VIEW_NO_FIELD' } });
    expect(moveViewBy(ws, 'gantt', -1).ok).toBe(true);
    expect(orderedViews(ws.config.pack(), 'project').map((view) => view.id)).toEqual(['gantt', 'grid']);
    expect(ws.store.undoStack().at(-1)?.label).toBe('Move View: Schedule');
    expect(removeView(ws, 'grid').ok).toBe(true);
    expect(ws.config.pack().views.map((view) => view.id)).toEqual(['gantt']);
    expect(ws.config.overrides().removedViews).toEqual(['grid']);
    expect(restoreDeliveredView(ws, 'grid').ok).toBe(true);
    expect(restoreDeliveredView(ws, 'gantt').ok).toBe(true);
    expect(ws.config.pack().views).toEqual(ws.config.delivered().views);
    expect(ws.config.overrides().views).toBeUndefined();
    ws.store.undo();
    ws.store.undo();
    expect(ws.config.pack().views.map((view) => view.id)).toEqual(['gantt']);
    // A view the workspace added leaves for good; undo brings it back.
    addView(ws, { label: 'Board', kind: 'board', scope: 'project', entity: 'project' }, KINDS);
    expect(removeView(ws, 'cv_board').ok).toBe(true);
    expect(ws.config.overrides().removedViews ?? []).not.toContain('cv_board');
    ws.store.undo();
    expect(ws.config.pack().views.some((view) => view.id === 'cv_board')).toBe(true);
  });
});

describe('the workflow of a value list (§ 8 bis D: statuses, transitions, roles with in-use protection)', () => {
  it('restricts what a status may become, whoever writes it; a creation and an unrestricted value stay free; undo lifts it', async () => {
    const { ws } = await open();
    expect(setTransitions(ws, 'STATUS', 'ACTIVE', ['ON_HOLD']).ok).toBe(true);
    expect(setTransitions(ws, 'STATUS', 'COMPLETED', []).ok).toBe(true);
    expect(transitionsOf(ws.lists.def('STATUS'))).toEqual({ ACTIVE: ['ON_HOLD'], COMPLETED: [] });
    expect(ws.store.undoStack().at(-1)?.label).toBe('Workflow: Status');
    const id = ws.store.tx({ label: 'Add' }, (w) => w.insert('project', { code: 'P1', name: 'One', status: 'COMPLETED' }).id);
    expect(ws.store.tryTx({ label: 'Edit' }, (w) => w.update('project', id, { status: 'ACTIVE' }))).toMatchObject({
      ok: false, refusal: { code: 'LIST_TRANSITION_FINAL', message: "Status: 'COMPLETED' is final, it cannot become 'ACTIVE'.", entity: 'project', field: 'status' },
    });
    const other = ws.store.tx({ label: 'Add' }, (w) => w.insert('project', { code: 'P2', name: 'Two' }).id);
    expect(ws.store.tryTx({ label: 'Edit' }, (w) => w.update('project', other, { status: 'completed' }))).toMatchObject({
      ok: false, refusal: { code: 'LIST_TRANSITION', message: "Status: 'ACTIVE' cannot become 'COMPLETED'. It may become: ON_HOLD.", params: { allowed: 'ON_HOLD' } },
    });
    expect(ws.store.tryTx({ label: 'Edit' }, (w) => w.update('project', other, { status: 'on hold', name: 'Second' })).ok).toBe(true);
    // ON_HOLD is not restricted: it may become anything.
    expect(ws.store.tryTx({ label: 'Edit' }, (w) => w.update('project', other, { status: 'COMPLETED' })).ok).toBe(true);
    expect(setTransitions(ws, 'STATUS', 'ACTIVE', ['GHOST'])).toMatchObject({ ok: false, refusal: { code: 'LIST_TRANSITION_UNKNOWN' } });
    expect(setTransitions(ws, 'STATUS', 'COMPLETED', undefined).ok).toBe(true);
    expect(ws.store.tryTx({ label: 'Edit' }, (w) => w.update('project', id, { status: 'ACTIVE' })).ok).toBe(true);
    expect(setTransitions(ws, 'STATUS', 'ACTIVE', undefined).ok).toBe(true);
    expect(ws.config.pack().lists.find((list) => list.id === 'STATUS')?.options?.transitions).toBeUndefined();
  });

  it('counts where each value is in use, and keeps a role the engine reads on a value in use that is its last carrier', async () => {
    const { ws } = await open();
    ws.store.tx({ label: 'Add' }, (w) => {
      w.insert('project', { code: 'P1', name: 'One', status: 'COMPLETED' });
      w.insert('project', { code: 'P2', name: 'Two' });
      w.insert('project', { code: 'P3', name: 'Three' });
    });
    expect(Object.fromEntries(listUsage(ws.store, ws.config.pack().entities, 'STATUS'))).toEqual({ COMPLETED: 1, ACTIVE: 2 });
    expect(ws.lists.editValue('STATUS', 'COMPLETED', { roles: ['done'] })).toMatchObject({
      ok: false, refusal: { code: 'LIST_ROLE_LAST', message: "Status: 'COMPLETED' is the last value with the role 'closed'. Give this role to another value first." },
    });
    // Another value takes the role: the first one may now lose it. A colour is always free.
    expect(ws.lists.editValue('STATUS', 'ON_HOLD', { roles: ['closed'] }).ok).toBe(true);
    expect(ws.lists.editValue('STATUS', 'COMPLETED', { roles: ['done'], color: '#16a34a' }).ok).toBe(true);
    expect(ws.lists.values('STATUS').find((value) => value.value === 'COMPLETED')).toMatchObject({ roles: ['done'], color: '#16a34a' });
  });

  it('keeps the workflow through a reload and in the configuration file', async () => {
    const opened = await open();
    setTransitions(opened.ws, 'STATUS', 'COMPLETED', []);
    const again = await reopen(opened, demoPack());
    expect(transitionsOf(again.ws.lists.def('STATUS'))).toEqual({ COMPLETED: [] });
    const other = await open();
    expect(importConfiguration(other.ws, JSON.stringify(buildConfigFile(opened.ws))).ok).toBe(true);
    expect(transitionsOf(other.ws.lists.def('STATUS'))).toEqual({ COMPLETED: [] });
  });
});
