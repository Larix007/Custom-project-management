// What the Dependencies window says of one work item (F-SCH-34, R-SCH-42,
// R-SCH-125; port of Sch_DependencyRows.LinkPreview and LinkLine): its
// heading - type, code, status, date, float, critical, and where its
// predecessors come from -, then what comes before it and what comes after
// it, on its line and on the lines of the other level, each with the source of
// the link, its date, its float and a note; the latest predecessor of an open
// item "drives the date", a type no item holds lets the dates pass through it.
// Read only. Float and critical come from the same CPM as the Gantt.
import { fromSerial } from '../../domain/util/dates';
import { readDate, type PlanBook } from '../../domain/planning/reading';
import { floatText, heading, latestPosition, sourceKey, type LinkSource } from '../../domain/work/deps/links';
import { effectivePredecessors } from '../../domain/work/deps/network';
import { itemLabel, itemsOfLine, lineKey, lineOf, lineOwnLabel, rootIdOf, statusContext, typeName, typeOfItem, type LineRef } from '../../domain/work/model';
import { isCancelled, isClosed } from '../../domain/work/status';
import type { Rec } from '../../domain/model/records';
import { textOf } from '../../domain/util/text';
import { bookOf, type PlanningServices } from './context';
import { dependencyNet, type DependencyNet, type NetLink } from './dependency-network';
import { criticalItems, itemFloats } from './floats';

/** The notes of a link (Sch_DependencyRows.LinkLine); the pack words them (`planning.deps.*` texts). */
export const DEP_NOTES = {
  latest: 'planning.deps.latest', completed: 'planning.deps.completed', cancelled: 'planning.deps.cancelled', cancelledPasses: 'planning.deps.cancelledPasses',
  inactive: 'planning.deps.inactive', inactivePasses: 'planning.deps.inactivePasses', notInLine: 'planning.deps.notInLine', nowhere: 'planning.deps.nowhere',
} as const;

export interface DependencyLink {
  /** `before`: the item waits for it; `after`: it waits for the item. */
  side: 'before' | 'after';
  /** The linked item; none when no line holds an item of the type. */
  id?: string;
  /** The type of the linked item (its name). */
  label: string;
  code: string;
  /** The key of the text that says where the link comes from. */
  sourceKey: string;
  due: string;
  float: string;
  critical: boolean;
  /** The line of the linked item, when it is not the line shown. */
  line?: { root: boolean; level: string; label: string };
  /** Keys of the notes of the link: a closed or a cancelled item, a type without item, the latest predecessor. */
  notes: string[];
}

export interface DependencyView {
  item: Rec;
  /** The item among all: its line, then its type. */
  label: string;
  /** The type of the item, as its heading names it. */
  type: string;
  code: string;
  status: string;
  due: string;
  /** R-SCH-125: "3 d"; empty for an item that is closed, not dated, or whose line is not calculated. */
  float: string;
  critical: boolean;
  /** The key of the sentence of the heading: where the predecessors come from, or that the dates ignore the item. */
  sentenceKey: string;
  links: DependencyLink[];
}

const SENTENCE = (source: LinkSource | 'items' | 'cancelled' | 'unknown'): string => `planning.deps.sentence.${source}`;

