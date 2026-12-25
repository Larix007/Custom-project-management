// F-PLN-56 ("Show in Schedule"): where a work item - or one of its sub-items -
// stands in the matrices of the pack: the sheet whose rows are the lines of
// its level, the row of its line, the column of its type (the column of the
// sub-item when the sheet shows them).
import { clean } from '../../domain/util/text';
import { lineOf, rootIdOf } from '../../domain/work/model';
import { contextOf } from '../work/context';
import { matrixOptions, type MatrixServices } from './context';

export interface ScheduleTarget {
  projectId: string;
  /** The sheet of the pack that shows the item. */
  sheet: string;
  rowId: string;
  typeId: string;
  /** The title of the sub-item asked for: its own column in the mode that shows them. */
  subTitle?: string;
}

/** Undefined when the item is gone or deleted, has no type, or no sheet of the pack shows the lines of its level. */
export function scheduleTargetOf(services: MatrixServices, itemId: string, subId?: string): ScheduleTarget | undefined {
  const ctx = contextOf(services);
  const options = matrixOptions(services);
  if (!ctx || !options) return undefined;
  const { item: itemOptions, subItems } = ctx.options;
  const item = ctx.reader.table(itemOptions.entity).get(itemId);
  if (!item || ctx.reader.isHidden(itemOptions.entity, itemId)) return undefined;
  const line = lineOf(ctx, item);
  const typeId = itemOptions.fields.type ? clean(item[itemOptions.fields.type]) : '';
  const sheet = line ? options.sheets.find((candidate) => candidate.level.toUpperCase() === line.level.key.toUpperCase()) : undefined;
  if (!line || !sheet || typeId === '') return undefined;
  const sub = subId && subItems ? ctx.reader.table(subItems.entity).get(subId) : undefined;
  const subTitle = sub && subItems && !ctx.reader.isHidden(subItems.entity, sub.id) ? clean(sub[subItems.fields.title]) : '';
  return { projectId: rootIdOf(ctx, item), sheet: sheet.id, rowId: line.id, typeId, ...(subTitle !== '' ? { subTitle } : {}) };
}
