// The breakdown of a project as a tree: the project, the lines of the lower
// levels, the groups its items fall in (phases, stages), the items and their
// sub-items, each with its WBS code. Built from the options of the pack; no
// entity and no field is named here. The Tasks grid and the WBS diagram both
// read this one tree, so that a code means the same row on both.
// On the Tracker pack this is the hierarchy of its objects (R-MAN-01):
// project -> PN Level -> activity -> task, the stages grouping the activities.
import { isEmptyValue } from '../data/values';
import type { Rec } from '../model/records';
import { orderBySort, recordTitle, sortFieldOf } from '../records';
import { clean, textOf } from '../util/text';
import { itemsOfLine, linesUnder, subItemsOf, typeName, typeOfItem, typesInOrder, type LineRef, type WorkContext } from '../work/model';
import { isRecursive } from '../work/options';
import type { OutlineOptions } from './options';
import { codeKey, wbsCode } from './wbs';

export type NodeKind = 'root' | 'line' | 'group' | 'item' | 'subItem';

export interface OutlineNode {
  /** Unique in the tree: a group shown under two lines has two nodes. */
  key: string;
  kind: NodeKind;
  entity: string;
  id: string;
  rec: Rec;
  title: string;
  /** 0 for the children of the project; -1 for the project itself. */
  depth: number;
  parent: OutlineNode | null;
  children: OutlineNode[];
  /** The WBS code; empty for the project. */
  code: string;
  /** The line the node belongs to. */
  line: LineRef;
  /** The colour its group gives it, when the group entity has one. */
  color?: string;
}

export interface Outline {
  root: OutlineNode;
  /** Every node below the project, parents before their children, in display order. */
  nodes: OutlineNode[];
  byKey: Map<string, OutlineNode>;
}

const MAX_DEPTH = 64;

export const nodeKey = (kind: NodeKind, entity: string, id: string, under = ''): string => (kind === 'group' ? `group:${entity}:${id}@${under}` : `${kind}:${entity}:${id}`);

/** The key of the node of an item (or of a sub-item) of the pack, by record id. */
export function itemKey(ctx: WorkContext, entity: string, id: string): string {
  return nodeKey(entity === ctx.options.item.entity ? 'item' : 'subItem', entity, id);
}

const idOf = (value: unknown): string => (typeof value === 'string' ? value : '');

function titleOf(ctx: WorkContext, entity: string, rec: Rec): string {
  const def = ctx.reader.entityDef(entity);
  const fields = ctx.options.item.fields;
  if (entity === ctx.options.item.entity) {
    const own = fields.title ? clean(rec[fields.title]) : '';
    return own || typeName(ctx, typeOfItem(ctx, rec)) || rec.id;
  }
  return (def ? recordTitle(def, rec) : '') || rec.id;
}

/** The items of a line in display order: their manual order, else the order of their types, else as stored. */
function ordered(ctx: WorkContext, options: OutlineOptions, items: readonly Rec[]): Rec[] {
  if (options.fields.sort) return orderBySort(items, options.fields.sort);
  const typeField = ctx.options.item.fields.type;
  if (!typeField || !ctx.options.types) return items.slice();
  const rank = new Map(typesInOrder(ctx).map((type, index) => [type.id, index]));
  const at = (item: Rec): number => rank.get(idOf(item[typeField])) ?? Number.POSITIVE_INFINITY;
  return items.map((item, index) => ({ item, index })).sort((a, b) => at(a.item) - at(b.item) || a.index - b.index).map((entry) => entry.item);
}

/** The group an item falls in: the record its own field names, or the one its type names. */
export function groupIdOf(ctx: WorkContext, options: OutlineOptions, item: Rec): string {
  const group = options.group;
  if (!group) return '';
  return idOf(group.via === 'type' ? typeOfItem(ctx, item)?.[group.field] : item[group.field]);
}

