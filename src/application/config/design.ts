// The model of the workspace changed from the application (architecture
// § 8 bis D): an entity created, renamed, removed; a view or a project tab of
// any registered kind created, renamed, moved, removed, restored; the workflow
// of a value list. Each use case is ONE gesture of the history, written in
// the overrides of the workspace: it is undone, redone, exported and imported
// with the configuration.
import {
  buildEntity, customViewId, dropEntity, dropView, entityUsers, entityView, isCustomEntity, moveView, putView, restoreView, viewProblem, type NewEntity,
} from '../../domain/config/design';
import { transitionsOf, transitionsProblem, withTransitions } from '../../domain/lists/workflow';
import { ok, refused, type Result } from '../../domain/model/records';
import type { EntityDef, ViewDef } from '../../domain/model/schema';
import { plainGestureNames, type ConfigService, type GestureNamer, type ListService } from '../ports/services';
import type { Store } from '../ports/store';

export interface DesignDeps {
  store: Store;
  config: ConfigService;
  name?: GestureNamer;
}

const namer = (deps: DesignDeps): GestureNamer => deps.name ?? plainGestureNames;

/**
 * The changes of ONE gesture of a table (several cells typed, pasted or filled
 * at once): the use cases `write` calls land in one entry of the history.
 */
export function inOneGesture<T>(deps: DesignDeps, label: string, count: number, write: () => T): T {
  return count > 1 ? deps.store.group({ label }, write) : write();
}

/**
 * Creates an entity: its table, its title field, the link to its parent. Hung
 * under the projects (`projectEntity`), it gets its tab on the shared grid in
 * the same gesture; a table of its own is listed with the reference tables.
 */
export function addEntity(deps: DesignDeps, input: NewEntity, projectEntity?: string): Result<EntityDef> {
  const built = buildEntity(deps.config.pack(), input);
  if (!built.ok) return built;
  const def = built.value;
  const view = projectEntity ? entityView(deps.config.pack(), def, projectEntity) : undefined;
  const result = deps.config.updateOverrides((draft) => {
    (draft.customEntities ??= []).push(def);
    if (view) putView(draft, view);
  }, { label: namer(deps)('gesture.entity.add', `Add Entity: ${def.label}`, { label: def.label }) });
  return result.ok ? ok(def) : result;
}

/** Renames an entity of the workspace (singular and plural); a delivered entity is renamed with the names of the workspace. */
export function renameEntity(deps: DesignDeps, key: string, label: string, labelPlural?: string): Result<void> {
  const def = deps.config.entity(key);
  const next = label.trim();
  if (!def || next.length === 0) return refused({ code: 'ENTITY_NO_LABEL', message: 'An entity needs a name.' });
  const plural = (labelPlural ?? '').trim() || next;
  const taken = deps.config.pack().entities.some((other) => other.key !== key && (other.label.trim().toLowerCase() === next.toLowerCase() || other.labelPlural.trim().toLowerCase() === plural.toLowerCase()));
  if (taken) return refused({ code: 'ENTITY_EXISTS', message: `An entity named '${next}' already exists.`, params: { label: next } });
  return deps.config.updateOverrides((draft) => {
    const held = draft.customEntities?.find((entity) => entity.key === key);
    if (held) {
      held.label = next;
      held.labelPlural = plural;
    } else {
      const change = ((draft.entities ??= {})[key] ??= {});
      change.label = next;
      change.labelPlural = plural;
    }
  }, { label: namer(deps)('gesture.entity.rename', `Rename Entity: ${next}`, { label: next }) });
}

/**
 * Removes an entity the workspace created. Refused while a field or a
 * delivered view refers to it, and while it holds records unless `withRecords`
 * says it was decided knowingly: the records then leave the application with
 * their table, in the same gesture, and one undo brings the entity back with
 * all of them (a table the model drops stays stored in the workspace).
 */
export function removeEntity(deps: DesignDeps, key: string, opts: { withRecords?: boolean } = {}): Result<void> {
  const pack = deps.config.pack();
  const def = pack.entities.find((entity) => entity.key === key);
  if (!def || !isCustomEntity(def) || !deps.config.overrides().customEntities?.some((entity) => entity.key === key)) {
    return refused({ code: 'ENTITY_NOT_CUSTOM', message: `'${def?.label ?? key}' is not an entity created in this workspace.`, params: { label: def?.label ?? key } });
  }
  const users = entityUsers(pack, deps.config.delivered(), key);
  if (users.length > 0) {
    return refused({ code: 'ENTITY_IN_USE', message: `${def.label} is referred to by ${users.join(', ')}: remove these first.`, params: { label: def.label, users: users.join(', '), count: users.length } });
  }
  const records = deps.store.table(key).all({ includeDeleted: true }).length;
  if (records > 0 && !opts.withRecords) {
    return refused({ code: 'ENTITY_HAS_DATA', message: `${def.label} holds ${records} record(s).`, params: { label: def.label, count: records } });
  }
  return deps.config.updateOverrides((draft) => dropEntity(draft, key), { label: namer(deps)('gesture.entity.remove', `Remove Entity: ${def.label}`, { label: def.label }) });
}

