// Read models of the work-management engine, for the views that come later:
// the lines of a project with their items by type, the effective values of an
// item, its state relative to an injectable "today", the progress of its
// sub-items and its effective predecessors. They read; they never write.
import type { Rec } from '../../domain/model/records';
import type { LevelDef } from '../../domain/model/schema';
import { isDeleted } from '../../domain/data/deleted';
import type { IsoDate } from '../../domain/util/dates';
import { clean } from '../../domain/util/text';
import { effectivePredecessors, lineNetwork, typeLabel, type EffectivePredecessor } from '../../domain/work/deps/network';
import { sourceKey } from '../../domain/work/deps/links';
import { defaultLeadOf, itemLabel, itemsOfLine, lineLabel, linesUnder, statusContext, typesInOrder, typeLevel, type LineRef, type WorkContext } from '../../domain/work/model';
import { daysLeft, timeState, type TimeState } from '../../domain/work/states';
import { nextDeadline, progressOf, type Progress } from '../../domain/work/subitems';
import { parseLeadTime } from '../../domain/work/dates';
import { contextOf, todayOf, type WorkServices } from './context';
import { shownStart } from './store-rules';

export interface ItemView {
  item: Rec;
  label: string;
  typeId: string;
  /** The start shown: stored for a closed item, end - lead time otherwise (R-SCH-24). */
  start: unknown;
  end: unknown;
  /** The lead time in force: the item's own, else the default of its type (R-SCH-28). */
  leadTime: number | null;
  ownLeadTime: boolean;
  state: TimeState;
  daysLeft: number | null;
  /** The next deadline among its open sub-items (R-SCH-95). */
  nextDeadline: IsoDate | null;
  progress: Progress;
}

export interface LineView {
  line: LineRef;
  level: LevelDef;
  record: Rec;
  label: string;
  /** The living items of the line, by type id (one per type when the pack says so); `others` holds the rest. */
  byType: Map<string, ItemView>;
  items: ItemView[];
  late: number;
  soon: number;
}

/** The effective values and states of one item (R-SCH-24, R-SCH-28, R-SCH-95, R-SCH-104). */
export function itemView(services: WorkServices, ctx: WorkContext, item: Rec): ItemView {
  const fields = ctx.options.item.fields;
  const today = todayOf(services, ctx);
  const own = fields.leadTime ? parseLeadTime(item[fields.leadTime], ctx.options.maxLeadTime) : null;
  return {
    item, label: itemLabel(ctx, item), typeId: fields.type ? clean(item[fields.type]) : '', start: shownStart(ctx, item), end: item[fields.end] ?? null,
    leadTime: own ?? parseLeadTime(defaultLeadOf(ctx, item), ctx.options.maxLeadTime), ownLeadTime: own !== null,
    state: timeState(statusContext(ctx), item[fields.status], item[fields.end], today, ctx.options.soonDays), daysLeft: daysLeft(item[fields.end], today),
    nextDeadline: ctx.options.subItems ? nextDeadline(ctx, item.id) : null, progress: progressOf(ctx, item.id),
  };
}

function lineView(services: WorkServices, ctx: WorkContext, line: LineRef, record: Rec): LineView {
  const fields = ctx.options.item.fields;
  const items = itemsOfLine(ctx, line).filter((item) => !fields.parent || clean(item[fields.parent]) === '').map((item) => itemView(services, ctx, item));
  const byType = new Map<string, ItemView>();
  for (const view of items) if (view.typeId !== '' && !byType.has(view.typeId)) byType.set(view.typeId, view);
  return {
    line, level: line.level, record, label: lineLabel(ctx, line), byType, items,
    late: items.filter((view) => view.state === 'late').length, soon: items.filter((view) => view.state === 'soon').length,
  };
}

/** R-SCH-78: the lines of a project, the project line first, each with its living items by type. */
export function projectLines(services: WorkServices, projectId: string): LineView[] {
  const ctx = contextOf(services);
  const root = ctx?.levels[0];
  const project = root ? ctx!.reader.table(root.entity).get(projectId) : undefined;
  if (!ctx || !root || !project || isDeleted(project)) return [];
  const out = [lineView(services, ctx, { level: root, id: project.id }, project)];
  for (const level of ctx.levels.slice(1)) for (const rec of linesUnder(ctx, level, projectId)) out.push(lineView(services, ctx, { level, id: rec.id }, rec));
  return out;
}

/** The types a line of this level shows as columns, in the order of the catalogue. */
export function typesOfLevel(services: WorkServices, levelKey: string): Rec[] {
  const ctx = contextOf(services);
  return ctx ? typesInOrder(ctx).filter((type) => (typeLevel(ctx, type) ?? ctx.levels[0])?.key === levelKey) : [];
}

export interface PredecessorView extends EffectivePredecessor { label: string; sourceKey: string }

/** R-SCH-39..41: the predecessors in force for an item, each with where the link comes from. */
export function predecessorsOf(services: WorkServices, itemId: string): PredecessorView[] {
  const ctx = contextOf(services);
  const item = ctx?.reader.table(ctx.options.item.entity).get(itemId);
  if (!ctx || !item) return [];
  return effectivePredecessors(ctx, item).map((link) => ({
    ...link, sourceKey: sourceKey(link.source), label: link.item ? itemLabel(ctx, link.item) : link.type ? typeLabel(ctx, link.type) : '',
  }));
}

/** The dependency network of a line, in topological order (null when a loop remains: R-SCH-07). */
export function lineOrder(services: WorkServices, line: LineRef): string[] | null {
  const ctx = contextOf(services);
  if (!ctx) return [];
  const network = lineNetwork(ctx, line);
  return network.order ? network.order.map((index) => network.codes[index]!) : null;
}
