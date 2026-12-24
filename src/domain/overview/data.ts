// What the overview of a project shows, computed from its records: the dates
// that matter with the days left, the progress step by step, the next gate,
// and the last gestures that touched the project. Pure: the widgets draw
// what these functions return.
import type { ListLookup, Reader } from '../model/reading';
import type { History, Rec } from '../model/records';
import type { EntityDef } from '../model/schema';
import { orderBySort, recordTitle, sortFieldOf } from '../records';
import { compareDates, diffDays, maxDate, minDate, parseDate, type IsoDate } from '../util/dates';
import { textOf } from '../util/text';
import { itemsOfLine, linesUnder, statusContext, typeOfItem, type LineRef, type WorkContext } from '../work/model';
import { isRecursive } from '../work/options';
import { isCancelled, isClosed, isDone } from '../work/status';
import type { GateSpec, OverviewOptions } from './options';

export interface KeyDate {
  key: string;
  /** The label of a field of the project, or the key of a computed date ("firstStart", "lastEnd", "nextDeadline"). */
  label: string;
  computed: boolean;
  date: IsoDate | null;
  /** Days from today to the date; negative when it is past; null without a date. */
  days: number | null;
}

/** Every work item of a project: those of the project itself and of the lines under it. */
export function projectItems(ctx: WorkContext, projectId: string): Rec[] {
  const root = ctx.levels[0];
  if (!root) return [];
  const lines: LineRef[] = [{ level: root, id: projectId }];
  for (const level of ctx.levels.slice(1)) for (const rec of linesUnder(ctx, level, projectId)) lines.push({ level, id: rec.id });
  return lines.flatMap((line) => itemsOfLine(ctx, line));
}

/** The dates of the project the pack names, then what its work says: first start, last end, next deadline. */
export function keyDates(ctx: WorkContext | undefined, reader: Reader, options: OverviewOptions, rootEntity: string, projectId: string, today: IsoDate): KeyDate[] {
  const def = reader.entityDef(rootEntity);
  const project = reader.table(rootEntity).get(projectId);
  const out: KeyDate[] = [];
  const push = (key: string, label: string, computed: boolean, date: IsoDate | null): void => {
    out.push({ key, label, computed, date, days: date ? diffDays(today, date) : null });
  };
  for (const spec of options.keyDates) {
    const field = def?.fields.find((candidate) => candidate.key === spec.field);
    if (field) push(field.key, spec.label ?? field.label, false, parseDate(project?.[field.key]));
  }
  if (ctx) {
    const fields = ctx.options.item.fields;
    const status = statusContext(ctx);
    const items = projectItems(ctx, projectId).filter((item) => !isCancelled(status, item[fields.status]));
    const ends = items.map((item) => parseDate(item[fields.end]));
    const starts = fields.start ? items.map((item) => parseDate(item[fields.start!])) : [];
    if (fields.start) push('firstStart', 'firstStart', true, minDate(...starts, ...(starts.some(Boolean) ? [] : ends)));
    push('lastEnd', 'lastEnd', true, maxDate(...ends));
    const open = items.filter((item) => !isClosed(status, item[fields.status])).map((item) => parseDate(item[fields.end])).filter((date): date is IsoDate => date !== null && compareDates(date, today) >= 0);
    push('nextDeadline', 'nextDeadline', true, minDate(...open));
  }
  return out;
}

export interface StepProgress {
  /** The id of the step; "" for the items of no step. */
  id: string;
  title: string;
  color?: string;
  /** Items that count: the cancelled ones aside. */
  total: number;
  done: number;
  late: number;
  /** 0..100; null when the step has no item. */
  percent: number | null;
}

/** The progress of a project step by step (its phases, its stages), in the order of the steps; then the items of no step. */
export function stepProgress(ctx: WorkContext, options: OverviewOptions, projectId: string, today: IsoDate): StepProgress[] {
  const fields = ctx.options.item.fields;
  const status = statusContext(ctx);
  const spec = options.steps;
  const stepDef = spec ? ctx.reader.entityDef(spec.entity) : undefined;
  const counts = new Map<string, { total: number; done: number; late: number }>();
  const items = projectItems(ctx, projectId);
  // Where tasks nest, a parent counts through its sub-tasks (the leaves), and a sub-task belongs to the step of its topmost parent.
  const parentField = isRecursive(ctx.options) ? fields.parent : undefined;
  const byId = new Map(items.map((item) => [item.id, item]));
  const parents = new Set(parentField ? items.map((item) => item[parentField]).filter((id): id is string => typeof id === 'string' && byId.has(id)) : []);
  const top = (item: Rec): Rec => {
    let current = item;
    for (let guard = 0; parentField && guard < 64; guard++) {
      const parent = byId.get(String(current[parentField] ?? ''));
      if (!parent) break;
      current = parent;
    }
    return current;
  };
  for (const item of items) {
    if (isCancelled(status, item[fields.status]) || parents.has(item.id)) continue;
    const holder = top(item);
    const raw = spec ? (spec.via === 'type' ? typeOfItem(ctx, holder)?.[spec.field] : holder[spec.field]) : '';
    const step = typeof raw === 'string' ? raw : '';
    const count = counts.get(step) ?? { total: 0, done: 0, late: 0 };
    count.total += 1;
    if (isDone(status, item[fields.status])) count.done += 1;
    const end = parseDate(item[fields.end]);
    if (end && compareDates(end, today) < 0 && !isClosed(status, item[fields.status])) count.late += 1;
    counts.set(step, count);
  }
  const line = (id: string, title: string, color: string | undefined): StepProgress => {
    const count = counts.get(id) ?? { total: 0, done: 0, late: 0 };
    return { id, title, color, ...count, percent: count.total > 0 ? Math.round((count.done / count.total) * 100) : null };
  };
  const out: StepProgress[] = [];
  if (spec && stepDef) {
    const links = !stepDef.parent ? [] : Array.isArray(stepDef.parent) ? stepDef.parent : [stepDef.parent];
    const container = links.find((link) => link.entity === ctx.levels[0]?.entity)?.field;
    const sort = sortFieldOf(stepDef)?.key ?? (ctx.options.stages?.entity === spec.entity ? ctx.options.stages.fields.sort : undefined);
    const colorField = stepDef.fields.find((field) => field.kind === 'color')?.key;
    const all = (container ? ctx.reader.table(spec.entity).find(container, projectId) : ctx.reader.table(spec.entity).all())
      .filter((rec) => !ctx.reader.isHidden(spec.entity, rec.id));
    // The steps of the project are all shown; those of a shared catalogue only when an item uses them.
    for (const rec of orderBySort(all, sort)) {
      if (!container && !counts.has(rec.id)) continue;
      out.push(line(rec.id, recordTitle(stepDef, rec), colorField ? textOf(rec[colorField]) || undefined : undefined));
    }
  }
  const known = new Set(out.map((step) => step.id));
  const rest = { total: 0, done: 0, late: 0 };
  for (const [id, count] of counts) if (!known.has(id)) { rest.total += count.total; rest.done += count.done; rest.late += count.late; }
  if (rest.total > 0 || out.length === 0) out.push({ id: '', title: '', ...rest, percent: rest.total > 0 ? Math.round((rest.done / rest.total) * 100) : null });
  return out;
}

