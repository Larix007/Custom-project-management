// Every name the configuration gives - entities, fields, views, lists - and
// the name the workspace gave it instead (architecture § 8 bis D): what the
// label editor lists, and how one renaming is written into the overrides.
// Pure: the configuration service stores the result as one gesture.
import type { ConfigPack, WorkspaceOverrides } from '../model/pack';
import { refusal, type Refusal } from '../model/records';

export type LabelKind = 'entity' | 'entityPlural' | 'field' | 'view' | 'list';

export interface LabelEntry {
  /** "entity:project", "plural:project", "field:project.name", "view:tasks", "list:STATUS". */
  id: string;
  kind: LabelKind;
  /** What the label belongs to, for grouping: the entity of a field. */
  owner: string;
  /** The name the pack delivers ("" for what the workspace added itself). */
  delivered: string;
  current: string;
  /** The workspace renamed it. */
  changed: boolean;
}

export const LABEL_MAX = 80;

/** Every label of the configuration: entities first (each followed by its fields), then views, then lists. */
export function labelCatalogue(delivered: ConfigPack, effective: ConfigPack): LabelEntry[] {
  const entries: LabelEntry[] = [];
  const add = (id: string, kind: LabelKind, owner: string, before: string | undefined, current: string): void => {
    entries.push({ id, kind, owner, delivered: before ?? '', current, changed: before !== undefined && before !== current });
  };
  for (const def of effective.entities) {
    const source = delivered.entities.find((entity) => entity.key === def.key);
    add(`entity:${def.key}`, 'entity', def.label, source?.label, def.label);
    add(`plural:${def.key}`, 'entityPlural', def.label, source?.labelPlural, def.labelPlural);
    for (const field of def.fields) {
      if (field.options?.hidden === true && !field.custom) continue;
      add(`field:${def.key}.${field.key}`, 'field', def.label, source?.fields.find((f) => f.key === field.key)?.label, field.label);
    }
  }
  for (const view of effective.views) add(`view:${view.id}`, 'view', '', delivered.views.find((v) => v.id === view.id)?.label, view.label);
  for (const list of effective.lists) add(`list:${list.id}`, 'list', '', delivered.lists.find((l) => l.id === list.id)?.label, list.label);
  return entries;
}

/**
 * Writes one renaming into the overrides; an empty text, or the delivered
 * name, brings the delivered name back. Returns why it is refused, if it is.
 */
export function renameLabel(overrides: WorkspaceOverrides, delivered: ConfigPack, effective: ConfigPack, id: string, text: string): Refusal | null {
  const at = id.indexOf(':');
  const kind = id.slice(0, at);
  const key = id.slice(at + 1);
  const label = text.trim();
  if (label.length > LABEL_MAX) return refusal('LABEL_LONG', `A name has ${LABEL_MAX} characters at most.`, { params: { max: LABEL_MAX } });
  const unknown = (): Refusal => refusal('LABEL_UNKNOWN', `Nothing is named by '${id}'.`, { params: { id } });
  if (kind === 'entity' || kind === 'plural') {
    const source = delivered.entities.find((entity) => entity.key === key);
    if (!source) return unknown();
    const change = ((overrides.entities ??= {})[key] ??= {});
    const prop = kind === 'entity' ? 'label' : 'labelPlural';
    if (label.length === 0 || label === source[prop]) delete change[prop];
    else change[prop] = label;
    return null;
  }
  if (kind === 'field') {
    const dot = key.indexOf('.');
    const entityKey = key.slice(0, dot);
    const fieldKey = key.slice(dot + 1);
    const def = effective.entities.find((entity) => entity.key === entityKey);
    const field = def?.fields.find((f) => f.key === fieldKey);
    if (!def || !field) return unknown();
    const source = delivered.entities.find((entity) => entity.key === entityKey)?.fields.find((f) => f.key === fieldKey);
    if (label.length > 0 && def.fields.some((f) => f.key !== fieldKey && f.label.trim().toLowerCase() === label.toLowerCase())) {
      return refusal('FIELD_EXISTS', `${def.label} already has a field named '${label}'.`, { entity: entityKey, field: fieldKey, params: { entity: def.label, label } });
    }
    const change = ((overrides.entities ??= {})[entityKey] ??= {});
    if (!source) {
      // A field the workspace added: its name is its own definition.
      const custom = change.customFields?.find((f) => f.key === fieldKey);
      if (!custom) return unknown();
      if (label.length === 0) return refusal('FIELD_NO_LABEL', 'A field needs a name.', { entity: entityKey, field: fieldKey });
      custom.label = label;
      return null;
    }
    const fields = (change.fields ??= {});
    const patch = { ...fields[fieldKey] };
    if (label.length === 0 || label === source.label) delete patch.label;
    else patch.label = label;
    if (Object.keys(patch).length === 0) delete fields[fieldKey];
    else fields[fieldKey] = patch;
    return null;
  }
  if (kind === 'view') {
    const view = effective.views.find((v) => v.id === key);
    if (!view) return unknown();
    const source = delivered.views.find((v) => v.id === key);
    if (label.length === 0 && !source) return refusal('VIEW_NO_NAME', 'A view needs a name.');
    const views = (overrides.views ??= {});
    const next = { ...view, label: label.length === 0 ? source!.label : label };
    // A delivered view that is back to what the pack delivers is no longer an override.
    if (source && JSON.stringify({ ...source }) === JSON.stringify({ ...next })) delete views[key];
    else views[key] = next;
    return null;
  }
  if (kind === 'list') {
    const source = delivered.lists.find((l) => l.id === key);
    if (!source) return unknown();
    const lists = (overrides.lists ??= {});
    const patch = { ...lists[key] };
    if (label.length === 0 || label === source.label) delete patch.label;
    else patch.label = label;
    if (Object.keys(patch).length === 0) delete lists[key];
    else lists[key] = patch;
    return null;
  }
  return unknown();
}
