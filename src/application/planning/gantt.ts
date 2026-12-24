// The queries the Gantt and the schedule views build on (R-PLN-41, R-PLN-42,
// R-PLN-50, R-PLN-51): per item its bar, its float and whether it is
// critical, the links that date it, and the bar of the baseline chosen for
// its project. The view decides what it draws; nothing here knows a screen.
import { baselineSpan, choiceOf, describeBar, withChoice, type BarKind, type BarState } from '../../domain/planning/gantt';
import { isCritical } from '../../domain/planning/floats';
import { labelOf, nodesOf, readLead, readLine, type PlanBook, type ProjectGroup } from '../../domain/planning/reading';
import { fromSerial, parseDate, toSerial, type IsoDate } from '../../domain/util/dates';
import { textOf } from '../../domain/util/text';
import { statusContext } from '../../domain/work/model';
import { isCancelled, isClosed, isDone } from '../../domain/work/status';
import type { Result } from '../../domain/model/records';
import { frozenDates } from './baselines';
import { bookOf, todaySerial, type PlanningServices } from './context';
import { floatsOfProject } from './floats';

export interface GanttBar {
  itemId: string;
  projectId: string;
  lineKey: string;
  line: string;
  /** The item is a step of the project itself. */
  upper: boolean;
  label: string;
  kind: BarKind;
  state: BarState;
  start: IsoDate | null;
  end: IsoDate | null;
  closed: boolean;
  /** Days of float; null when it cannot be read (closed, undated, a line that cannot be calculated). */
  float: number | null;
  critical: boolean;
  /** The bar of the baseline shown for the project, when the item is frozen in it. */
  baseline: { start: IsoDate; end: IsoDate } | null;
}

/** A link from an item to one it dates; `source` says where the predecessor stands: on the same line, on the line of the project, or on a line below. */
export interface GanttLink { from: string; to: string; source: 'line' | 'upper' | 'lower' }

export interface GanttData {
  bars: GanttBar[];
  links: GanttLink[];
  /** The baseline shown per project: its label, and whether it was altered outside the application. */
  baselines: { projectId: string; label: string; altered: boolean }[];
  /** The setting of the pack asks for the critical path (R-PLN-50). */
  criticalShown: boolean;
}

export interface GanttQuery { projectId?: string; showClosed?: boolean; links?: boolean }

const iso = (serial: number): IsoDate | null => (serial > 0 ? fromSerial(serial) : null);

function barsOfBook(services: PlanningServices, book: PlanBook, query: GanttQuery): GanttData {
  const { ctx, options } = book;
  const fields = ctx.options.item.fields;
  const status = statusContext(ctx);
  const today = todaySerial(services, book);
  const nearDays = options.gantt.nearDays ?? 14;
  const critical = options.gantt.criticalSetting ? textOf(services.settings.get(options.gantt.criticalSetting)).toUpperCase() : '';
  // An unknown value reads as shown (R-PLN-52): only the hiding value of the pack hides the critical path.
  const out: GanttData = { bars: [], links: [], baselines: [], criticalShown: critical !== (options.gantt.criticalHidden ?? 'HIDDEN').toUpperCase() };
  const choices = options.gantt.baselineSetting ? textOf(services.settings.get(options.gantt.baselineSetting)) : '';
  for (const project of book.projects.values()) {
    if (query.projectId !== undefined && project.id !== query.projectId) continue;
    const set = nodesOf(book, project);
    const floats = floatsOfProject(book, project);
    const chosen = choices === '' ? '' : choiceOf(choices, labelOf(book, project.lines[0]!)) || choiceOf(choices, project.id);
    const frozen = chosen === '' ? undefined : frozenDates(services, chosen);
    if (frozen) out.baselines.push({ projectId: project.id, label: frozen.label, altered: frozen.altered });
    project.lines.forEach((group, index) => {
      for (const item of group.items) {
        const closed = isClosed(status, item[fields.status]);
        if (closed && !query.showClosed) continue;
        const node = set.nodeOf.get((book.typed ? textOf(item[fields.type!]) : item.id).trim().toUpperCase());
        const end = parseDate((closed && fields.completedOn ? item[fields.completedOn] : undefined) ?? item[fields.end]) ?? parseDate(item[fields.end]);
        const lead = node === undefined ? null : readLead(book, set, item, node);
        const bar = describeBar({
          done: isDone(status, item[fields.status]), cancelled: isCancelled(status, item[fields.status]), end: end ? toSerial(end) : 0,
          lead: lead && !lead.fail ? lead.days : null, today, nearDays,
        }, book.calendar);
        const float = closed ? undefined : floats.get(item.id);
        const frozenDay = frozen?.dates.get(item.id);
        const span = frozenDay ? baselineSpan(toSerial(frozenDay), bar.kind !== 'none', bar.start, bar.end) : null;
        out.bars.push({
          itemId: item.id, projectId: project.id, lineKey: group.key, line: labelOf(book, group), upper: index === 0,
          label: node !== undefined ? set.names[node]! : (fields.title ? textOf(item[fields.title]) : '') || item.id,
          kind: bar.kind, state: bar.state, start: iso(bar.start), end: iso(bar.end), closed, float: float ?? null,
          critical: float !== undefined && isCritical(true, float, options.criticalFloat),
          baseline: span ? { start: fromSerial(span.start)!, end: fromSerial(span.end)! } : null,
        });
      }
    });
    if (query.links) addLinks(book, project, out.links);
  }
  return out;
}

/**
 * The links that date the items of a project (R-PLN-01, R-PLN-02, R-PLN-12): each item to the item
 * that stands for each of its predecessors - on its own line, else on the line of the project; a step
 * of the project waits for that item on every line below.
 */
function addLinks(book: PlanBook, project: ProjectGroup, links: GanttLink[]): void {
  const set = nodesOf(book, project);
  if (set.problem) return;
  const reads = project.lines.map((group) => readLine(book, project, group));
  reads.forEach((read, index) => {
    const net = set.nets[read.line.net];
    if (!net || read.line.problem) return;
    read.rows.forEach((item, node) => {
      if (!item) return;
      for (const before of net.preds[node] ?? []) {
        const own = read.rows[before];
        const sources = own ? [own] : index > 0 ? [reads[0]!.rows[before]] : reads.slice(1).map((other) => other.rows[before]);
        for (const source of sources) if (source && source.id !== item.id) links.push({ from: source.id, to: item.id, source: own ? 'line' : index > 0 ? 'upper' : 'lower' });
      }
    });
  });
}

/** The bars of a project (or of every project), with floats, critical flags, baseline bars and, when asked, links. */
export function ganttData(services: PlanningServices, query: GanttQuery = {}): GanttData {
  const book = bookOf(services);
  return book ? barsOfBook(services, book, query) : { bars: [], links: [], baselines: [], criticalShown: false };
}

/** R-PLN-51: chooses the baseline the Gantt shows for a project ("" = none); one choice per project, kept in the setting of the pack. */
export function chooseGanttBaseline(services: PlanningServices, projectId: string, baselineId: string): Result<void> {
  const book = bookOf(services);
  const key = book?.options.gantt.baselineSetting;
  if (!book || !key) return { ok: true, value: undefined };
  const root = book.projects.get(projectId)?.lines[0];
  const label = root ? labelOf(book, root) : projectId;
  return services.settings.set(key, withChoice(textOf(services.settings.get(key)), label, baselineId));
}
