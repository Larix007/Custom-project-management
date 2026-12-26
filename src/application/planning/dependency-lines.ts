// The Dependencies window beyond one item (F-SCH-34; port of the reading part
// of Sch_Dependencies.AddLinesView / AddLineView): the lines of the living
// projects with the number of their items ("Choose a line"), and one line
// with its items - type, code, status, due date, float, critical - and why
// its dates are not calculated when the calculation refuses it. Read only.
import { isDeleted } from '../../domain/data/deleted';
import { nodesOf, readDate, readLine, type PlanBook } from '../../domain/planning/reading';
import { floatText } from '../../domain/work/deps/links';
import { lineKey, lineLabel, lineOf, lineOwnLabel, rootIdOf, statusContext, typeName, typeOfItem, type LineRef } from '../../domain/work/model';
import { isClosed } from '../../domain/work/status';
import type { Rec } from '../../domain/model/records';
import { fromSerial } from '../../domain/util/dates';
import { textOf } from '../../domain/util/text';
import { bookOf, sayer, type PlanningServices } from './context';
import { dependencyNet, groupOf, refsOf, type DependencyNet } from './dependency-network';
import { criticalItems, itemFloats } from './floats';

export interface DependencyLineRow {
  projectId: string;
  /** The key of the line in its project. */
  key: string;
  /** The label of the project: its own line names nothing else. */
  project: string;
  label: string;
  /** The name of the line without the lines above it (the part of a PN Level). */
  own: string;
  /** True for the line of the project itself (its own steps). */
  root: boolean;
  /** The name of the level of the line ("PN Level"). */
  level: string;
  count: number;
}

const isoOf = (serial: number): string => fromSerial(serial) ?? '';

export interface DependencyActivity { id: string; label: string; code: string; status: string; due: string; float: string; critical: boolean }

export interface DependencyLineView extends DependencyLineRow {
  activities: DependencyActivity[];
  /** Why the dates of the line are not calculated; '' when they are. */
  problem: string;
  /** Why the line of the project is not calculated; '' when it is, and on the line of the project itself. */
  projectProblem: string;
}

function rowOf(book: PlanBook, projectId: string, ref: LineRef, count: number): DependencyLineRow {
  const ctx = book.ctx;
  const root = ctx.levels[0]!;
  return {
    projectId, key: lineKey(ref), project: lineLabel(ctx, { level: root, id: projectId }), label: lineLabel(ctx, ref), own: lineOwnLabel(ctx, ref),
    root: ref.level.key === root.key, level: ref.level.label, count,
  };
}

/** F-SCH-34 "Choose a line": the lines of every living project, its own first, each with the number of its items (a line without item is listed too). */
export function dependencyLines(services: PlanningServices): DependencyLineRow[] {
  const book = bookOf(services);
  const root = book?.ctx.levels[0];
  if (!book || !root) return [];
  const rows: DependencyLineRow[] = [];
  for (const project of book.ctx.reader.table(root.entity).all()) {
    if (isDeleted(project) || book.ctx.reader.isHidden(root.entity, project.id)) continue;
    const group = book.projects.get(project.id);
    for (const ref of refsOf(book, project.id)) rows.push(rowOf(book, project.id, ref, groupOf(group, ref)?.items.filter((rec) => !book.ctx.reader.isHidden(book.ctx.options.item.entity, rec.id)).length ?? 0));
  }
  return rows;
}

/** The line an item is shown in. */
export function lineKeyOfItem(services: PlanningServices, itemId: string): { projectId: string; key: string } | undefined {
  const book = bookOf(services);
  const item = book?.ctx.reader.table(book.ctx.options.item.entity).get(itemId);
  const ref = item && book ? lineOf(book.ctx, item) : undefined;
  const projectId = item && book ? rootIdOf(book.ctx, item) : '';
  return ref && projectId !== '' ? { projectId, key: lineKey(ref) } : undefined;
}