/** What a view is created from. */
export interface NewView {
  label: string;
  kind: string;
  scope: 'project' | 'workspace';
  entity?: string;
  level?: string;
  options?: Record<string, unknown>;
}

/** Creates a view or a project tab of a registered kind, last of its scope. */
export function addView(deps: DesignDeps, input: NewView, kinds: readonly string[]): Result<ViewDef> {
  const pack = deps.config.pack();
  const last = pack.views.filter((view) => (view.scope ?? 'project') === input.scope).reduce((highest, view) => Math.max(highest, view.order ?? 0), 0);
  const entity = input.entity ? pack.entities.find((def) => def.key === input.entity) : undefined;
  const title = entity?.titleField ?? entity?.businessKey?.[0] ?? entity?.fields[0]?.key;
  const view: ViewDef = {
    id: customViewId(input.label, [...pack.views.map((held) => held.id), ...deps.config.delivered().views.map((held) => held.id)]),
    label: input.label.trim(), kind: input.kind as ViewDef['kind'], scope: input.scope, order: last + 1,
    ...(input.entity ? { entity: input.entity } : {}),
    ...(input.level ? { level: input.level } : {}),
    ...(entity && title && (input.kind === 'grid' || input.kind === 'tree') ? { columns: [{ field: title, pinned: true, width: 260 }] } : {}),
    ...(input.options && Object.keys(input.options).length > 0 ? { options: input.options } : {}),
  };
  return saveView(deps, view, kinds, 'add');
}

/** Writes a view as it is given (renamed, its entity, level, columns or options changed). */
export function saveView(deps: DesignDeps, view: ViewDef, kinds: readonly string[], gesture: 'add' | 'edit' = 'edit'): Result<ViewDef> {
  const problem = viewProblem(deps.config.pack(), view, kinds);
  if (problem) return refused(problem);
  const label = view.label.trim();
  const result = deps.config.updateOverrides((draft) => putView(draft, view), {
    label: gesture === 'add' ? namer(deps)('gesture.view.add', `Add View: ${label}`, { label }) : namer(deps)('gesture.view.edit', `Edit View: ${label}`, { label }),
  });
  return result.ok ? ok({ ...view, label }) : result;
}

/** Removes a view; a delivered one can be restored. */
export function removeView(deps: DesignDeps, id: string): Result<void> {
  const view = deps.config.pack().views.find((held) => held.id === id);
  if (!view) return refused({ code: 'VIEW_UNKNOWN', message: 'This view does not exist.' });
  return deps.config.updateOverrides((draft) => dropView(draft, deps.config.delivered(), id), { label: namer(deps)('gesture.view.remove', `Remove View: ${view.label}`, { label: view.label }) });
}

/** A delivered view back as delivered (shown again, its changes forgotten). */
export function restoreDeliveredView(deps: DesignDeps, id: string): Result<void> {
  const view = deps.config.delivered().views.find((held) => held.id === id);
  if (!view) return refused({ code: 'VIEW_UNKNOWN', message: 'This view does not exist.' });
  return deps.config.updateOverrides((draft) => restoreView(draft, id), { label: namer(deps)('gesture.view.restore', `Restore View: ${view.label}`, { label: view.label }) });
}

/** Moves a view one place (or more) among the views of its scope. */
export function moveViewBy(deps: DesignDeps, id: string, delta: number): Result<void> {
  const view = deps.config.pack().views.find((held) => held.id === id);
  return deps.config.updateOverrides((draft) => moveView(draft, deps.config.pack(), id, delta), { label: namer(deps)('gesture.view.move', `Move View: ${view?.label ?? id}`, { label: view?.label ?? id }) });
}

/**
 * The workflow of a list: the values `from` may become (`undefined`: any,
 * as delivered; an empty list: none, the value is final). Refused for a value
 * the list does not hold.
 */
export function setTransitions(deps: DesignDeps & { lists: ListService }, listId: string, from: string, allowed: readonly string[] | undefined): Result<void> {
  const def = deps.lists.def(listId);
  if (!def) return refused({ code: 'LIST_UNKNOWN', message: `Unknown list '${listId}'.`, params: { list: listId } });
  if (def.locked) return refused({ code: 'LIST_LOCKED', message: `${def.label}: this list cannot be changed.`, params: { label: def.label } });
  const options = withTransitions(def.options, from, allowed);
  const problem = transitionsProblem(def, deps.lists.values(def.id), transitionsOf({ options }));
  if (problem) return refused(problem);
  return deps.config.updateOverrides((draft) => {
    const change = ((draft.lists ??= {})[def.id] ??= {});
    // What the list was created with (`custom`) is not an option to store again.
    const { custom: _custom, ...kept } = options;
    change.options = kept;
  }, { label: namer(deps)('gesture.list.workflow', `Workflow: ${def.label}`, { label: def.label }) });
}
