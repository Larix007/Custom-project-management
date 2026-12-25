// The records a reference field may point to: living, active, and from the
// same container (a task of a project is given a phase of THAT project).
import type { Rec } from '../model/records';
import type { EntityDef, FieldDef } from '../model/schema';
import type { Reader } from '../model/reading';
import { textOf } from '../util/text';
import { effective } from '../data/effective';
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

/** The rank a record without a place in its list takes (R-BUD-98: an unknown type ranks 9999). */
export const UNKNOWN_RANK = 9999;

/**
 * R-BUD-98, C-BUD-56: the rank of a record in the list of its entity, sorted stably by its sort order (a sort
 * order that is no number counts 0), from 1; `UNKNOWN_RANK` for a record that is not in the list.
 */
export function rankOf(reader: Reader, def: EntityDef, id: string): number {
  const recs = reader.table(def.key).all().filter((rec) => !reader.isHidden(def.key, rec.id));
  const index = orderBySort(recs, sortFieldOf(def)?.key).findIndex((rec) => rec.id === id);
  return index < 0 ? UNKNOWN_RANK : index + 1;
}

/**
 * R-BUD-98: how a record reads in a list of choices. The pack gives the form with `options.pickerLabel` of the
 * entity: "{number} - {name}" (a project, a supplier), "{rank} - {name}" (a stage: "02 - Design", its rank on two
 * digits). Without it, the title of the record. A part left empty leaves no dangling " - ".
 */
export function pickerLabel(reader: Reader, def: EntityDef, rec: Rec): string {
  const form = def.options?.pickerLabel;
  if (typeof form !== 'string' || form === '') return recordTitle(def, rec, reader);
  const text = form.replace(/\{(\w+)\}/g, (_all, token: string) =>
    (token === 'rank' ? String(rankOf(reader, def, rec.id)).padStart(2, '0') : textOf(effective(reader, undefined, def.key, rec, token))));
  const label = text.replace(/^\s*-\s+|\s+-\s*$/g, '').trim();
  return label === '' ? recordTitle(def, rec, reader) : label;
}

/** How far the name of a deleted record follows the records it names (a task, its activity). */
const DELETED_LABEL_DEPTH = 2;

/**
 * R-DAT-39, R-APP-56: how a deleted record is named in the list of what can come back and in the sentence of its
 * return. The pack gives the form with `options.deletedLabel` of the entity: "{projectNumber} / {partNumber}" (a PN
 * Level: "P1 / 123"), "'{title}' of {activity}" (a task: the record a token points to is named the same way).
 * Without it, as the lists of choices name it. A part left empty leaves no dangling separator; never a technical
 * identifier while the record holds something readable.
 */
export function deletedLabel(reader: Reader, def: EntityDef, rec: Rec, depth = 0): string {
  const form = def.options?.deletedLabel;
  if (typeof form !== 'string' || form === '') return pickerLabel(reader, def, rec);
  const text = form.replace(/\{(\w+)\}/g, (_all, token: string) => {
    const field = def.fields.find((candidate) => candidate.key === token);
    const value = effective(reader, undefined, def.key, rec, token);
    const target = field?.kind === 'ref' && field.ref !== undefined ? reader.entityDef(field.ref) : undefined;
    const pointed = target && typeof value === 'string' && value !== '' ? reader.table(target.key).get(value) : undefined;
    if (target && pointed) return depth < DELETED_LABEL_DEPTH ? deletedLabel(reader, target, pointed, depth + 1) : recordTitle(target, pointed, reader);
    return target ? '' : textOf(value);
  });
  // "P1 /  - Gate A" reads "P1 - Gate A"; "'X' of " reads "'X'".
  const label = text.replace(/\s+\/\s+(?=-\s|$)/g, ' ').replace(/^\s*[-/]\s+|\s+(-|\/|of)\s*$/g, '').replace(/\s{2,}/g, ' ').trim();
  return label === '' ? pickerLabel(reader, def, rec) : label;
}

function optionOf(reader: Reader, def: EntityDef, rec: Rec): RefOption {
  const keys = [rec.id, ...(def.businessKey ?? []).map((key) => textOf(rec[key]))].filter((key) => key.length > 0);
  return { id: rec.id, label: pickerLabel(reader, def, rec), keys };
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

/**
 * How a record a field points to is named, even when it is deleted or inactive; its id when it is gone.
 * R-BUD-98, C-BUD-55: with `inactiveWord`, a record that is kept but no longer active says so:
 * "S-200 - Acme (inactive)" - the supplier of the order that is open stays offered, marked.
 */
export function refTitle(reader: Reader, entity: string | undefined, id: string, inactiveWord?: string): string {
  const def = entity ? reader.entityDef(entity) : undefined;
  const rec = def ? reader.table(def.key).get(id) : undefined;
  if (!def || !rec) return id;
  const label = pickerLabel(reader, def, rec);
  return inactiveWord && !reader.isHidden(def.key, rec.id) && !isActiveRecord(def, rec) ? `${label} ${inactiveWord}` : label;
}

/** R-BUD-98, C-BUD-56: what a reference left empty reads in a form, when the pack names it: "(no stage)". */
export function emptyRefLabel(field: FieldDef): string | undefined {
  const label = field.options?.emptyLabel;
  return typeof label === 'string' && label !== '' ? label : undefined;
}
