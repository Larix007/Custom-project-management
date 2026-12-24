// The Gantt chart of a scope (one project or all of them), read now: the rows
// (R-PLN-43..45, R-PLN-48), the marks of milestones (R-PLN-49), the critical
// path (R-PLN-50), the baselines (R-PLN-51), the links, the information line
// and the legend (R-PLN-53). Built on the bars of the planning; nothing here
// knows a screen, and nothing is kept: the chart is rebuilt when the workspace
// changes (F-PLN-24: no Refresh).
import { gateMarkers, requiredCodes, templateMarkers, type DatedGate, type Marker, type MilestoneDef, type ScopeItem } from '../../domain/gantt/markers';
import type { GanttOptions } from '../../domain/gantt/options';
import { buildRows, type GanttRow, type ItemSource, type LevelFlags, type Span, type StageSource, type SubSource } from '../../domain/gantt/rows';
import type { SceneLink } from '../../domain/gantt/scene';
import { colorOr, stageLabel } from '../../domain/gantt/spans';
import { baselineNote, infoLine, legendText } from '../../domain/gantt/texts';
import { effective } from '../../domain/data/effective';
import type { Scale } from '../../domain/gantt/axis';
import type { Rec } from '../../domain/model/records';
import { choiceOf, describeBar } from '../../domain/planning/gantt';
import { nodesOf } from '../../domain/planning/reading';
import { parseDate, toSerial, type IsoDate } from '../../domain/util/dates';
import { parseNumber } from '../../domain/util/numbers';
import { textOf } from '../../domain/util/text';
import { lineLabel, statusContext, subItemsOf, typesInOrder, type WorkContext } from '../../domain/work/model';
import { isCancelled, isClosed, isDone } from '../../domain/work/status';
import { bookOf, planningOptions, sayer } from '../planning/context';
import { ganttData } from '../planning/gantt';
import { contextOf, todayOf } from '../work/context';
import { ganttOptions, sayOf, type GanttServices } from './context';

export interface StageView extends StageSource { id: string }

export interface GanttModel {
  options: GanttOptions;
  rows: GanttRow[];
  markers: Map<string, Marker[]>;
  links: SceneLink[];
  stages: StageView[];
  /** The stages a drawn row colours, "(no stage)" last (R-PLN-45). */
  legend: { rank: number; name: string; color: string }[];
  count: number;
  undated: number;
  extent: Span | null;
  today: number;
  nearDays: number;
  baselines: { projectId: string; project: string; label: string; altered: boolean }[];
  baselineNote: string;
  criticalWarning: string;
  showsCritical: boolean;
  showsMarkers: boolean;
  scopeLabel: string;
  /** The levels this pack can draw: one level only has no line rows, no stage has no stage rows, and so on. */
  available: LevelFlags;
  /** How each project of the chart is named. */
  projectLabels: Map<string, string>;
  /** A baseline is chosen for a project and was altered or no longer exists: the note is a warning. */
  baselineWarning: boolean;
  legendText: string;
  itemEntity: string;
  subEntity: string;
  rootEntity: string;
  /** Says the information line for a scale (R-PLN-53). */
  info(scale: Scale): string;
}

export interface GanttQuery { projectId?: string; levels: LevelFlags; showClosed: boolean; critical: boolean; links: boolean }

const serial = (value: unknown): number => {
  const date = parseDate(value);
  return date ? toSerial(date) : 0;
};
const yes = (value: unknown): boolean => value === true || /^(yes|true|1)$/i.test(textOf(value));
/** The codes of a field that lists types: a list of references, or a text joined by ";". */
const codesOf = (value: unknown): string[] => (Array.isArray(value) ? value.map((entry) => textOf(entry).trim()).filter((entry) => entry !== '') : requiredCodes(textOf(value)));
const none = (id: string): boolean => id === '' || /^\(?none\)?$/i.test(id);

/** How a project is named: the fields the pack lists ("number - name"), else the label of its line. */
export function projectLabel(ctx: WorkContext, options: GanttOptions, projectId: string): string {
  const root = ctx.levels[0];
  const rec = root ? ctx.reader.table(root.entity).get(projectId) : undefined;
  const parts = rec ? options.rootName.map((field) => textOf(rec[field]).trim()).filter((part) => part !== '') : [];
  return parts.length > 0 ? parts.join(' - ') : root ? lineLabel(ctx, { level: root, id: projectId }) : projectId;
}

