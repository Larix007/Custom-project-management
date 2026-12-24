// The dependencies between the items of a breakdown, typed and shown by WBS
// code ("1.2; 3"): the codes are read against the tree, the links are stored
// by id. One rule says what a link may not do - an item waiting for itself,
// for the item that contains it or that it contains, or closing a loop - and
// serves the grid cell, a paste, the form, the drawer and an import alike
// (it also runs in the store rule of the feature).
import type { Reader } from '../model/reading';
import type { Rec, Result } from '../model/records';
import { ok, refused } from '../model/records';
import { clean } from '../util/text';
import type { WorkContext } from '../work/model';
import { isRecursive } from '../work/options';
import { outlineRefusal, type OutlineRefusal } from './messages';
import { nodeByCode, type Outline, type OutlineNode } from './tree';
import { splitCodes } from './wbs';

const MAX_WALK = 10000;

/**
 * The field that links an item to the items it waits for, when the pack links items to items (a
 * multi-reference to the item entity itself). A pack whose predecessors are types of a catalogue
 * has its own network rules (the work engine): undefined here.
 */
export function itemLinkField(ctx: WorkContext): string | undefined {
  const entity = ctx.options.item.entity;
  const fields = ctx.reader.entityDef(entity)?.fields ?? [];
  const links = (field: { kind: string; ref?: string }): boolean => field.kind === 'multiref' && field.ref === entity;
  const named = ctx.options.item.fields.predecessors;
  // The field the pack names, else the one field of an item that lists other items.
  if (named) return fields.some((field) => field.key === named && links(field)) ? named : undefined;
  return fields.find(links)?.key;
}

/** The ids a predecessors value holds, whatever its stored shape (a list, or a text of ids). */
export function linkedIds(value: unknown): string[] {
  const raw = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/[;,\s]+/) : [];
  const out: string[] = [];
  for (const part of raw) {
    const id = clean(part);
    if (id !== '' && !out.includes(id)) out.push(id);
  }
  return out;
}

function titleOf(ctx: WorkContext, rec: Rec | undefined, id: string): string {
  const field = ctx.options.item.fields.title;
  return (rec && field ? clean(rec[field]) : '') || id;
}

function ancestorsOf(reader: Reader, entity: string, parentField: string, id: string): Set<string> {
  const seen = new Set<string>();
  for (let current = clean(reader.table(entity).get(id)?.[parentField]); current !== '' && !seen.has(current);) {
    seen.add(current);
    current = clean(reader.table(entity).get(current)?.[parentField]);
  }
  return seen;
}

/**
 * What forbids an item to wait for these items: itself, an item that contains it or that it
 * contains (a summary and its own breakdown), or an item that already waits for it, directly or
 * through others (a loop). `item` holds at least its id; null when the links are sound.
 */
export function dependencyProblem(ctx: WorkContext, item: Pick<Rec, 'id'> & Record<string, unknown>, predecessors: readonly string[]): OutlineRefusal | null {
  const field = itemLinkField(ctx);
  if (!field) return null;
  const entity = ctx.options.item.entity;
  const table = ctx.reader.table(entity);
  const title = titleOf(ctx, table.get(item.id) ?? (item as Rec), item.id);
  const parentField = isRecursive(ctx.options) ? ctx.options.subItems!.fields.parent : undefined;
  const above = parentField ? ancestorsOf(ctx.reader, entity, parentField, item.id) : new Set<string>();
  // The parent being written may differ from the stored one.
  if (parentField && clean(item[parentField]) !== '') {
    above.clear();
    const parent = clean(item[parentField]);
    above.add(parent);
    for (const id of ancestorsOf(ctx.reader, entity, parentField, parent)) above.add(id);
  }
  for (const id of predecessors) {
    const other = table.get(id);
    const otherTitle = titleOf(ctx, other, id);
    if (id === item.id) return outlineRefusal('OUTLINE_DEP_SELF', { title }, { field });
    if (!other || ctx.reader.isHidden(entity, id)) return outlineRefusal('OUTLINE_DEP_UNKNOWN', { code: id }, { field });
    if (above.has(id) || (parentField && ancestorsOf(ctx.reader, entity, parentField, id).has(item.id))) {
      return outlineRefusal('OUTLINE_DEP_FAMILY', { title, other: otherTitle }, { field });
    }
    // A loop: walking back from the predecessor through what it waits for reaches the item.
    const seen = new Set<string>([id]);
    const queue = [id];
    for (let steps = 0; queue.length > 0 && steps < MAX_WALK; steps++) {
      const current = queue.shift()!;
      for (const next of linkedIds(table.get(current)?.[field])) {
        if (next === item.id) return outlineRefusal('OUTLINE_DEP_LOOP', { title, other: otherTitle }, { field });
        if (!seen.has(next)) { seen.add(next); queue.push(next); }
      }
    }
  }
  return null;
}

/** The predecessors of a row as its cell shows them: their WBS codes, in the order of the tree ("1.2; 3"). */
export function predecessorCodes(ctx: WorkContext, outline: Outline, node: OutlineNode): string {
  const field = itemLinkField(ctx);
  if (!field || node.kind !== 'item') return '';
  const ids = new Set(linkedIds(node.rec[field]));
  // A predecessor that is not in this tree (another project, a deleted row) is still named, by its id.
  const shown = outline.nodes.filter((other) => other.kind === 'item' && ids.has(other.id));
  const missing = [...ids].filter((id) => !shown.some((other) => other.id === id));
  return [...shown.map((other) => other.code), ...missing].join('; ');
}

/**
 * Reads what a user typed in the predecessors of a row: WBS codes (or record ids) separated by
 * semicolons, commas or blanks. Each must name an item of the tree, and the links must be sound.
 */
export function readPredecessors(ctx: WorkContext, outline: Outline, node: OutlineNode, typed: unknown): Result<string[]> {
  const field = itemLinkField(ctx);
  const item = (ctx.reader.entityDef(ctx.options.item.entity)?.label ?? 'item').toLowerCase();
  if (!field || node.kind !== 'item') return refused(outlineRefusal('OUTLINE_DEP_KIND', { other: node.title, code: node.code, item }));
  const ids: string[] = [];
  for (const code of splitCodes(typed)) {
    const other = nodeByCode(outline, code) ?? outline.nodes.find((candidate) => candidate.kind === 'item' && candidate.id === code);
    if (!other) return refused(outlineRefusal('OUTLINE_DEP_UNKNOWN', { code }, { field }));
    if (other.kind !== 'item') return refused(outlineRefusal('OUTLINE_DEP_KIND', { other: other.title, code: other.code, item }, { field }));
    if (!ids.includes(other.id)) ids.push(other.id);
  }
  const problem = dependencyProblem(ctx, node.rec, ids);
  return problem ? refused(problem) : ok(ids);
}

/** The rows a row waits for, in the order of the tree. */
export function predecessorsOf(ctx: WorkContext, outline: Outline, node: OutlineNode): OutlineNode[] {
  const field = itemLinkField(ctx);
  if (!field) return [];
  const ids = new Set(linkedIds(node.rec[field]));
  return outline.nodes.filter((other) => other.kind === 'item' && ids.has(other.id));
}

/** The rows that wait for a row, in the order of the tree. */
export function successorsOf(ctx: WorkContext, outline: Outline, node: OutlineNode): OutlineNode[] {
  const field = itemLinkField(ctx);
  if (!field) return [];
  return outline.nodes.filter((other) => other.kind === 'item' && other !== node && linkedIds(other.rec[field]).includes(node.id));
}
