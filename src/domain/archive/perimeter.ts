// The perimeter of a project archive (R-IMP-84): which tables leave with a
// project, in which order they are written and read back, and which rows of
// each belong to one project. The pack marks its tables (`archiveScope`);
// without any mark, everything that hangs under the project by `parent` links
// leaves with it.
import type { Rec } from '../model/records';
import type { Reader } from '../model/reading';
import type { EntityDef, FieldDef } from '../model/schema';

export const ARCHIVE_SCOPE = 'project';

function parentLinks(def: EntityDef): { entity: string; field: string }[] {
  return !def.parent ? [] : Array.isArray(def.parent) ? def.parent : [def.parent];
}

const refFields = (def: EntityDef): FieldDef[] => def.fields.filter((field) => (field.kind === 'ref' || field.kind === 'multiref') && field.ref);

/** The tables of the perimeter, parents first: a table comes after every table it names. */
export function archiveEntities(entities: readonly EntityDef[], projectEntity: string): EntityDef[] {
  const marked = entities.some((def) => def.archiveScope !== undefined);
  const inside = new Set<string>([projectEntity]);
  if (marked) {
    for (const def of entities) if (def.archiveScope === ARCHIVE_SCOPE) inside.add(def.key);
  } else {
    for (let grew = true; grew;) {
      grew = false;
      for (const def of entities) {
        // A table the pack keeps for itself (class `system`: the versions of a baseline, the decisions of a gate)
        // hangs under the project like the others: left behind, it would hold the project back (R-IMP-84).
        if (!inside.has(def.key) && !def.key.startsWith('_') && parentLinks(def).some((link) => inside.has(link.entity))) {
          inside.add(def.key);
          grew = true;
        }
      }
    }
  }
  const chosen = entities.filter((def) => inside.has(def.key));
  const order: EntityDef[] = [];
  const placed = new Set<string>();
  const place = (def: EntityDef, strict: boolean): boolean => {
    const needs = (strict ? refFields(def).map((field) => field.ref!) : parentLinks(def).map((link) => link.entity))
      .filter((key) => key !== def.key && inside.has(key));
    if (!needs.every((key) => placed.has(key))) return false;
    order.push(def);
    placed.add(def.key);
    return true;
  };
  const projectDef = chosen.find((def) => def.key === projectEntity);
  if (projectDef) { order.push(projectDef); placed.add(projectDef.key); }
  // Every link first; then, for tables that name each other, the parent links only; then as they come.
  for (const strict of [true, false]) {
    for (let moved = true; moved;) {
      moved = false;
      for (const def of chosen) if (!placed.has(def.key) && place(def, strict)) moved = true;
    }
  }
  for (const def of chosen) if (!placed.has(def.key)) order.push(def);
  return order;
}

/** The fields by which a row belongs to a project: its parent links and its links to the project. */
export function ownerFields(def: EntityDef, projectEntity: string, inside: ReadonlySet<string>): FieldDef[] {
  const parents = new Set(parentLinks(def).filter((link) => inside.has(link.entity)).map((link) => link.field));
  return def.fields.filter((field) => field.kind === 'ref' && field.ref !== undefined
    && (parents.has(field.key) || (field.ref === projectEntity && def.key !== projectEntity)));
}

export interface ProjectRows {
  def: EntityDef;
  rows: Rec[];
}

/**
 * R-IMP-84: every row of the perimeter that belongs to the project, deleted rows included,
 * table by table in the order of the archive. A row belongs when one of its owner links names
 * the project or a row already taken; a row whose link to the project names another one is left.
 */
export function projectRows(reader: Reader, order: readonly EntityDef[], projectEntity: string, projectId: string): ProjectRows[] {
  const inside = new Set(order.map((def) => def.key));
  const taken = new Map<string, Set<string>>(order.map((def) => [def.key, new Set<string>()]));
  taken.get(projectEntity)?.add(projectId);
  const result = new Map<string, Rec[]>();
  for (let grew = true; grew;) {
    grew = false;
    for (const def of order) {
      if (def.key === projectEntity) continue;
      const owners = ownerFields(def, projectEntity, inside);
      const mine = taken.get(def.key)!;
      for (const rec of reader.table(def.key).all({ includeDeleted: true })) {
        if (mine.has(rec.id)) continue;
        const direct = owners.filter((field) => field.ref === projectEntity).map((field) => rec[field.key]).filter((id) => typeof id === 'string' && id.length > 0);
        if (direct.length > 0 && !direct.includes(projectId)) continue;
        if (!owners.some((field) => { const id = rec[field.key]; return typeof id === 'string' && taken.get(field.ref!)?.has(id) === true; })) continue;
        mine.add(rec.id);
        result.set(def.key, [...(result.get(def.key) ?? []), rec]);
        grew = true;
      }
    }
  }
  const project = reader.table(projectEntity).get(projectId);
  return order.map((def) => ({ def, rows: def.key === projectEntity ? (project ? [project] : []) : (result.get(def.key) ?? []) }));
}

/**
 * The order in which the rows of one table leave: a row after the rows that name it
 * (a sub-task before its task), so that no link is left pointing at nothing.
 */
export function leavesFirst(def: EntityDef, rows: readonly Rec[]): Rec[] {
  const selfFields = def.fields.filter((field) => field.kind === 'ref' && field.ref === def.key).map((field) => field.key);
  if (selfFields.length === 0) return [...rows];
  const byId = new Map(rows.map((rec) => [rec.id, rec]));
  const depth = (rec: Rec, guard = 0): number => {
    if (guard > 50) return guard;
    let best = 0;
    for (const key of selfFields) {
      const parent = byId.get(String(rec[key] ?? ''));
      if (parent && parent !== rec) best = Math.max(best, 1 + depth(parent, guard + 1));
    }
    return best;
  };
  return [...rows].sort((a, b) => depth(b) - depth(a));
}
