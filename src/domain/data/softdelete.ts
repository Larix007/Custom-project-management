// Soft deletion: impact report, restore candidates and the ordered refusals
// of a restoration (R-DAT-35..41, R-APP-53..56).
import type { ImpactReport, Rec, Refusal, RestoreCandidate, StayingRecord } from '../model/records';
import { textOf } from '../util/text';
import { livingTwin } from './constraints';
import type { ConstraintHost, RuleHost } from './host';
import { itemName, type EntityInfo } from './schema-index';
import { isDeleted } from './deleted';
import { effective } from './effective';
import { isEmptyValue } from './values';

/** How a record is named in a message: its title field, else its business key, else its id. */
export function titleOf(info: EntityInfo, rec: Rec): string {
  const fields = info.def.titleField ? [info.def.titleField] : info.def.businessKey ?? [];
  const title = fields.map((name) => textOf(rec[name])).filter((part) => part.length > 0).join(' / ');
  return title.length > 0 ? title : rec.id;
}

/** What deleting these records would mark and hide (confirmation with real counts). */
export function deleteImpact(host: ConstraintHost, entity: string, ids: readonly string[]): ImpactReport {
  const report: ImpactReport = { counts: {}, hidden: {}, total: 0 };
  const seen = new Set<string>();
  const visit = (visitedEntity: string, rec: Rec, isRoot: boolean): void => {
    const key = `${visitedEntity}\u0000${rec.id}`;
    if (seen.has(key)) return;
    seen.add(key);
    const info = host.schema.info(visitedEntity);
    if (!info) return;
    if (info.def.removal === 'soft' || isRoot) {
      report.counts[visitedEntity] = (report.counts[visitedEntity] ?? 0) + 1;
      report.total += 1;
    } else {
      report.hidden[visitedEntity] = (report.hidden[visitedEntity] ?? 0) + 1;
    }
    for (const link of info.children) {
      if (!link.cascade) continue;
      const childTable = host.tableOf(link.entity);
      if (!childTable) continue;
      for (const child of childTable.find(link.field, rec.id)) visit(link.entity, child, false);
    }
  };
  const table = host.tableOf(entity);
  for (const id of ids) {
    const rec = table?.get(id);
    if (rec && !isDeleted(rec)) visit(entity, rec, true);
  }
  return report;
}

/** The parents of a record through its links, with what is wrong with each. */
function parentStates(host: ConstraintHost, info: EntityInfo, rec: Rec): { entity: string; id: string; rec?: Rec }[] {
  const states: { entity: string; id: string; rec?: Rec }[] = [];
  for (const link of info.parents) {
    if (link.cascade === false) continue;
    const parentId = rec[link.field];
    if (typeof parentId !== 'string' || isEmptyValue(parentId)) continue;
    states.push({ entity: link.entity, id: parentId, rec: host.tableOf(link.entity)?.get(parentId) });
  }
  return states;
}

/**
 * The deleted records a record NEEDS without being their child: a required reference to a table whose
 * records are deleted softly (a line needs its part). A living record never names a deleted one, so
 * the reference comes back first (R-DAT-41, Tracker Dat_Deleted.ParentProblem / CascadePartProblem).
 */
function deletedNeeds(host: ConstraintHost, info: EntityInfo, rec: Rec): { entity: string; item: string; title: string }[] {
  const parentFields = new Set(info.parents.map((link) => link.field));
  const found: { entity: string; item: string; title: string }[] = [];
  for (const field of info.refFields) {
    if (field.kind !== 'ref' || !field.required || !field.ref || parentFields.has(field.key)) continue;
    const targetInfo = host.schema.info(field.ref);
    const id = rec[field.key];
    if (!targetInfo || targetInfo.def.removal !== 'soft' || typeof id !== 'string') continue;
    const target = host.tableOf(field.ref)?.get(id);
    if (target && isDeleted(target)) found.push({ entity: field.ref, item: itemName(targetInfo.def), title: titleOf(targetInfo, target) });
  }
  return found;
}

/** The texts and numbers of a record, by field (a value copied from a linked record included): what a message of a pack may name. */
function plainValues(host: RuleHost, info: EntityInfo, rec: Rec): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const field of info.def.fields) {
    const value = field.inherit ? effective(host.reader, undefined, info.def.key, rec, field.key) : rec[field.key];
    if (typeof value === 'string' || typeof value === 'number') values[field.key] = value;
  }
  return values;
}