/** The groups of a line, in their order: those of the project when the pack shows the empty ones, else those its items use. */
function groupsOf(ctx: WorkContext, options: OutlineOptions, line: LineRef, isRoot: boolean, used: ReadonlySet<string>): Rec[] {
  const group = options.group!;
  const def = ctx.reader.entityDef(group.entity);
  if (!def) return [];
  const sort = sortFieldOf(def)?.key ?? (ctx.options.stages?.entity === group.entity ? ctx.options.stages.fields.sort : undefined);
  const links = !def.parent ? [] : Array.isArray(def.parent) ? def.parent : [def.parent];
  const container = links.find((link) => link.entity === ctx.levels[0]?.entity)?.field;
  const table = ctx.reader.table(group.entity);
  const living = (rec: Rec): boolean => !ctx.reader.isHidden(group.entity, rec.id);
  const all = container ? (isRoot ? table.find(container, line.id).filter(living) : []) : table.all().filter(living);
  const shown = all.filter((rec) => used.has(rec.id) || (group.showEmpty && container !== undefined));
  // A group an item names and the project does not hold (another project's phase) is still shown: nothing is hidden.
  for (const id of used) if (!shown.some((rec) => rec.id === id)) { const rec = table.get(id); if (rec && living(rec)) shown.push(rec); }
  return orderBySort(shown, sort);
}

/** The breakdown of one project; undefined when the project does not exist. */
export function buildOutline(ctx: WorkContext, options: OutlineOptions, projectId: string): Outline | undefined {
  const rootLevel = ctx.levels[0];
  const project = rootLevel ? ctx.reader.table(rootLevel.entity).get(projectId) : undefined;
  if (!rootLevel || !project || ctx.reader.isHidden(rootLevel.entity, projectId)) return undefined;
  const rootLine: LineRef = { level: rootLevel, id: projectId };
  const root: OutlineNode = {
    key: nodeKey('root', rootLevel.entity, projectId), kind: 'root', entity: rootLevel.entity, id: projectId, rec: project,
    title: titleOf(ctx, rootLevel.entity, project), depth: -1, parent: null, children: [], code: '', line: rootLine,
  };
  const recursive = isRecursive(ctx.options);
  const sub = ctx.options.subItems;
  const parentField = recursive ? sub!.fields.parent : undefined;
  const groupDef = options.group ? ctx.reader.entityDef(options.group.entity) : undefined;
  const colorField = groupDef?.fields.find((field) => field.kind === 'color')?.key;

  const add = (parent: OutlineNode, kind: NodeKind, entity: string, rec: Rec, line: LineRef, color?: string): OutlineNode => {
    const node: OutlineNode = {
      key: nodeKey(kind, entity, rec.id, parent.key), kind, entity, id: rec.id, rec, title: titleOf(ctx, entity, rec),
      depth: parent.depth + 1, parent, children: [], code: '', line, color: color ?? parent.color,
    };
    parent.children.push(node);
    return node;
  };

  const addItem = (parent: OutlineNode, item: Rec, line: LineRef, guard: number): void => {
    const node = add(parent, 'item', ctx.options.item.entity, item, line);
    if (!sub || guard > MAX_DEPTH) return;
    const children = subItemsOf(ctx, item.id);
    if (recursive) for (const child of ordered(ctx, options, children)) addItem(node, child, line, guard + 1);
    else {
      const subSort = ctx.reader.entityDef(sub.entity);
      for (const child of orderBySort(children, subSort ? sortFieldOf(subSort)?.key : undefined)) add(node, 'subItem', sub.entity, child, line);
    }
  };

  const fillLine = (parent: OutlineNode, line: LineRef, isRoot: boolean): void => {
    const own = itemsOfLine(ctx, line).filter((item) => !parentField || isEmptyValue(item[parentField]) || !ctx.reader.table(ctx.options.item.entity).get(idOf(item[parentField])));
    const items = ordered(ctx, options, own);
    if (!options.group) {
      for (const item of items) addItem(parent, item, line, 0);
      return;
    }
    const groupOf = new Map(items.map((item) => [item.id, groupIdOf(ctx, options, item)]));
    const groups = groupsOf(ctx, options, line, isRoot, new Set([...groupOf.values()].filter((id) => id !== '')));
    const shown = new Set(groups.map((group) => group.id));
    for (const group of groups) {
      const node = add(parent, 'group', options.group.entity, group, line, colorField ? textOf(group[colorField]) || undefined : undefined);
      for (const item of items) if (groupOf.get(item.id) === group.id) addItem(node, item, line, 0);
    }
    // Items of no group (or of a group that no longer exists) come after the groups, directly under their line.
    for (const item of items) if (!shown.has(groupOf.get(item.id) ?? '')) addItem(parent, item, line, 0);
  };

  fillLine(root, rootLine, true);
  if (options.lines) {
    for (const level of ctx.levels.slice(1)) {
      const def = ctx.reader.entityDef(level.entity);
      const lines = orderBySort(linesUnder(ctx, level, projectId), def ? sortFieldOf(def)?.key : undefined);
      for (const rec of lines) {
        const line: LineRef = { level, id: rec.id };
        fillLine(add(root, 'line', level.entity, rec, line), line, false);
      }
    }
  }

  const def = ctx.reader.entityDef(rootLevel.entity);
  const projectKey = clean(project[def?.businessKey?.[0] ?? ''] ?? '') || project.id;
  const nodes: OutlineNode[] = [];
  const byKey = new Map<string, OutlineNode>([[root.key, root]]);
  // A tier that takes no number is passed through: the items under it go on with the numbers of its parent.
  const passed = (node: OutlineNode): boolean => !options.numberTiers && (node.kind === 'group' || node.kind === 'line');
  const number = (node: OutlineNode, path: readonly number[], next: { rank: number } = { rank: 0 }): void => {
    for (const child of node.children) {
      nodes.push(child);
      byKey.set(child.key, child);
      if (passed(child)) { number(child, path, next); continue; }
      const own = [...path, next.rank++];
      child.code = wbsCode(own, options.wbs, projectKey);
      number(child, own);
    }
  };
  number(root, []);
  return { root, nodes, byKey };
}

