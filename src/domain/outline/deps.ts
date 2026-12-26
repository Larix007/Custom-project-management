// The dependencies between the items of a breakdown, typed and shown by WBS
// code ("1.2; 3"): the codes are read against the tree, the links are stored
// by id. What a link may not do is the rule of the work items
// (work/deps/item-links), which the store runs on every write as well.
import type { Result } from '../model/records';
import { ok, refused } from '../model/records';
import type { WorkContext } from '../work/model';
import { dependencyProblem, itemLinkField, linkedIds } from '../work/deps/item-links';
import { outlineRefusal } from './messages';
import { nodeByCode, type Outline, type OutlineNode } from './tree';
import { splitCodes } from './wbs';

export { dependencyProblem, itemLinkField, linkedIds };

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