/** Deleted records whose parents are alive, the most recent deletion first (R-DAT-39, R-APP-53). */
export function restoreCandidates(host: ConstraintHost): RestoreCandidate[] {
  const candidates: RestoreCandidate[] = [];
  for (const def of host.schema.entities()) {
    if (def.removal !== 'soft') continue;
    const info = host.schema.info(def.key)!;
    const table = host.tableOf(def.key);
    if (!table) continue;
    for (const rec of table.all({ includeDeleted: true })) {
      if (!isDeleted(rec)) continue;
      // A record deleted with its parent comes back with it; an orphan is not offered either.
      const blocked = parentStates(host, info, rec).some((parent) => !parent.rec || isDeleted(parent.rec));
      if (blocked) continue;
      candidates.push({
        entity: def.key, id: rec.id, batchId: String(rec._deletedBatch ?? ''),
        deletedOn: String(rec._deletedOn ?? ''), deletedBy: String(rec._deletedBy ?? ''), rec,
      });
    }
  }
  return candidates
    .map((candidate, index) => ({ candidate, index }))
    .sort((a, b) => (a.candidate.deletedOn < b.candidate.deletedOn ? 1
      : a.candidate.deletedOn > b.candidate.deletedOn ? -1 : a.index - b.index))
    .map((item) => item.candidate);
}

export interface RestorePlan {
  /** Records coming back, by entity, parents first. */
  restoring: Map<string, Rec[]>;
  /** Records deleted with the root that a rule leaves deleted, with what hangs under them (R-SCH-59). */
  staying?: StayingRecord[];
  refusal?: Refusal;
}

/** Says whether a record deleted with its parent stays deleted when the parent comes back: the text that names it. */
type Stays = (entity: string, rec: Rec) => string | undefined;

function addTo(map: Map<string, Rec[]>, entity: string, rec: Rec): void {
  const list = map.get(entity);
  if (list) list.push(rec);
  else map.set(entity, [rec]);
}

/** The record and its descendants deleted under the SAME batch (R-DAT-40); what was deleted before stays deleted. */
function collect(host: ConstraintHost, entity: string, rec: Rec, batch: unknown, into: Map<string, Rec[]>, seen: Set<string>, stays?: Stays, staying?: StayingRecord[]): void {
  const key = `${entity}\u0000${rec.id}`;
  if (seen.has(key)) return;
  seen.add(key);
  const info = host.schema.info(entity);
  if (!info) return;
  // Never the record asked for (the first one collected): only what would come back with it.
  const label = seen.size > 1 ? stays?.(entity, rec) : undefined;
  if (label !== undefined) { staying?.push({ entity, id: rec.id, label }); return; }
  if (info.def.removal === 'soft') addTo(into, entity, rec);
  for (const link of info.children) {
    if (!link.cascade) continue;
    const childInfo = host.schema.info(link.entity);
    const childTable = host.tableOf(link.entity);
    if (!childInfo || !childTable) continue;
    for (const child of childTable.find(link.field, rec.id, { includeDeleted: true })) {
      if (childInfo.def.removal === 'soft') {
        if (isDeleted(child) && child._deletedBatch === batch) collect(host, link.entity, child, batch, into, seen, stays, staying);
      } else {
        collect(host, link.entity, child, batch, into, seen, stays, staying);
      }
    }
  }
}

/** The refusals of a restoration, in their order (R-DAT-41). */
function rootProblem(host: ConstraintHost, entity: string, info: EntityInfo, rec: Rec): Refusal | null {
  const item = itemName(info.def);
  for (const parent of parentStates(host, info, rec)) {
    const parentInfo = host.schema.info(parent.entity);
    const parentItem = parentInfo ? itemName(parentInfo.def) : parent.entity;
    if (!parent.rec) {
      return {
        code: 'PARENT_MISSING', entity, id: rec.id,
        message: `The ${parentItem} of this ${item} no longer exists.`,
        params: { item, parentItem, parent: parent.id },
      };
    }
    if (isDeleted(parent.rec)) {
      const parentTitle = parentInfo ? titleOf(parentInfo, parent.rec) : parent.id;
      return {
        code: 'PARENT_DELETED', entity, id: rec.id,
        message: `Its ${parentItem} ${parentTitle} is deleted: restore the ${parentItem} first.`,
        params: { item, parentItem, parentTitle, parent: parent.id },
      };
    }
  }
  for (const need of deletedNeeds(host, info, rec)) {
    return {
      code: 'REFERENCE_DELETED', entity, id: rec.id,
      message: `Its ${need.item} ${need.title} is deleted: restore the ${need.item} ${need.title} first.`,
      params: { item, parentItem: need.item, parentTitle: need.title, variant: entity },
    };
  }
  return null;
}

