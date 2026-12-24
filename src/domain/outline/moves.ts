// Restructuring the breakdown: indent (a row becomes the last child of the
// row above it at its level), outdent (it becomes the next sibling of its
// parent) and move (drop before, after or inside another row). Pure: each
// gesture returns the fields to write, record by record, or the refusal that
// says why it cannot be done. The parent, the group, the line and the order
// of an item are fields the pack names; nothing here knows them.
import type { Refusal, Result } from '../model/records';
import { ok, refused } from '../model/records';
import { sortFieldOf, SORT_STEP } from '../records';
import { sameValue } from '../data/values';
import type { WorkContext } from '../work/model';
import { isRecursive } from '../work/options';
import { outlineRefusal } from './messages';
import type { OutlineOptions } from './options';
import { descendantsOf, isAncestor, topMost, type Outline, type OutlineNode } from './tree';

export interface RecordPatch {
  entity: string;
  id: string;
  patch: Record<string, unknown>;
}

export type DropPosition = 'before' | 'after' | 'inside';

interface Placement {
  parent: OutlineNode;
  /** Position among the children of the parent once the moved nodes are taken out. */
  index: number;
}

const itemWord = (ctx: WorkContext, entity: string): string => (ctx.reader.entityDef(entity)?.labelPlural ?? 'items').toLowerCase();
const height = (node: OutlineNode): number => node.children.reduce((deepest, child) => Math.max(deepest, 1 + height(child)), 0);

/** The depth of an item among items only: groups and lines above it do not count. */
function itemDepth(node: OutlineNode): number {
  let depth = 0;
  for (let current = node.parent; current && current.kind === 'item'; current = current.parent) depth += 1;
  return depth;
}

/** The field that orders the children of a kind of node, if any. */
function orderField(ctx: WorkContext, options: OutlineOptions, node: OutlineNode): string | undefined {
  if (node.kind === 'item') return options.fields.sort;
  const def = ctx.reader.entityDef(node.entity);
  return def ? sortFieldOf(def)?.key : undefined;
}

/** What belonging to a parent means for the record of a moved node: its parent, its group, its line. */
function membership(ctx: WorkContext, options: OutlineOptions, node: OutlineNode, parent: OutlineNode): Result<Record<string, unknown>> {
  const sub = ctx.options.subItems;
  const recursive = isRecursive(ctx.options);
  const title = node.title;
  if (node.kind === 'subItem') {
    if (parent.kind !== 'item' || !sub) return refused(outlineRefusal('OUTLINE_NOT_MOVABLE', { title }));
    return ok({ [sub.fields.parent]: parent.id });
  }
  if (node.kind === 'group' || node.kind === 'line') {
    // A group or a line is only reordered among its siblings.
    return parent === node.parent ? ok({}) : refused(outlineRefusal('OUTLINE_NOT_MOVABLE', { title }));
  }
  const patch: Record<string, unknown> = {};
  if (parent.kind === 'item') {
    if (!recursive || !sub) return refused(outlineRefusal('OUTLINE_FLAT', { item: itemWord(ctx, node.entity) }));
    if (sub.maxDepth !== null && itemDepth(parent) + 1 + height(node) > sub.maxDepth) {
      return refused(outlineRefusal('OUTLINE_TOO_DEEP', { item: itemWord(ctx, node.entity), max: sub.maxDepth }));
    }
    patch[sub.fields.parent] = parent.id;
  } else if (recursive && sub) patch[sub.fields.parent] = null;
  if (parent.kind === 'subItem') return refused(outlineRefusal('OUTLINE_TARGET'));
  // The group: the one of the new parent chain; a group that comes from the type cannot be changed by a move.
  const group = options.group;
  let holder: OutlineNode | null = parent;
  while (holder && holder.kind === 'item') holder = holder.parent;
  if (group) {
    const groupId = holder?.kind === 'group' ? holder.id : null;
    if (group.via === 'field') patch[group.field] = groupId;
    else {
      let current: OutlineNode | null = node.parent;
      while (current && current.kind === 'item') current = current.parent;
      const from = current?.kind === 'group' ? current.id : null;
      if (from !== groupId) return refused(outlineRefusal('OUTLINE_GROUP_FIXED', { title, group: (ctx.reader.entityDef(group.entity)?.label ?? 'group').toLowerCase() }));
    }
  }
  // The line: every level names its container, the levels below the line of the new parent are emptied.
  const line = parent.line;
  if (line.level.key !== node.line.level.key || line.id !== node.line.id) {
    for (const level of ctx.levels) {
      if (!level.workItemField) continue;
      if (level.key === line.level.key) patch[level.workItemField] = line.id;
      else if (ctx.levels.indexOf(level) > ctx.levels.indexOf(line.level)) patch[level.workItemField] = null;
    }
  }
  return ok(patch);
}

