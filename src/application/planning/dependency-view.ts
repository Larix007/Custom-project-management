// What the Dependencies window says of one work item (F-SCH-34, R-SCH-125;
// port of the reading part of Sch_DependencyRows): its heading with its float
// and whether it is critical, the items it waits for and the items that wait
// for it, each with where the link comes from, its date, its float and a
// note - the latest predecessor of an open item "drives the date". Read
// only: the window changes nothing. Float and critical come from the same
// CPM as the Gantt; empty for an item that is closed, not dated, or on a
// line the calculation refuses.
import { floatText, heading, latestPosition, sourceKey } from '../../domain/work/deps/links';
import { effectivePredecessors } from '../../domain/work/deps/network';
import { itemLabel, itemsOfLine, lineOf, rootIdOf, statusContext, typeOfItem } from '../../domain/work/model';
import { isCancelled, isClosed } from '../../domain/work/status';
import type { Rec } from '../../domain/model/records';
import { parseDate, toDayNumber } from '../../domain/util/dates';
import { textOf } from '../../domain/util/text';
import { contextOf } from '../work/context';
import type { PlanningServices } from './context';
import { criticalItems, itemFloats } from './floats';

/** Sch_DependencyRows.NOTE_LATEST and the notes of a link; the pack words them (`planning.deps.*` texts). */
export const DEP_NOTES = { latest: 'planning.deps.latest', completed: 'planning.deps.completed', cancelled: 'planning.deps.cancelled' } as const;

export interface DependencyLink {
  /** `before`: the item waits for it; `after`: it waits for the item. */
  side: 'before' | 'after';
  id?: string;
  label: string;
  code: string;
  /** The key of the text that says where the link comes from. */
  sourceKey: string;
  due: string;
  float: string;
  critical: boolean;
  /** Keys of the notes of the link: the latest predecessor, a closed or a cancelled item. */
  notes: string[];
}

export interface DependencyView {
  item: Rec;
  label: string;
  code: string;
  status: string;
  due: string;
  /** R-SCH-125: "3 d"; empty for an item that is closed, not dated, or whose line is not calculated. */
  float: string;
  critical: boolean;
  links: DependencyLink[];
}

