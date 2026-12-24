// Soft deletion: impact report, restore candidates and the ordered refusals
// of a restoration (R-DAT-35..41, R-APP-53..56).
import type { ImpactReport, Rec, Refusal, RestoreCandidate } from '../model/records';
import { textOf } from '../util/text';
import { livingTwin } from './constraints';
import type { Core } from './core';
import { itemName, type EntityInfo } from './schema-index';
import { isDeleted } from './table';
import { isEmptyValue } from './values';

/** How a record is named in a message: its title field, else its business key, else its id. */
export function titleOf(info: EntityInfo, rec: Rec): string {
  const fields = info.def.titleField ? [info.def.titleField] : info.def.businessKey ?? [];
  const title = fields.map((name) => textOf(rec[name])).filter((part) => part.length > 0).join(' / ');
  return title.length > 0 ? title : rec.id;
}

/** What deleting these records would mark and hide (confirmation with real counts). */
export function deleteImpact(core: Core, entity: string, ids: readonly string[]): ImpactReport {
  const report: ImpactReport = { counts: {}, hidden: {}, total: 0 };
  const seen = new Set<string>();
  const visit = (visitedEntity: string, rec: Rec, isRoot: boolean): void => {
    const key = `${visitedEntity}\u0000${rec.id}`;
    if (seen.has(key)) return;
    seen.add(key);
    const info = core.schema.info(visitedEntity);
    if (!info) return;
    if (info.def.removal === 'soft' || isRoot) {
      report.counts[visitedEntity] = (report.counts[visitedEntity] ?? 0) + 1;
      report.total += 1;
    } else {
      report.hidden[visitedEntity] = (report.hidden[visitedEntity] ?? 0) + 1;
    }
    for (const link of info.children) {
      if (!link.cascade) continue;
      const childTable = core.tableOf(link.entity);
      if (!childTable) continue;
      for (const child of childTable.find(link.field, rec.id)) visit(link.entity, child, false);
    }
  };
  const table = core.tableOf(entity);
  for (const id of ids) {
    const rec = table?.get(id);
    if (rec && !isDeleted(rec)) visit(entity, rec, true);
  }
  return report;
}

/** The parents of a record through its links, with what is wrong with each. */
function parentStates(core: Core, info: EntityInfo, rec: Rec): { entity: string; id: string; rec?: Rec }[] {
  const states: { entity: string; id: string; rec?: Rec }[] = [];
  for (const link of info.parents) {
    if (link.cascade === false) continue;
    const parentId = rec[link.field];
    if (typeof parentId !== 'string' || isEmptyValue(parentId)) continue;
    states.push({ entity: link.entity, id: parentId, rec: core.tableOf(link.entity)?.get(parentId) });
  }
  return states;
}