/** R-PLN-45, C-PLN-38: the stages in order (sort value, blank last, stable), ranked from 1, each with its colour. */
export function stagesOf(ctx: WorkContext, options: GanttOptions): StageView[] {
  const source = options.stages ?? ctx.options.stages;
  if (!source) return [];
  const { fields } = source;
  const recs = ctx.reader.table(source.entity).all().filter((rec) => !ctx.reader.isHidden(source.entity, rec.id));
  const key = (rec: Rec): number => (fields.sort ? parseNumber(rec[fields.sort]) ?? 1e15 : 1e15);
  return recs.map((rec, index) => ({ rec, index })).sort((a, b) => key(a.rec) - key(b.rec) || a.index - b.index).map(({ rec }, index) => {
    const palette = options.stagePalette.length > 0 ? options.stagePalette[index % options.stagePalette.length]! : options.colors.stageFallback;
    return {
      id: rec.id, rank: index + 1, name: textOf(rec[fields.name]) || rec.id, color: colorOr(fields.color ? rec[fields.color] : undefined, palette),
      lowerLevels: fields.lowerLevels ? yes(rec[fields.lowerLevels]) : true,
    };
  });
}

function ownLineLabel(ctx: WorkContext, lineKey: string, fallback: string): string {
  const at = lineKey.indexOf(':');
  const level = ctx.levels.find((candidate) => candidate.key === lineKey.slice(0, at));
  const rec = level ? ctx.reader.table(level.entity).get(lineKey.slice(at + 1)) : undefined;
  if (!level || !rec) return fallback;
  const def = ctx.reader.entityDef(level.entity);
  const field = ctx.options.lineLabels?.[level.key] ?? def?.titleField ?? def?.businessKey?.[0];
  return (field ? textOf(effective(ctx.reader, ctx.settings, level.entity, rec, field)) : '') || fallback;
}

function markersOf(services: GanttServices, ctx: WorkContext, options: GanttOptions, rows: readonly GanttRow[], projectId: string | undefined, today: number): Map<string, Marker[]> {
  const out = new Map<string, Marker[]>();
  const put = (rowId: string, marks: Marker[]): void => { if (marks.length > 0) out.set(rowId, marks); };
  const gates = options.markers.gates;
  const drawn = rows.filter((row) => row.level === 'root' || row.level === 'line');
  if (gates) {
    const closedRoles = gates.closedRoles ?? ['done', 'cancelled'];
    for (const row of drawn.filter((candidate) => candidate.level === 'root')) {
      const dated: DatedGate[] = ctx.reader.table(gates.entity).find(gates.fields.project, row.projectId).filter((rec) => !ctx.reader.isHidden(gates.entity, rec.id)).map((rec) => ({
        id: rec.id, name: textOf(rec[gates.fields.name]) || rec.id, day: serial(rec[gates.fields.date]),
        closed: gates.fields.status !== undefined && gates.statusList !== undefined && closedRoles.some((role) => services.lists.hasRole(gates.statusList!, rec[gates.fields.status!], role)),
      }));
      put(row.id, gateMarkers(row.id, dated, today, options.markers.soonDays));
    }
  }
  const milestones = ctx.options.milestones;
  const fields = ctx.options.item.fields;
  const root = ctx.levels[0];
  if (!milestones?.templates || !milestones.fields.template || !milestones.fields.closingType || !fields.type || !root || drawn.length === 0) return out;
  // R-PLN-49: every item of the scope counts, closed or not, shown or not.
  const status = statusContext(ctx);
  const scopes = new Map<string, ScopeItem[]>();
  const entity = ctx.options.item.entity;
  for (const bar of ganttData(services, { projectId, showClosed: true }).bars) {
    const rec = ctx.reader.table(entity).get(bar.itemId);
    if (!rec) continue;
    const key = bar.upper ? `p:${bar.projectId}` : `l:${bar.lineKey}`;
    const closed = isClosed(status, rec[fields.status]);
    const end = (closed && fields.completedOn ? serial(rec[fields.completedOn]) : 0) || serial(rec[fields.end]);
    scopes.set(key, [...(scopes.get(key) ?? []), { type: textOf(rec[fields.type]), closed, end }]);
  }
  const known = new Set(typesInOrder(ctx).map((type) => type.id.trim().toUpperCase()));
  const byTemplate = new Map<string, MilestoneDef[]>();
  for (const rec of ctx.reader.table(milestones.entity).all()) {
    if (ctx.reader.isHidden(milestones.entity, rec.id)) continue;
    const template = textOf(rec[milestones.fields.template]).trim().toUpperCase();
    if (template === '') continue;
    const level = milestones.fields.level ? textOf(rec[milestones.fields.level]).trim().toUpperCase() : '';
    byTemplate.set(template, [...(byTemplate.get(template) ?? []), {
      id: rec.id, name: textOf(rec[milestones.fields.name]) || rec.id, atRoot: level === root.key.toUpperCase(),
      closingType: textOf(rec[milestones.fields.closingType]), required: codesOf(milestones.fields.requiredTypes ? rec[milestones.fields.requiredTypes] : undefined),
    }]);
  }
  for (const row of drawn) {
    const project = ctx.reader.table(root.entity).get(row.projectId);
    const template = textOf(project?.[milestones.templates.projectField]).trim().toUpperCase();
    if (none(template) || !byTemplate.has(template)) continue;
    put(row.id, [...(out.get(row.id) ?? []), ...templateMarkers(row.id, row.level === 'root', byTemplate.get(template)!, scopes.get(row.id) ?? [], known, today, options.markers.soonDays)]);
  }
  return out;
}

