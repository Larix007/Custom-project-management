// The records a reference field may point to: living, active, and from the
// same container (a task of a project is given a phase of THAT project).
import type { Rec } from '../model/records';
import type { EntityDef, FieldDef } from '../model/schema';
import type { Reader } from '../model/reading';
import { textOf } from '../util/text';
import { isActiveRecord, recordTitle } from './policy';
import type { RefOption } from './entry';
import { orderBySort, selfParentField, sortFieldOf } from './listing';

export interface RefScope {
  /** The entity whose records contain the others (the project). */
  containerEntity?: string;
  /** The container of the record being written. */
  containerId?: string;
  /** The record being written: it is never its own parent, nor the child of one of its descendants. */
  self?: { entity: string; id: string };
}

/** The field through which a record of this entity points to its container, if it has one. */
export function containerField(def: EntityDef, containerEntity: string | undefined): string | undefined {
  if (!containerEntity || def.key === containerEntity) return undefined;
  return parentLinks(def).find((link) => link.entity === containerEntity)?.field;
}

function parentLinks(def: EntityDef): { entity: string; field: string }[] {
  return !def.parent ? [] : Array.isArray(def.parent) ? def.parent : [def.parent];
}

/**
 * What a record created under another one starts with: the link to it, and the
 * containers the two share (a sub-task belongs to the project of its task).
 */
export function childPreset(childDef: EntityDef, viaField: string, parentDef: EntityDef, parent: Rec): Record<string, unknown> {
  const preset: Record<string, unknown> = { [viaField]: parent.id };
  for (const link of parentLinks(childDef)) {
    if (link.field === viaField) continue;
    const shared = parentLinks(parentDef).find((own) => own.entity === link.entity && own.entity !== parentDef.key);
    const value = shared ? parent[shared.field] : undefined;
    if (value !== undefined && value !== null && value !== '') preset[link.field] = value;
  }
  return preset;
}

/** The ids of every record under this one in its own entity (sub-items, at any depth). */
export function descendantIds(reader: Reader, def: EntityDef, id: string): Set<string> {
  const parentField = selfParentField(def);
  const found = new Set<string>();
  if (!parentField) return found;
  const table = reader.table(def.key);
  const queue = [id];
  while (queue.length > 0) {
    const current = queue.pop()!;
    for (const child of table.find(parentField, current)) {
      if (child.id === id || found.has(child.id)) continue;
      found.add(child.id);
      queue.push(child.id);
    }
  }
  return found;
}

function optionOf(reader: Reader, def: EntityDef, rec: Rec): RefOption {
  const keys = [rec.id, ...(def.businessKey ?? []).map((key) => textOf(rec[key]))].filter((key) => key.length > 0);
  return { id: rec.id, label: recordTitle(def, rec, reader), keys };
}

/** What a reference field offers, in the order of the target list. */
export function refOptions(reader: Reader, field: FieldDef, scope: RefScope = {}): RefOption[] {
  const def = field.ref ? reader.entityDef(field.ref) : undefined;
  if (!def) return [];
  const container = containerField(def, scope.containerEntity);
  const self = scope.self && scope.self.entity === def.key ? scope.self.id : undefined;
  const banned = self !== undefined && field.key === selfParentField(def) ? descendantIds(reader, def, self) : new Set<string>();
  const recs = reader.table(def.key).all().filter((rec) => {
    if (reader.isHidden(def.key, rec.id) || !isActiveRecord(def, rec)) return false;
    if (container && scope.containerId !== undefined && rec[container] !== scope.containerId) return false;
    return rec.id !== self && !banned.has(rec.id);
  });
  return orderBySort(recs, sortFieldOf(def)?.key).map((rec) => optionOf(reader, def, rec));
}

/** How a record a field points to is named, even when it is deleted or inactive; its id when it is gone. */
export function refTitle(reader: Reader, entity: string | undefined, id: string): string {
  const def = entity ? reader.entityDef(entity) : undefined;
  const rec = def ? reader.table(def.key).get(id) : undefined;
  return def && rec ? recordTitle(def, rec, reader) : id;
}