/** The dependencies of an item as the window shows them; undefined when the pack plans nothing or the item is gone. */
export function dependencyView(services: PlanningServices, itemId: string): DependencyView | undefined {
  const book = bookOf(services);
  const ctx = book?.ctx;
  const item = ctx?.reader.table(ctx.options.item.entity).get(itemId);
  if (!book || !ctx || !item || ctx.reader.isHidden(ctx.options.item.entity, itemId)) return undefined;
  const fields = ctx.options.item.fields;
  const status = statusContext(ctx);
  const projectId = rootIdOf(ctx, item);
  const floats = itemFloats(services, projectId || undefined);
  const critical = criticalItems(services, projectId || undefined);
  const line = lineOf(ctx, item);
  const net = line ? dependencyNet(book, projectId, line) : undefined;
  // The code of a type is its record id when the pack gives its types readable ids (R-SCH-07), else nothing.
  const coded = !!ctx.options.types && ctx.reader.entityDef(ctx.options.types.entity)?.idSpec?.kind === 'code';
  const closed = (rec: Rec): boolean => isClosed(status, fields.status ? rec[fields.status] : '');
  const cancelled = (rec: Rec): boolean => isCancelled(status, fields.status ? rec[fields.status] : '');
  const about = (rec: Rec): Pick<DependencyLink, 'label' | 'code' | 'due' | 'float' | 'critical'> => {
    const type = typeOfItem(ctx, rec);
    return {
      label: typeName(ctx, type) || (fields.title ? textOf(rec[fields.title]) : '') || rec.id, code: coded && type ? type.id : '',
      due: fromSerial(readDate(book, rec, closed(rec))) ?? '',
      float: closed(rec) ? '' : floatText(floats.has(rec.id), floats.get(rec.id) ?? 0), critical: !closed(rec) && critical.has(rec.id),
    };
  };
  const lineOfLink = (ref: LineRef | undefined): Pick<DependencyLink, 'line'> =>
    (ref && line && lineKey(ref) !== lineKey(line) ? { line: { root: ref.level.key === ctx.levels[0]!.key, level: ref.level.label, label: lineOwnLabel(ctx, ref) } } : {});

  const own = about(item);
  const head = {
    item, label: itemLabel(ctx, item), type: own.label, code: own.code, status: fields.status ? ctx.lists.label(ctx.options.statusList, textOf(item[fields.status])) : '',
    due: own.due, float: own.float, critical: own.critical,
  };
  if (!net) return { ...head, sentenceKey: SENTENCE(cancelled(item) ? 'cancelled' : 'items'), links: namedLinks(services, book, item, about, lineOfLink) };

  const node = net.nodeOf(item);
  const here = net.lines[net.current]!;
  const found = net.linksOf(item);
  // R-SCH-41: the latest predecessor drives the date of an open item of a line the dates accept.
  const drives = net.rank(item) === 3 && node >= 0 && net.set.active[node] === true && !here.problem;
  const latest = drives ? latestPosition(found.map((link) => link.date)) : -1;
  return {
    ...head, sentenceKey: SENTENCE(cancelled(item) ? 'cancelled' : node < 0 ? 'unknown' : here.net.sources[node]!),
    links: found.map((link, index): DependencyLink => {
      const facts = link.item ? about(link.item) : { label: net.set.names[link.node]!, code: coded ? net.set.ids[link.node]! : '', due: '', float: '', critical: false };
      return {
        side: link.side, ...(link.item ? { id: link.item.id } : {}), ...facts, sourceKey: sourceKey(link.source),
        ...(link.item ? lineOfLink(net.lines[link.line]!.ref) : {}), notes: notesOf(net, link, index === latest),
      };
    }),
  };
}

/** The notes of a link: what its item is, or that no item holds the type; then that it is the latest. */
function notesOf(net: DependencyNet, link: NetLink, latest: boolean): string[] {
  const rank = net.rank(link.item);
  const out: string[] = [];
  if (rank === 0) out.push(net.current === 0 ? DEP_NOTES.nowhere : DEP_NOTES.notInLine);
  // Ignored, unless the latest: the date of its predecessors passes through it.
  else if (rank === 1) out.push(latest ? DEP_NOTES.cancelledPasses : DEP_NOTES.cancelled);
  else if (rank === 2) out.push(DEP_NOTES.completed);
  else if (!net.set.active[link.node]) out.push(latest ? DEP_NOTES.inactivePasses : DEP_NOTES.inactive);
  if (latest) out.push(DEP_NOTES.latest);
  return out;
}