/** Places nodes under a parent at a position: the patches of their records, of their descendants and of the order of their new siblings. */
function place(ctx: WorkContext, options: OutlineOptions, moved: readonly OutlineNode[], target: Placement): Result<RecordPatch[]> {
  const patches = new Map<string, RecordPatch>();
  const write = (node: OutlineNode, patch: Record<string, unknown>): void => {
    const changed = Object.fromEntries(Object.entries(patch).filter(([field, value]) => !sameValue(node.rec[field] ?? null, value)));
    if (Object.keys(changed).length === 0) return;
    const key = `${node.entity}:${node.id}`;
    patches.set(key, { entity: node.entity, id: node.id, patch: { ...patches.get(key)?.patch, ...changed } });
  };
  for (const node of moved) {
    if (node === target.parent || isAncestor(node, target.parent)) return refused(outlineRefusal('OUTLINE_INTO_SELF', { title: node.title }));
    const member = membership(ctx, options, node, target.parent);
    if (!member.ok) return member;
    write(node, member.value);
    // What a move changes of the group or of the line is true of everything under the item too.
    const sub = ctx.options.subItems;
    const inherited = Object.fromEntries(Object.entries(member.value).filter(([field]) => field !== sub?.fields.parent));
    if (node.kind === 'item' && Object.keys(inherited).length > 0) {
      for (const below of descendantsOf(node)) if (below.kind === 'item') write(below, inherited);
    }
  }
  const siblings = target.parent.children.filter((child) => !moved.includes(child));
  const kinds = new Set(moved.map((node) => node.kind));
  const sameKind = siblings.filter((child) => kinds.has(child.kind));
  const reordering = moved.every((node) => node.parent === target.parent);
  const field = moved[0] ? orderField(ctx, options, moved[0]) : undefined;
  if (!field) {
    // Without an order field a row only changes parent; asking for another rank among the same siblings cannot be kept.
    if (reordering) return refused(outlineRefusal('OUTLINE_NO_ORDER', { item: itemWord(ctx, moved[0]?.entity ?? '') }));
    return ok([...patches.values()]);
  }
  // The rank among the siblings of the same kind (groups stay before the items of their line).
  const before = siblings.slice(0, target.index).filter((child) => kinds.has(child.kind)).length;
  const next = [...sameKind.slice(0, before), ...moved, ...sameKind.slice(before)];
  next.forEach((node, position) => write(node, { [field]: (position + 1) * SORT_STEP }));
  return ok([...patches.values()]);
}

function movable(outline: Outline, keys: readonly string[]): Result<OutlineNode[]> {
  const nodes = topMost(outline, keys);
  return nodes.length > 0 ? ok(nodes) : refused(outlineRefusal('OUTLINE_NOTHING'));
}