/** The dependencies of an item as the window shows them; undefined when the pack plans nothing or the item is gone. */
export function dependencyView(services: PlanningServices, itemId: string): DependencyView | undefined {
  const ctx = contextOf(services);
  const item = ctx?.reader.table(ctx.options.item.entity).get(itemId);
  if (!ctx || !item || ctx.reader.isHidden(ctx.options.item.entity, itemId)) return undefined;
  const fields = ctx.options.item.fields;
  const status = statusContext(ctx);
  const projectId = rootIdOf(ctx, item);
  const floats = itemFloats(services, projectId || undefined);
  const critical = criticalItems(services, projectId || undefined);
  const dueOf = (rec: Rec): string => textOf(rec[fields.end]);
  const codeOf = (rec: Rec | undefined): string => {
    // The code of a type is its record id when the pack gives its types readable ids (R-SCH-07), else nothing.
    const type = rec ? typeOfItem(ctx, rec) : undefined;
    return type && ctx.reader.entityDef(ctx.options.types!.entity)?.idSpec?.kind === 'code' ? type.id : '';
  };
  const statusOf = (rec: Rec): string => (fields.status ? ctx.lists.label(ctx.options.statusList, textOf(rec[fields.status])) : '');
  const floatOf = (rec: Rec): string => floatText(floats.has(rec.id), floats.get(rec.id) ?? 0);
  const open = (rec: Rec): boolean => !isClosed(status, fields.status ? rec[fields.status] : '');
  const notesOf = (rec: Rec | undefined): string[] => {
    if (!rec || !fields.status) return [];
    if (isCancelled(status, rec[fields.status])) return [DEP_NOTES.cancelled];
    return isClosed(status, rec[fields.status]) ? [DEP_NOTES.completed] : [];
  };
  const linkOf = (side: 'before' | 'after', rec: Rec | undefined, label: string, source: Parameters<typeof sourceKey>[0]): DependencyLink => ({
    side, id: rec?.id, label, code: codeOf(rec), sourceKey: sourceKey(source), due: rec ? dueOf(rec) : '', float: rec ? floatOf(rec) : '',
    critical: rec ? critical.has(rec.id) : false, notes: notesOf(rec),
  });

  const before = effectivePredecessors(ctx, item).map((link) => {
    const typeName = link.type && ctx.options.types ? textOf(link.type[ctx.options.types.fields.name]) : '';
    return linkOf('before', link.item, link.item ? itemLabel(ctx, link.item) : typeName, link.source);
  });
  // R-SCH-125: the latest predecessor is marked only for an open item of a line the calculation accepts (it has a float or a date).
  if (open(item) && (floats.has(item.id) || dueOf(item) !== '')) {
    const live = before.map((link) => {
      const rec = link.id ? ctx.reader.table(ctx.options.item.entity).get(link.id) : undefined;
      const date = rec && !isCancelled(status, fields.status ? rec[fields.status] : '') ? parseDate(dueOf(rec)) : null;
      return date ? toDayNumber(date) : null;
    });
    const latest = latestPosition(live);
    if (latest >= 0) before[latest]!.notes.unshift(DEP_NOTES.latest);
  }

  // The items that wait for this one: on its line, and on the lines under it for a step of an upper line.
  const line = lineOf(ctx, item);
  const candidates = new Map<string, Rec>();
  if (line) for (const rec of itemsOfLine(ctx, line)) candidates.set(rec.id, rec);
  if (projectId) {
    for (const rec of ctx.reader.table(ctx.options.item.entity).all()) {
      if (!candidates.has(rec.id) && !ctx.reader.isHidden(ctx.options.item.entity, rec.id) && rootIdOf(ctx, rec) === projectId) candidates.set(rec.id, rec);
    }
  }
  const after: DependencyLink[] = [];
  for (const rec of candidates.values()) {
    if (rec.id === item.id) continue;
    const link = effectivePredecessors(ctx, rec).find((candidate) => candidate.item?.id === item.id);
    if (link) after.push(linkOf('after', rec, itemLabel(ctx, rec), link.source));
  }

  return {
    item, label: itemLabel(ctx, item), code: codeOf(item), status: statusOf(item), due: dueOf(item),
    float: open(item) ? floatOf(item) : '', critical: open(item) && critical.has(item.id), links: [...before, ...after],
  };
}

/** The window as text: the heading (Dom_Links.Heading), then one line per link. `t` words the sources and the notes. */
export function dependencyText(view: DependencyView, t: (key: string) => string): string {
  const head = heading({ type: view.label, code: view.code, status: view.status, due: view.due, float: view.float, critical: view.critical, sentence: '' }).trimEnd();
  const line = (link: DependencyLink): string => {
    const parts = [link.code ? `${link.label} (${link.code})` : link.label, t(link.sourceKey)];
    if (link.due !== '') parts.push(`${t('planning.deps.due')} ${link.due}`);
    if (link.float !== '') parts.push(`${t('planning.deps.float')} ${link.float}`);
    if (link.critical) parts.push(t('planning.deps.critical'));
    return [`  ${parts.join(', ')}`, ...link.notes.map((note) => t(note))].join(' - ');
  };
  const before = view.links.filter((link) => link.side === 'before');
  const after = view.links.filter((link) => link.side === 'after');
  return [
    head,
    `${t('planning.deps.before')} (${before.length})`, ...(before.length === 0 ? [`  ${t('planning.deps.none')}`] : before.map(line)),
    `${t('planning.deps.after')} (${after.length})`, ...(after.length === 0 ? [`  ${t('planning.deps.none')}`] : after.map(line)),
  ].join('\n');
}
