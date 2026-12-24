// One grid, rows of several entities: the columns are those of the work item,
// and a row of another tier (a sub-item of a checklist, a phase, a line)
// answers the ones that mean something for it - its title, its status, its
// dates. This file says which field of a row a column is, and what the row
// shows: its own values, or those rolled up from its breakdown.
import type { Rec } from '../model/records';
import type { WorkContext } from '../work/model';
import type { OutlineOptions } from './options';
import type { NodeRollUp } from './rollup';
import type { OutlineNode } from './tree';

/** The id of the tree column when the work item has no title of its own (it is named by its type). */
export const NAME_COLUMN = '_name';
/** The id of the column that shows the WBS codes. */
export const CODE_COLUMN = '_wbs';
/** The id of the column where dependencies are typed by WBS code. */
export const LINKS_COLUMN = '_links';

/** The column the tree is drawn in: the title of the work item, else the synthetic name column. */
export const treeColumn = (ctx: WorkContext): string => ctx.options.item.fields.title ?? NAME_COLUMN;

/** The field of the record of a row that a column of the work item stands for; undefined when the column means nothing for the row. */
export function fieldFor(ctx: WorkContext, node: OutlineNode, column: string): string | undefined {
  const item = ctx.options.item.fields;
  if (node.kind === 'item') return column === NAME_COLUMN ? item.title : column;
  const isName = column === NAME_COLUMN || column === item.title;
  if (node.kind === 'subItem') {
    const sub = ctx.options.subItems?.fields;
    if (!sub) return undefined;
    if (isName) return sub.title;
    if (column === item.status) return sub.status;
    if (column === item.end) return sub.end;
    if (column === item.completedOn) return sub.completedOn;
    if (column === item.followUp) return sub.followUp;
    return undefined;
  }
  // A group, a line: only its name.
  return isName ? ctx.reader.entityDef(node.entity)?.titleField : undefined;
}

/**
 * The record a row shows under the columns of the work item: an item shows itself, with what its
 * breakdown computes in place of its own values; a row of another entity shows its values under
 * the columns that stand for them.
 */
export function displayRecord(ctx: WorkContext, options: OutlineOptions, node: OutlineNode, roll: NodeRollUp | undefined): Rec {
  const item = ctx.options.item.fields;
  const rolled: Record<string, unknown> = {};
  if (roll) {
    const record = node.kind === 'item';
    if (roll.computed.dates || !record) {
      if (item.start) rolled[item.start] = roll.start;
      rolled[item.end] = roll.end;
    }
    if (options.fields.effort && (roll.computed.effort || !record)) rolled[options.fields.effort] = roll.effort;
    if (options.fields.progress && (roll.computed.progress || !record)) rolled[options.fields.progress] = roll.progress;
  }
  if (node.kind === 'item') return { ...node.rec, ...rolled };
  const shown: Rec = { id: node.rec.id, _v: node.rec._v };
  if (node.kind === 'subItem') {
    for (const column of [item.status, item.end, item.completedOn, item.followUp]) {
      const field = column ? fieldFor(ctx, node, column) : undefined;
      if (column && field) shown[column] = node.rec[field];
    }
  } else Object.assign(shown, rolled);
  shown[treeColumn(ctx)] = node.title;
  return shown;
}

/** Whether a cell shows a value computed from the breakdown: it is not typed in. */
export function isComputedCell(ctx: WorkContext, options: OutlineOptions, node: OutlineNode, roll: NodeRollUp | undefined, column: string): boolean {
  const item = ctx.options.item.fields;
  const record = node.kind === 'item';
  if (column === item.end || (item.start !== undefined && column === item.start)) return record ? roll?.computed.dates === true : node.kind !== 'subItem';
  if (column === options.fields.effort) return record ? roll?.computed.effort === true : true;
  if (column === options.fields.progress) return record ? roll?.computed.progress === true : true;
  return false;
}