/** The node that carries a code typed by a user (case and blanks aside). */
export function nodeByCode(outline: Outline, code: string): OutlineNode | undefined {
  const wanted = codeKey(code);
  return wanted === '' ? undefined : outline.nodes.find((node) => codeKey(node.code) === wanted);
}

/** The node of a record, whatever its tier (a group shown under several lines: its first node). */
export function nodeOfRecord(outline: Outline, entity: string, id: string): OutlineNode | undefined {
  return outline.nodes.find((node) => node.entity === entity && node.id === id);
}

export function isAncestor(ancestor: OutlineNode, node: OutlineNode): boolean {
  for (let current = node.parent; current; current = current.parent) if (current === ancestor) return true;
  return false;
}

/** Every node under a node, parents first. */
export function descendantsOf(node: OutlineNode): OutlineNode[] {
  const out: OutlineNode[] = [];
  const visit = (current: OutlineNode): void => { for (const child of current.children) { out.push(child); visit(child); } };
  visit(node);
  return out;
}

/** The nodes shown when some are folded: the descendants of a collapsed node are left out. */
export function visibleNodes(outline: Outline, collapsed: ReadonlySet<string>): OutlineNode[] {
  if (collapsed.size === 0) return outline.nodes;
  const out: OutlineNode[] = [];
  const visit = (node: OutlineNode): void => {
    for (const child of node.children) {
      out.push(child);
      if (!collapsed.has(child.key)) visit(child);
    }
  };
  visit(outline.root);
  return out;
}

/** Among the nodes given, those that have no ancestor in the list, in display order: what a gesture on a selection moves. */
export function topMost(outline: Outline, keys: readonly string[]): OutlineNode[] {
  const wanted = new Set(keys);
  return outline.nodes.filter((node) => {
    if (!wanted.has(node.key)) return false;
    for (let current = node.parent; current; current = current.parent) if (wanted.has(current.key)) return false;
    return true;
  });
}