export interface NextGate {
  id: string;
  title: string;
  date: IsoDate | null;
  days: number | null;
  status: unknown;
  /** The title of the step the gate closes, if it names one. */
  step: string;
  /** Gates of the project that are not decided yet, this one included. */
  remaining: number;
  total: number;
}

/** The first gate of the project that is not decided: the earliest by date, those without a date last. */
export function nextGate(reader: Reader, lists: ListLookup, spec: GateSpec, projectId: string, today: IsoDate): NextGate | null {
  const def = reader.entityDef(spec.entity);
  if (!def) return null;
  const list = spec.statusList ?? def.fields.find((field) => field.key === spec.status)?.list ?? '';
  const gates = reader.table(spec.entity).find(spec.project, projectId).filter((rec) => !reader.isHidden(spec.entity, rec.id));
  const open = gates.filter((rec) => !lists.hasRole(list, rec[spec.status], 'closed'));
  const first = open.map((rec, index) => ({ rec, index, date: parseDate(rec[spec.date]) }))
    .sort((a, b) => (a.date ?? '9999-12-31').localeCompare(b.date ?? '9999-12-31') || a.index - b.index)[0];
  if (!first) return gates.length > 0 ? { id: '', title: '', date: null, days: null, status: undefined, step: '', remaining: 0, total: gates.length } : null;
  const stepField = spec.step ? def.fields.find((field) => field.key === spec.step) : undefined;
  const stepDef = stepField?.ref ? reader.entityDef(stepField.ref) : undefined;
  const stepRec = stepDef && stepField ? reader.table(stepDef.key).get(textOf(first.rec[stepField.key])) : undefined;
  return {
    id: first.rec.id, title: recordTitle(def, first.rec), date: first.date, days: first.date ? diffDays(today, first.date) : null,
    status: first.rec[spec.status], step: stepDef && stepRec ? recordTitle(stepDef, stepRec) : '', remaining: open.length, total: gates.length,
  };
}

/** The project a record belongs to, following the links to its parents; undefined when it belongs to none. */
export function projectOfRecord(schema: (entity: string) => EntityDef | undefined, get: (entity: string, id: string) => Rec | undefined, rootEntity: string, entity: string, rec: Rec): string | undefined {
  let current: { entity: string; rec: Rec } | undefined = { entity, rec };
  for (let guard = 0; current && guard < 8; guard++) {
    if (current.entity === rootEntity) return current.rec.id;
    const def = schema(current.entity);
    const links = !def?.parent ? [] : Array.isArray(def.parent) ? def.parent : [def.parent];
    // The link to the project itself first; else the first parent that is named.
    const ordered = [...links.filter((link) => link.entity === rootEntity), ...links.filter((link) => link.entity !== rootEntity)];
    let next: { entity: string; rec: Rec } | undefined;
    for (const link of ordered) {
      const id = current.rec[link.field];
      if (typeof id !== 'string' || id === '') continue;
      if (link.entity === rootEntity) return id;
      const parent = get(link.entity, id);
      if (parent && !(link.entity === current.entity && parent.id === current.rec.id)) { next = { entity: link.entity, rec: parent }; break; }
    }
    current = next;
  }
  return undefined;
}

export interface ProjectGesture {
  id: string;
  label: string;
  by: string;
  at: string;
  /** Records of the project the gesture wrote. */
  records: number;
}

/** The last gestures still applied that wrote a record of the project, the most recent first; what the application wrote itself is left out. */
export function projectGestures(history: Pick<History, 'undo'>, belongs: (entity: string, rec: Rec) => boolean, limit = 8): ProjectGesture[] {
  const lines: ProjectGesture[] = [];
  for (let index = history.undo.length - 1; index >= 0 && lines.length < limit; index--) {
    const entry = history.undo[index]!;
    if (entry.gesture.system) continue;
    let records = 0;
    for (const change of entry.changes) {
      const rec = change.after ?? change.before;
      if (rec && belongs(change.entity, rec)) records += 1;
    }
    if (records > 0) lines.push({ id: entry.gesture.id ?? String(index), label: entry.gesture.label, by: entry.gesture.by ?? '', at: entry.gesture.at ?? '', records });
  }
  return lines;
}