const EMPTY_LEVELS: LevelFlags = { root: true, line: true, item: true, stages: false, markers: false, subItems: false };

/** The chart of a scope. Without work items in the pack: an empty chart. */
export function buildGantt(services: GanttServices, query: GanttQuery = { levels: EMPTY_LEVELS, showClosed: false, critical: true, links: true }): GanttModel {
  const options = ganttOptions(services);
  const ctx = contextOf(services);
  const say = sayOf(services);
  const nearDays = planningOptions(services).gantt.nearDays ?? 14;
  const today = ctx ? toSerial(todayOf(services, ctx)) : 0;
  const showsCritical = query.critical && query.levels.item;
  const model: GanttModel = {
    options, rows: [], markers: new Map(), links: [], stages: [], legend: [], count: 0, undated: 0, extent: null, today, nearDays, baselines: [], baselineNote: '',
    criticalWarning: '', showsCritical, showsMarkers: query.levels.markers, scopeLabel: '', projectLabels: new Map(), baselineWarning: false, available: { ...EMPTY_LEVELS, root: true, item: true }, legendText: '', itemEntity: '', subEntity: '', rootEntity: '', info: () => '',
  };
  if (!ctx) return model;
  const fields = ctx.options.item.fields;
  const entity = ctx.options.item.entity;
  const table = ctx.reader.table(entity);
  const status = statusContext(ctx);
  const data = ganttData(services, { projectId: query.projectId, showClosed: true, links: query.links });
  const stages = stagesOf(ctx, options);
  const rankOf = new Map(stages.map((stage) => [stage.id.trim().toUpperCase(), stage.rank]));
  const types = ctx.options.types;
  const typeSlot = new Map(typesInOrder(ctx).map((type, index) => [type.id, { index, stage: types?.fields.stage ? textOf(type[types.fields.stage]).trim().toUpperCase() : '' }]));
  const seq = new Map<string, number>();
  table.all().forEach((rec, index) => seq.set(rec.id, index));
  const sub = ctx.options.subItems && ctx.options.subItems.entity !== entity ? ctx.options.subItems : undefined;
  const label = (list: string | undefined, value: unknown): string => (list ? services.lists.label(list, value) : '') || textOf(value);
  const criticalIds = new Set<string>();
  const items: ItemSource[] = [];
  for (const bar of data.bars) {
    const rec = table.get(bar.itemId);
    if (!rec) continue;
    const slot = fields.type ? typeSlot.get(textOf(rec[fields.type])) : undefined;
    const stageId = slot ? slot.stage : options.itemStageField ? textOf(rec[options.itemStageField]).trim().toUpperCase() : '';
    if (bar.critical && showsCritical) criticalIds.add(bar.itemId);
    const subs: SubSource[] = !sub || !query.levels.subItems ? [] : subItemsOf(ctx, rec.id).map((task) => {
      const closed = isClosed(status, task[sub.fields.status]);
      const date = (closed && sub.fields.completedOn ? serial(task[sub.fields.completedOn]) : 0) || (sub.fields.end ? serial(task[sub.fields.end]) : 0);
      const described = describeBar({ done: isDone(status, task[sub.fields.status]), cancelled: isCancelled(status, task[sub.fields.status]), end: date, lead: null, today, nearDays });
      return { id: task.id, title: textOf(task[sub.fields.title]) || task.id, status: label(ctx.options.statusList, task[sub.fields.status]), date, closed, state: described.state, baseline: null };
    });
    const parent = fields.parent ? textOf(rec[fields.parent]) : '';
    items.push({
      id: bar.itemId, projectId: bar.projectId, lineKey: bar.lineKey, lineLabel: bar.upper ? '' : ownLineLabel(ctx, bar.lineKey, bar.line), upper: bar.upper, label: bar.label,
      known: slot !== undefined, order: slot?.index ?? 0, stage: none(stageId) ? 0 : rankOf.get(stageId) ?? 0, status: label(ctx.options.statusList, rec[fields.status]),
      kind: bar.kind, state: bar.state, start: bar.start ? toSerial(bar.start) : 0, end: bar.end ? toSerial(bar.end) : 0, closed: bar.closed, critical: bar.critical, float: bar.float,
      baseline: bar.baseline ? { start: toSerial(bar.baseline.start), end: toSerial(bar.baseline.end) } : null, seq: seq.get(bar.itemId) ?? 0,
      ...(parent !== '' ? { parentId: parent } : {}), subs,
    });
  }
  const built = buildRows({
    items, projectLabel: (id) => projectLabel(ctx, options, id), stages, levels: query.levels, showClosed: query.showClosed, critical: showsCritical,
    order: types && fields.type ? options.itemOrder : 'date',
  });
  model.rows = built.rows;
  model.count = built.count;
  model.undated = built.undated;
  model.stages = stages;
  model.available = {
    root: true, line: ctx.levels.length > 1, item: true, stages: (options.stages ?? ctx.options.stages) !== undefined,
    markers: options.markers.gates !== undefined || ctx.options.milestones?.templates !== undefined, subItems: ctx.options.subItems !== undefined,
  };
  model.itemEntity = entity;
  model.subEntity = sub?.entity ?? (ctx.options.subItems ? entity : '');
  model.rootEntity = ctx.levels[0]?.entity ?? '';
  const noStage = say('gantt.noStage');
  model.legend = built.legend.map((rank) => {
    const stage = stages.find((candidate) => candidate.rank === rank);
    return { rank, name: stageLabel(rank, stage?.name ?? '', noStage), color: stage?.color ?? options.colors.noStage };
  });
  if (query.levels.markers) model.markers = markersOf(services, ctx, options, built.rows, query.projectId, today);
  let extent = built.extent;
  for (const marks of model.markers.values()) for (const mark of marks) extent = extent ? { start: Math.min(extent.start, mark.day), end: Math.max(extent.end, mark.day) } : { start: mark.day, end: mark.day };
  model.extent = extent;
  model.links = data.links.map((link) => ({ from: link.from, to: link.to, critical: criticalIds.has(link.from) && criticalIds.has(link.to) }));
  // R-PLN-50, F-PLN-31: asked and not readable (a loop in the links): said, nothing marked for these lines.
  const book = showsCritical ? bookOf(services) : undefined;
  if (book) {
    for (const project of book.projects.values()) {
      if (query.projectId !== undefined && project.id !== query.projectId) continue;
      const problem = nodesOf(book, project).problem;
      if (problem) { model.criticalWarning = sayer(services)(problem); break; }
    }
  }
  const root = ctx.levels[0]!;
  for (const item of items) if (!model.projectLabels.has(item.projectId)) model.projectLabels.set(item.projectId, projectLabel(ctx, options, item.projectId));
  model.baselines = data.baselines.map((entry) => ({ ...entry, project: lineLabel(ctx, { level: root, id: entry.projectId }) }));
  // R-PLN-51: a choice whose version is gone is said, not silently dropped.
  // C-PLN-34: one chosen version per project, kept in the setting the pack names.
  const choices = planningOptions(services).gantt.baselineSetting ? textOf(services.settings.get(planningOptions(services).gantt.baselineSetting!)) : '';
  if (choices !== '') {
    for (const projectId of model.projectLabels.keys()) {
      const number = lineLabel(ctx, { level: root, id: projectId });
      if ((choiceOf(choices, number) || choiceOf(choices, projectId)) !== '' && !model.baselines.some((entry) => entry.projectId === projectId)) {
        model.baselines.push({ projectId, project: number, label: say('gantt.baseline.gone'), altered: true });
      }
    }
  }
  model.baselineWarning = model.baselines.some((entry) => entry.altered);
  model.baselineNote = baselineNote(model.baselines.map((entry) => entry.project), model.baselines.map((entry) => entry.label), say);
  model.scopeLabel = query.projectId === undefined ? say('gantt.scope.all') : projectLabel(ctx, options, query.projectId);
  model.legendText = legendText({ nearDays, milestone: options.symbols.milestone, critical: options.symbols.critical, marker: options.symbols.marker, showsCritical, showsMarkers: query.levels.markers }, say);
  const asOf: IsoDate = todayOf(services, ctx);
  model.info = (scale) => infoLine({
    scope: model.scopeLabel, scale, showClosed: query.showClosed, count: model.count, undated: model.undated, criticalWarning: model.criticalWarning,
    asOf, generated: services.clock().slice(0, 16).replace('T', ' '),
  }, say);
  return model;
}