function cascadeProblem(host: RuleHost, restoring: Map<string, Rec[]>, root: Rec): Refusal | null {
  const coming = new Set<string>();
  for (const [entity, recs] of restoring) for (const rec of recs) coming.add(`${entity}\u0000${rec.id}`);
  for (const [entity, recs] of restoring) {
    const info = host.schema.info(entity)!;
    for (const rec of recs) {
      if (rec === root) continue;
      for (const parent of parentStates(host, info, rec)) {
        if (coming.has(`${parent.entity}\u0000${parent.id}`)) continue;
        if (parent.rec && !isDeleted(parent.rec)) continue;
        const parentInfo = host.schema.info(parent.entity);
        const parentItem = parentInfo ? itemName(parentInfo.def) : parent.entity;
        const parentTitle = parent.rec && parentInfo ? titleOf(parentInfo, parent.rec) : parent.id;
        const state = parent.rec ? 'is deleted' : 'no longer exists';
        return {
          code: parent.rec ? 'CASCADE_PARENT_DELETED' : 'CASCADE_PARENT_MISSING', entity, id: rec.id,
          message: `The ${itemName(info.def)} ${titleOf(info, rec)} comes back with it, and its ${parentItem} ` +
            `${parentTitle} ${state}: restore the ${parentItem} ${parentTitle} first.`,
          params: { item: itemName(info.def), title: titleOf(info, rec), parentItem, parentTitle },
        };
      }
      // What it needs without being its child (the part of a line) is deleted, and nothing brings it back here.
      for (const need of deletedNeeds(host, info, rec)) {
        return {
          code: 'CASCADE_REFERENCE_DELETED', entity, id: rec.id,
          message: `The ${itemName(info.def)} ${titleOf(info, rec)} comes back with it, and its ${need.item} ` +
            `${need.title} is deleted: restore the ${need.item} ${need.title} first.`,
          // The values of the record too: a pack names it its own way ("P1 / 123", R-DAT-41).
          params: { ...plainValues(host, info, rec), item: itemName(info.def), title: titleOf(info, rec), parentItem: need.item, parentTitle: need.title, variant: entity },
        };
      }
    }
  }
  return null;
}

function twinProblem(host: ConstraintHost, restoring: Map<string, Rec[]>): Refusal | null {
  for (const [entity, recs] of restoring) {
    const info = host.schema.info(entity)!;
    for (const rec of recs) {
      // Compared as it will be once alive again.
      const alive: Rec = { ...rec };
      delete alive._deletedOn;
      const found = livingTwin(host, info, alive);
      if (!found) continue;
      const item = itemName(info.def);
      return {
        code: 'LIVE_TWIN', entity, id: rec.id,
        message: `The ${item} ${titleOf(info, rec)} cannot come back: a living ${item} already holds its place. ` +
          'Delete that one first, or keep it.',
        // `variant`: a pack words the refusal by entity (R-DAT-41: "its activity already has a living task of that title").
        params: { item, title: titleOf(info, rec), twin: found.twin.id, rule: found.rule.name, variant: entity },
      };
    }
  }
  return null;
}

/** What restoring one deleted record brings back, or why it is refused. */
export function planRestore(host: RuleHost, entity: string, id: string): RestorePlan {
  const restoring = new Map<string, Rec[]>();
  const info = host.schema.info(entity);
  const rec = host.tableOf(entity)?.get(id);
  if (!info || !rec) {
    return { restoring, refusal: { code: 'NOT_FOUND', entity, id, message: 'This element no longer exists.' } };
  }
  if (!isDeleted(rec)) {
    return {
      restoring,
      refusal: {
        code: 'NOT_DELETED', entity, id,
        message: 'This element is not deleted any more: the list was out of date.',
      },
    };
  }
  let refusal = rootProblem(host, entity, info, rec);
  if (refusal) return { restoring, refusal };
  const staying: StayingRecord[] = [];
  const stays: Stays = (childEntity, child) => {
    const def = host.schema.info(childEntity)?.def;
    if (!def) return undefined;
    for (const rule of host.rulesFor(childEntity)) {
      const label = rule.staysDeleted?.({ entity: childEntity, def, rec: child, reader: host.reader });
      if (typeof label === 'string') return label;
    }
    return undefined;
  };
  collect(host, entity, rec, rec._deletedBatch, restoring, new Set(), stays, staying);
  refusal = cascadeProblem(host, restoring, rec) ?? twinProblem(host, restoring);
  if (refusal) return { restoring, staying, refusal };
  for (const [restoredEntity, recs] of restoring) {
    const restoredInfo = host.schema.info(restoredEntity)!;
    for (const restored of recs) {
      for (const rule of host.rulesFor(restoredEntity)) {
        const problem = rule.onRestore?.({
          entity: restoredEntity, def: restoredInfo.def, rec: restored, reader: host.reader, restoring,
        });
        if (problem) return { restoring, staying, refusal: problem };
      }
    }
  }
  return { restoring, staying };
}

/** The roots of a deletion batch: its records whose parents were not deleted with them. */
export function batchRoots(host: ConstraintHost, batchId: string): { entity: string; id: string }[] {
  const inBatch = new Set<string>();
  const members: { entity: string; info: EntityInfo; rec: Rec }[] = [];
  for (const def of host.schema.entities()) {
    if (def.removal !== 'soft') continue;
    const info = host.schema.info(def.key)!;
    for (const rec of host.tableOf(def.key)?.all({ includeDeleted: true }) ?? []) {
      if (isDeleted(rec) && rec._deletedBatch === batchId) {
        inBatch.add(`${def.key}\u0000${rec.id}`);
        members.push({ entity: def.key, info, rec });
      }
    }
  }
  return members
    .filter(({ info, rec }) => !parentStates(host, info, rec).some((p) => inBatch.has(`${p.entity}\u0000${p.id}`)))
    .map(({ entity, rec }) => ({ entity, id: rec.id }));
}