/** Indent: each selected row becomes the last child of the nearest row above it, at its level, that is not moved itself. */
export function planIndent(ctx: WorkContext, options: OutlineOptions, outline: Outline, keys: readonly string[]): Result<RecordPatch[]> {
  const nodes = movable(outline, keys);
  if (!nodes.ok) return nodes;
  const all: RecordPatch[] = [];
  const byParent = new Map<OutlineNode, OutlineNode[]>();
  for (const node of nodes.value) {
    if (node.kind !== 'item') return refused(outlineRefusal('OUTLINE_NOT_MOVABLE', { title: node.title }));
    if (!isRecursive(ctx.options)) return refused(outlineRefusal('OUTLINE_FLAT', { item: itemWord(ctx, node.entity) }));
    const siblings = node.parent!.children;
    let above: OutlineNode | undefined;
    for (let at = siblings.indexOf(node) - 1; at >= 0 && !above; at--) if (!nodes.value.includes(siblings[at]!)) above = siblings[at];
    if (!above || above.kind !== 'item') return refused(outlineRefusal('OUTLINE_INDENT_FIRST', { title: node.title }));
    byParent.set(above, [...(byParent.get(above) ?? []), node]);
  }
  for (const [parent, moved] of byParent) {
    const placed = place(ctx, options, moved, { parent, index: parent.children.length });
    if (!placed.ok) return placed;
    all.push(...placed.value);
  }
  return ok(all);
}

/** Outdent: each selected row becomes the next sibling of its parent; the rows that followed it stay where they are. */
export function planOutdent(ctx: WorkContext, options: OutlineOptions, outline: Outline, keys: readonly string[]): Result<RecordPatch[]> {
  const nodes = movable(outline, keys);
  if (!nodes.ok) return nodes;
  const all: RecordPatch[] = [];
  const byParent = new Map<OutlineNode, OutlineNode[]>();
  for (const node of nodes.value) {
    if (node.kind !== 'item') return refused(outlineRefusal('OUTLINE_NOT_MOVABLE', { title: node.title }));
    if (!isRecursive(ctx.options)) return refused(outlineRefusal('OUTLINE_FLAT', { item: itemWord(ctx, node.entity) }));
    const parent = node.parent!;
    if (parent.kind !== 'item' || !parent.parent) return refused(outlineRefusal('OUTLINE_OUTDENT_TOP', { title: node.title }));
    byParent.set(parent, [...(byParent.get(parent) ?? []), node]);
  }
  for (const [parent, moved] of byParent) {
    const grand = parent.parent!;
    const placed = place(ctx, options, moved, { parent: grand, index: grand.children.indexOf(parent) + 1 });
    if (!placed.ok) return placed;
    all.push(...placed.value);
  }
  return ok(all);
}

/** Move: the selected rows are dropped before, after or inside another row (a drag, or "move up / down"). */
export function planMove(
  ctx: WorkContext, options: OutlineOptions, outline: Outline, keys: readonly string[], targetKey: string, position: DropPosition,
): Result<RecordPatch[]> {
  const nodes = movable(outline, keys);
  if (!nodes.ok) return nodes;
  const target = outline.byKey.get(targetKey);
  if (!target) return refused(outlineRefusal('OUTLINE_TARGET'));
  if (position !== 'inside' && target.kind === 'root') return refused(outlineRefusal('OUTLINE_TARGET'));
  const parent = position === 'inside' ? target : target.parent!;
  for (const node of nodes.value) if (node === target) return refused(outlineRefusal('OUTLINE_INTO_SELF', { title: node.title }));
  const rest = parent.children.filter((child) => !nodes.value.includes(child));
  const index = position === 'inside' ? rest.length : rest.indexOf(target) + (position === 'after' ? 1 : 0);
  return place(ctx, options, nodes.value, { parent, index: Math.max(0, index) });
}

/** One place up (-1) or down (+1) among the siblings of the same kind: the keyboard way of a drag. */
export function planStep(ctx: WorkContext, options: OutlineOptions, outline: Outline, key: string, delta: -1 | 1): Result<RecordPatch[]> {
  const node = outline.byKey.get(key);
  if (!node || !node.parent) return refused(outlineRefusal('OUTLINE_NOTHING'));
  const siblings = node.parent.children.filter((child) => child.kind === node.kind);
  const other = siblings[siblings.indexOf(node) + delta];
  if (!other) return ok([]);
  return planMove(ctx, options, outline, [key], other.key, delta < 0 ? 'before' : 'after');
}

/** Whether a refusal is one of the breakdown itself (the store may refuse a plan for its own reasons). */
export const isOutlineRefusal = (refusal: Refusal): boolean => refusal.code.startsWith('OUTLINE_');