/** Deleted records whose parents are alive, the most recent deletion first (R-DAT-39, R-APP-53). */
export function restoreCandidates(core: Core): RestoreCandidate[] {
  const candidates: RestoreCandidate[] = [];
  for (const def of core.schema.entities()) {
    if (def.removal !== 'soft') continue;
    const info = core.schema.info(def.key)!;
    const table = core.tableOf(def.key);
    if (!table) continue;
    for (const rec of table.all({ includeDeleted: true })) {
      if (!isDeleted(rec)) continue;
      // A record deleted with its parent comes back with it; an orphan is not offered either.
      const blocked = parentStates(core, info, rec).some((parent) => !parent.rec || isDeleted(parent.rec));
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
  refusal?: Refusal;
}

function addTo(map: Map<string, Rec[]>, entity: string, rec: Rec): void {
  const list = map.get(entity);
  if (list) list.push(rec);
  else map.set(entity, [rec]);
}

/** The record and its descendants deleted under the SAME batch (R-DAT-40); what was deleted before stays deleted. */
function collect(core: Core, entity: string, rec: Rec, batch: unknown, into: Map<string, Rec[]>, seen: Set<string>): void {
  const key = `${entity}\u0000${rec.id}`;
  if (seen.has(key)) return;
  seen.add(key);
  const info = core.schema.info(entity);
  if (!info) return;
  if (info.def.removal === 'soft') addTo(into, entity, rec);
  for (const link of info.children) {
    if (!link.cascade) continue;
    const childInfo = core.schema.info(link.entity);
    const childTable = core.tableOf(link.entity);
    if (!childInfo || !childTable) continue;
    for (const child of childTable.find(link.field, rec.id, { includeDeleted: true })) {
      if (childInfo.def.removal === 'soft') {
        if (isDeleted(child) && child._deletedBatch === batch) collect(core, link.entity, child, batch, into, seen);
      } else {
        collect(core, link.entity, child, batch, into, seen);
      }
    }
  }
}

/** The refusals of a restoration, in their order (R-DAT-41). */
function rootProblem(core: Core, entity: string, info: EntityInfo, rec: Rec): Refusal | null {
  const item = itemName(info.def);
  for (const parent of parentStates(core, info, rec)) {
    const parentInfo = core.schema.info(parent.entity);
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
  return null;
}

function cascadeProblem(core: Core, restoring: Map<string, Rec[]>, root: Rec): Refusal | null {
  const coming = new Set<string>();
  for (const [entity, recs] of restoring) for (const rec of recs) coming.add(`${entity}\u0000${rec.id}`);
  for (const [entity, recs] of restoring) {
    const info = core.schema.info(entity)!;
    for (const rec of recs) {
      if (rec === root) continue;
      for (const parent of parentStates(core, info, rec)) {
        if (coming.has(`${parent.entity}\u0000${parent.id}`)) continue;
        if (parent.rec && !isDeleted(parent.rec)) continue;
        const parentInfo = core.schema.info(parent.entity);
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
    }
  }
  return null;
}

function twinProblem(core: Core, restoring: Map<string, Rec[]>): Refusal | null {
  for (const [entity, recs] of restoring) {
    const info = core.schema.info(entity)!;
    for (const rec of recs) {
      // Compared as it will be once alive again.
      const alive: Rec = { ...rec };
      delete alive._deletedOn;
      const found = livingTwin(core, info, alive);
      if (!found) continue;
      const item = itemName(info.def);
      return {
        code: 'LIVE_TWIN', entity, id: rec.id,
        message: `The ${item} ${titleOf(info, rec)} cannot come back: a living ${item} already holds its place. ` +
          'Delete that one first, or keep it.',
        params: { item, title: titleOf(info, rec), twin: found.twin.id, rule: found.rule.name },
      };
    }
  }
  return null;
}

/** What restoring one deleted record brings back, or why it is refused. */
export function planRestore(core: Core, entity: string, id: string): RestorePlan {
  const restoring = new Map<string, Rec[]>();
  const info = core.schema.info(entity);
  const rec = core.tableOf(entity)?.get(id);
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
  let refusal = rootProblem(core, entity, info, rec);
  if (refusal) return { restoring, refusal };
  collect(core, entity, rec, rec._deletedBatch, restoring, new Set());
  refusal = cascadeProblem(core, restoring, rec) ?? twinProblem(core, restoring);
  if (refusal) return { restoring, refusal };
  for (const [restoredEntity, recs] of restoring) {
    const restoredInfo = core.schema.info(restoredEntity)!;
    for (const restored of recs) {
      for (const rule of core.rulesFor(restoredEntity)) {
        const problem = rule.onRestore?.({
          entity: restoredEntity, def: restoredInfo.def, rec: restored, reader: core.reader, restoring,
        });
        if (problem) return { restoring, refusal: problem };
      }
    }
  }
  return { restoring };
}

/** The roots of a deletion batch: its records whose parents were not deleted with them. */
export function batchRoots(core: Core, batchId: string): { entity: string; id: string }[] {
  const inBatch = new Set<string>();
  const members: { entity: string; info: EntityInfo; rec: Rec }[] = [];
  for (const def of core.schema.entities()) {
    if (def.removal !== 'soft') continue;
    const info = core.schema.info(def.key)!;
    for (const rec of core.tableOf(def.key)?.all({ includeDeleted: true }) ?? []) {
      if (isDeleted(rec) && rec._deletedBatch === batchId) {
        inBatch.add(`${def.key}\u0000${rec.id}`);
        members.push({ entity: def.key, info, rec });
      }
    }
  }
  return members
    .filter(({ info, rec }) => !parentStates(core, info, rec).some((p) => inBatch.has(`${p.entity}\u0000${p.id}`)))
    .map(({ entity, rec }) => ({ entity, id: rec.id }));
}