/** Without a catalogue of types: the items this one names, and those that name it. */
function namedLinks(
  services: PlanningServices, book: PlanBook, item: Rec, about: (rec: Rec) => Pick<DependencyLink, 'label' | 'code' | 'due' | 'float' | 'critical'>,
  lineOfLink: (ref: LineRef | undefined) => Pick<DependencyLink, 'line'>,
): DependencyLink[] {
  const { ctx } = book;
  const entity = ctx.options.item.entity;
  const field = ctx.options.item.fields.status;
  const status = statusContext(ctx);
  const linkOf = (side: 'before' | 'after', rec: Rec, source: LinkSource): DependencyLink => ({
    side, id: rec.id, ...about(rec), sourceKey: sourceKey(source), ...lineOfLink(lineOf(ctx, rec)),
    notes: isCancelled(status, field ? rec[field] : '') ? [DEP_NOTES.cancelled] : isClosed(status, field ? rec[field] : '') ? [DEP_NOTES.completed] : [],
  });
  const before = effectivePredecessors(ctx, item).flatMap((link) => (link.item ? [{ rec: link.item, link: linkOf('before', link.item, link.source) }] : []));
  if (!isClosed(status, field ? item[field] : '')) {
    const latest = latestPosition(before.map(({ rec }) => (isCancelled(status, field ? rec[field] : '') ? 0 : readDate(book, rec, isClosed(status, field ? rec[field] : '')))));
    if (latest >= 0) before[latest]!.link.notes.push(DEP_NOTES.latest);
  }
  const projectId = rootIdOf(ctx, item);
  const line = lineOf(ctx, item);
  const candidates = new Map((line ? itemsOfLine(ctx, line) : []).map((rec) => [rec.id, rec]));
  if (projectId) for (const rec of ctx.reader.table(entity).all()) if (!ctx.reader.isHidden(entity, rec.id) && rootIdOf(ctx, rec) === projectId) candidates.set(rec.id, rec);
  const after = [...candidates.values()].flatMap((rec) => {
    const link = rec.id === item.id ? undefined : effectivePredecessors(ctx, rec).find((candidate) => candidate.item?.id === item.id);
    return link ? [linkOf('after', rec, link.source)] : [];
  });
  return [...before.map(({ link }) => link), ...after];
}

type T = (key: string, params?: Record<string, unknown>) => string;

/** R-SCH-42: "Gate B Completion (GATE_B): OPEN, due 2027-04-27, float 3 d, critical. Its predecessors are those of its activity type." */
export function dependencyHeading(view: DependencyView, t: T, date: (iso: string) => string = (iso) => iso): string {
  const text = heading(
    { type: view.type, code: view.code, status: view.status, due: view.due === '' ? '' : date(view.due), float: view.float, critical: view.critical, sentence: t(view.sentenceKey) },
    { due: t('planning.deps.due'), float: t('planning.deps.float'), critical: t('planning.deps.critical') },
  );
  return view.links.length > 0 || view.sentenceKey === SENTENCE('unknown') ? text : `${text} ${t('planning.deps.noLink')}`;
}

/** The cell Note of a link: the line of its item, what it is, whether it is the latest. */
export function noteText(link: DependencyLink, t: T): string {
  const line = link.line ? (link.line.root ? t('planning.deps.projectLine') : t('planning.deps.lowerLine', { level: link.line.level, label: link.line.label })) : '';
  return [line, ...link.notes.map((note) => t(note))].filter((note) => note !== '').join('; ');
}

/** The window as text: the heading (Dom_Links.Heading), then one line per link. `t` words the sources and the notes. */
export function dependencyText(view: DependencyView, t: T): string {
  const line = (link: DependencyLink): string => {
    const parts = [link.code ? `${link.label} (${link.code})` : link.label, t(link.sourceKey)];
    if (link.due !== '') parts.push(`${t('planning.deps.due')} ${link.due}`);
    if (link.float !== '') parts.push(`${t('planning.deps.float')} ${link.float}`);
    if (link.critical) parts.push(t('planning.deps.critical'));
    const note = noteText(link, t);
    return `  ${parts.join(', ')}${note === '' ? '' : ` - ${note}`}`;
  };
  const before = view.links.filter((link) => link.side === 'before');
  const after = view.links.filter((link) => link.side === 'after');
  return [
    dependencyHeading(view, t),
    `${t('planning.deps.before')} (${before.length})`, ...(before.length === 0 ? [`  ${t('planning.deps.none')}`] : before.map(line)),
    `${t('planning.deps.after')} (${after.length})`, ...(after.length === 0 ? [`  ${t('planning.deps.none')}`] : after.map(line)),
  ].join('\n');
}
