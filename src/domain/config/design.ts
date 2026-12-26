// What a workspace adds to the model of its pack from the application
// (architecture § 8 bis D, "maximum configuration"): its own ENTITIES (a
// title, a link to a parent, then the fields any entity takes) and its VIEWS
// and project tabs of any registered kind. All of it lives in the overrides
// of the workspace, travels with the configuration file and is undone like
// any gesture. Pure: no entity and no view kind is named here.
import type { ConfigPack, WorkspaceOverrides } from '../model/pack';
import { ok, refused, type Refusal, type Result } from '../model/records';
import type { EntityDef, FieldDef, ViewDef } from '../model/schema';
import { makeUniqueCode, stripAccents } from '../util/text';

export const TITLE_FIELD = 'name';
export const PARENT_FIELD = 'parent';

const slug = (label: string, fallback: string): string => {
  const text = stripAccents(label).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return text.length > 0 ? text : fallback;
};
const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/** True for an entity the workspace created in the application. */
export const isCustomEntity = (def: Pick<EntityDef, 'options'> | undefined): boolean => def?.options?.custom === true;

/** "ce_risk" from "Risk": the key of an entity created in the application, unique among the entities. */
export function customEntityKey(label: string, taken: Iterable<string>): string {
  return makeUniqueCode(`ce_${slug(label, 'entity')}`, taken, 40).toLowerCase();
}

export interface NewEntity {
  label: string;
  labelPlural?: string;
  /** Name of the field that titles a record ("Name" when left out). */
  titleLabel?: string;
  /** Key of the entity its records hang under (a project, a task…); none: a table of its own. */
  parent?: string;
}

/** The definition of a new entity: a required title, the link to its parent, soft deletion, undoable writes. */
export function buildEntity(pack: ConfigPack, input: NewEntity): Result<EntityDef> {
  const label = input.label.trim();
  if (label.length === 0) return refused({ code: 'ENTITY_NO_LABEL', message: 'An entity needs a name.' });
  const plural = (input.labelPlural ?? '').trim() || label;
  if (pack.entities.some((def) => same(def.label, label) || same(def.labelPlural, plural))) {
    return refused({ code: 'ENTITY_EXISTS', message: `An entity named '${label}' already exists.`, params: { label } });
  }
  const parent = input.parent ? pack.entities.find((def) => def.key === input.parent) : undefined;
  if (input.parent && (!parent || parent.class === 'system')) {
    return refused({ code: 'ENTITY_NO_PARENT', message: `${label}: the parent chosen does not exist.`, params: { label } });
  }
  const key = customEntityKey(label, pack.entities.map((def) => def.key));
  const fields: FieldDef[] = [{ key: TITLE_FIELD, label: (input.titleLabel ?? '').trim() || 'Name', kind: 'text', required: true }];
  if (parent) fields.push({ key: PARENT_FIELD, label: parent.label, kind: 'ref', ref: parent.key, required: true });
  return ok({
    key, label, labelPlural: plural, fields, titleField: TITLE_FIELD, removal: 'soft', undo: true,
    class: parent ? 'work' : 'reference',
    ...(parent ? { parent: { entity: parent.key, field: PARENT_FIELD } } : {}),
    options: { custom: true },
  });
}

/** The view an entity hung under the projects is shown with: a tab of the project, on the shared grid. */
export function entityView(pack: ConfigPack, def: EntityDef, projectEntity: string): ViewDef | undefined {
  const link = Array.isArray(def.parent) ? def.parent[0] : def.parent;
  if (!link || link.entity !== projectEntity) return undefined;
  const last = pack.views.filter((view) => (view.scope ?? 'project') === 'project').reduce((highest, view) => Math.max(highest, view.order ?? 0), 0);
  return { id: `cv_${def.key}`, label: def.labelPlural, kind: 'grid', scope: 'project', entity: def.key, order: last + 1, columns: [{ field: TITLE_FIELD, pinned: true, width: 260 }] };
}

/** What still refers to an entity, in words: fields of other entities, entities hung under it, views the pack delivers. */
export function entityUsers(pack: ConfigPack, delivered: ConfigPack, key: string): string[] {
  const users: string[] = [];
  for (const def of pack.entities) {
    if (def.key === key) continue;
    for (const field of def.fields) if ((field.kind === 'ref' || field.kind === 'multiref') && field.ref === key) users.push(`${def.label} - ${field.label}`);
  }
  for (const view of delivered.views) if (view.entity === key) users.push(view.label);
  return users;
}

/** Takes an entity of the workspace out of the overrides, with its changes and the views that show it. */
export function dropEntity(draft: WorkspaceOverrides, key: string): void {
  draft.customEntities = (draft.customEntities ?? []).filter((def) => def.key !== key);
  if (draft.customEntities.length === 0) delete draft.customEntities;
  if (draft.entities) {
    delete draft.entities[key];
    if (Object.keys(draft.entities).length === 0) delete draft.entities;
  }
  for (const [id, view] of Object.entries(draft.views ?? {})) if (view.entity === key) delete draft.views![id];
  if (draft.views && Object.keys(draft.views).length === 0) delete draft.views;
}