/** The line of a record of a level (the row of a schedule): its key in its project. */
export function lineKeyOfRecord(services: PlanningServices, entity: string, id: string): { projectId: string; key: string } | undefined {
  const book = bookOf(services);
  const root = book?.ctx.levels[0];
  if (!book || !root) return undefined;
  for (const project of book.ctx.reader.table(root.entity).all()) {
    const ref = refsOf(book, project.id).find((candidate) => candidate.level.entity === entity && candidate.id === id);
    if (ref) return { projectId: project.id, key: lineKey(ref) };
  }
  return undefined;
}

/** F-SCH-34: one line: its items in the order of the line, and what the calculation refuses of it. */
export function dependencyLine(services: PlanningServices, projectId: string, key: string): DependencyLineView | undefined {
  const book = bookOf(services);
  const rootLevel = book?.ctx.levels[0];
  if (!book || !rootLevel || !book.ctx.reader.table(rootLevel.entity).get(projectId) || book.ctx.reader.isHidden(rootLevel.entity, projectId)) return undefined;
  const ref = refsOf(book, projectId).find((candidate) => lineKey(candidate) === key);
  if (!ref) return undefined;
  const project = book.projects.get(projectId);
  const group = groupOf(project, ref);
  const ctx = book.ctx;
  const fields = ctx.options.item.fields;
  const status = statusContext(ctx);
  const say = sayer(services);
  const floats = itemFloats(services, projectId);
  const critical = criticalItems(services, projectId);
  const codeOf = (rec: Rec): string => {
    const type = typeOfItem(ctx, rec);
    return type && ctx.options.types && ctx.reader.entityDef(ctx.options.types.entity)?.idSpec?.kind === 'code' ? type.id : '';
  };
  const net = dependencyNet(book, projectId, ref);
  // The items of the line in the order of the catalogue, those of an unknown type last (Sch_DependencyRows.IndexLine).
  const nodeOf = (rec: Rec): number => { const node = net ? net.nodeOf(rec) : -1; return node < 0 ? Number.MAX_SAFE_INTEGER : node; };
  const items = (group?.items ?? []).filter((rec) => !ctx.reader.isHidden(ctx.options.item.entity, rec.id));
  if (net) items.sort((a, b) => nodeOf(a) - nodeOf(b));
  const activities = items.map((rec): DependencyActivity => {
    const closed = isClosed(status, fields.status ? rec[fields.status] : '');
    return {
      id: rec.id, label: typeName(ctx, typeOfItem(ctx, rec)) || (fields.title ? textOf(rec[fields.title]) : '') || rec.id, code: codeOf(rec),
      status: fields.status ? ctx.lists.label(ctx.options.statusList, textOf(rec[fields.status])) : '', due: isoOf(readDate(book, rec, closed)),
      float: closed ? '' : floatText(floats.has(rec.id), floats.get(rec.id) ?? 0), critical: !closed && critical.has(rec.id),
    };
  });
  // What the calculation refuses: the nodes of the project, this line, and the line of the project above it.
  const set = project ? nodesOf(book, project) : undefined;
  const ownProblem = project && group ? set?.problem ?? readLine(book, project, group).line.problem : null;
  const first = project?.lines[0];
  const upper = !project || !group || group.depth === 0 || !first ? null : readLine(book, project, first).line.problem;
  // R-SCH-125: said in the words of the window, "two open activities of the type X", "its links make a loop: A -> B".
  const reason = (line: DependencyNet['lines'][number] | undefined, message: string): string => {
    const problem = line?.problem;
    if (!problem || message === '') return message;
    return problem.kind === 'loop' ? services.i18n.t('planning.deps.reason.loop', { path: problem.path }) : services.i18n.t('planning.deps.reason.duplicate', { type: problem.type });
  };
  return { ...rowOf(book, projectId, ref, activities.length), activities, problem: reason(net?.lines[net.current], say(ownProblem)), projectProblem: reason(net?.lines[0], say(upper)) };
}