// --- Views and project tabs -------------------------------------------------

export type ViewOrigin = 'delivered' | 'changed' | 'added';

/** Where a view of the effective pack comes from. */
export function viewOrigin(delivered: ConfigPack, overrides: WorkspaceOverrides, id: string): ViewOrigin {
  if (!delivered.views.some((view) => view.id === id)) return 'added';
  return overrides.views?.[id] ? 'changed' : 'delivered';
}

/** "cv_risks" from "Risks": the id of a view created in the application. */
export function customViewId(label: string, taken: Iterable<string>): string {
  return makeUniqueCode(`cv_${slug(label, 'view')}`, taken, 40).toLowerCase();
}

const scopeOf = (view: ViewDef): 'project' | 'workspace' => view.scope ?? 'project';

/** The views of one scope in the order they are shown. */
export function orderedViews(pack: ConfigPack, scope: 'project' | 'workspace'): ViewDef[] {
  return pack.views.filter((view) => scopeOf(view) === scope).map((view, index) => ({ view, index }))
    .sort((a, b) => (a.view.order ?? 0) - (b.view.order ?? 0) || a.index - b.index).map((entry) => entry.view);
}

/** Null when a view can be shown: a name, a registered kind, an entity and a level that exist, a name no other view of its scope bears. */
export function viewProblem(pack: ConfigPack, view: ViewDef, kinds: readonly string[]): Refusal | null {
  const label = view.label.trim();
  if (label.length === 0) return { code: 'VIEW_NO_LABEL', message: 'A view needs a name.' };
  if (!kinds.includes(view.kind)) return { code: 'VIEW_BAD_KIND', message: `'${String(view.kind)}' is not a kind of view of this application.`, params: { kind: String(view.kind) } };
  if (view.entity !== undefined && !pack.entities.some((def) => def.key === view.entity)) {
    return { code: 'VIEW_NO_ENTITY', message: `${label}: choose what this view shows.`, params: { label } };
  }
  if (view.level !== undefined && !pack.levels.some((level) => level.key === view.level)) {
    return { code: 'VIEW_NO_LEVEL', message: `${label}: this level does not exist.`, params: { label } };
  }
  if (pack.views.some((other) => other.id !== view.id && scopeOf(other) === scopeOf(view) && same(other.label, label))) {
    return { code: 'VIEW_EXISTS', message: `A view named '${label}' already exists.`, params: { label } };
  }
  for (const column of view.columns ?? []) {
    const def = pack.entities.find((entity) => entity.key === view.entity);
    if (def && !def.fields.some((field) => field.key === column.field)) {
      return { code: 'VIEW_NO_FIELD', message: `${label}: '${column.field}' is not a field of ${def.label}.`, params: { label, field: column.field, entity: def.label } };
    }
  }
  return null;
}

/** Writes a view (new or changed) in the overrides; a delivered view that was removed comes back. */
export function putView(draft: WorkspaceOverrides, view: ViewDef): void {
  (draft.views ??= {})[view.id] = { ...view, label: view.label.trim() };
  if (draft.removedViews) {
    draft.removedViews = draft.removedViews.filter((id) => id !== view.id);
    if (draft.removedViews.length === 0) delete draft.removedViews;
  }
}

/** Removes a view: one the workspace added leaves, a delivered one is marked removed (it can be restored). */
export function dropView(draft: WorkspaceOverrides, delivered: ConfigPack, id: string): void {
  if (draft.views) {
    delete draft.views[id];
    if (Object.keys(draft.views).length === 0) delete draft.views;
  }
  if (delivered.views.some((view) => view.id === id) && !(draft.removedViews ?? []).includes(id)) (draft.removedViews ??= []).push(id);
}

/** A delivered view back as the pack delivers it: shown again, its changes forgotten. */
export function restoreView(draft: WorkspaceOverrides, id: string): void {
  if (draft.views) {
    delete draft.views[id];
    if (Object.keys(draft.views).length === 0) delete draft.views;
  }
  if (draft.removedViews) {
    draft.removedViews = draft.removedViews.filter((held) => held !== id);
    if (draft.removedViews.length === 0) delete draft.removedViews;
  }
}

/** Moves a view among those of its scope: the scope is numbered again 1, 2, 3… and what changed is written. */
export function moveView(draft: WorkspaceOverrides, pack: ConfigPack, id: string, delta: number): Refusal | null {
  const moved = pack.views.find((view) => view.id === id);
  if (!moved) return { code: 'VIEW_UNKNOWN', message: 'This view does not exist.' };
  const views = orderedViews(pack, scopeOf(moved));
  const from = views.findIndex((view) => view.id === id);
  const to = Math.max(0, Math.min(views.length - 1, from + delta));
  if (to === from) return null;
  views.splice(to, 0, ...views.splice(from, 1));
  views.forEach((view, index) => {
    if (view.order !== index + 1) putView(draft, { ...view, order: index + 1 });
  });
  return null;
}
