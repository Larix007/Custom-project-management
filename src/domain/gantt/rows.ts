// The rows of a Gantt chart, pure (port of Gnt_Build, Gnt_Rollup and Gnt_Tasks):
// which items are shown (R-PLN-43), in which order (R-PLN-44), the summary rows
// of a project, of a line and of their stages (R-PLN-45), the rows of the
// sub-items (R-PLN-48), the critical mark (R-PLN-50) and the envelopes of the
// baseline (R-PLN-51). Nothing here knows a pack: the levels are the root of a
// project, a line below it, an item, a sub-item; the stages are ranks.
import type { BarKind, BarState } from '../planning/gantt';
import { addToSpan, compareTypes, extentOf, hasSpan, newSpans, type Spans } from './spans';

export interface Span { start: number; end: number }

export interface SubSource { id: string; title: string; status: string; date: number; closed: boolean; state: BarState; baseline: Span | null }

export interface ItemSource {
  id: string;
  projectId: string;
  lineKey: string;
  lineLabel: string;
  /** A step of the project itself (its line is the root). */
  upper: boolean;
  label: string;
  /** The place of its type in the catalogue; unknown types come after, by name. */
  known: boolean;
  order: number;
  /** Rank of its stage (0: none). */
  stage: number;
  status: string;
  kind: BarKind;
  state: BarState;
  start: number;
  end: number;
  closed: boolean;
  critical: boolean;
  float: number | null;
  baseline: Span | null;
  /** Reading order of the item in its table. */
  seq: number;
  /** The item it is nested under, when items nest (a pack whose sub-items are items). */
  parentId?: string;
  subs: SubSource[];
}

export interface StageSource { rank: number; name: string; color: string; lowerLevels: boolean }

export interface LevelFlags { root: boolean; line: boolean; item: boolean; stages: boolean; markers: boolean; subItems: boolean }

export type RowLevel = 'root' | 'line' | 'stage' | 'item' | 'sub';

export interface GanttRow {
  id: string;
  level: RowLevel;
  depth: number;
  /** The row it folds under; null at the top. */
  parent: string | null;
  projectId: string;
  lineKey: string;
  itemId: string;
  subId: string;
  /** What the first column reads (without indent nor mark). */
  label: string;
  /** The line of the row; `upper` rows read the wording of the pack for a step of the project. */
  line: string;
  upper: boolean;
  stage: number;
  status: string;
  kind: BarKind;
  state: BarState | 'rollup';
  start: number;
  end: number;
  /** The spans by stage rank a summary row draws. */
  spans: Spans | null;
  critical: boolean;
  closed: boolean;
  float: number | null;
  baseline: Span | null;
  folds: boolean;
}

export interface RowsInput {
  items: readonly ItemSource[];
  /** Label of each project ("number - name"). */
  projectLabel(projectId: string): string;
  stages: readonly StageSource[];
  levels: LevelFlags;
  showClosed: boolean;
  /** The setting asks for the critical path and the network could be read. */
  critical: boolean;
  /** `type`: by the order of the catalogue then by name; `date`: by end date then by name. */
  order: 'type' | 'date';
}

export interface RowsResult {
  rows: GanttRow[];
  /** R-PLN-53: items shown, and those without an end date (no bar), whether or not their rows are drawn. */
  count: number;
  undated: number;
  /** Ranks of the stages a drawn row colours, in order; 0 ("no stage") last. */
  legend: number[];
  /** First and last useful day (bars, baselines); null when nothing is dated. */
  extent: Span | null;
}

const widen = (extent: Span | null, span: Span | null): Span | null =>
  (!span || span.end <= 0 ? extent : !extent ? { start: span.start, end: span.end } : { start: Math.min(extent.start, span.start), end: Math.max(extent.end, span.end) });

const byName = (a: string, b: string): number => {
  const left = a.toUpperCase();
  const right = b.toUpperCase();
  return left < right ? -1 : left > right ? 1 : 0;
};

/** R-PLN-44: a stable order of the items of a line. */
export function orderItems(items: readonly ItemSource[], order: 'type' | 'date'): ItemSource[] {
  const compare = order === 'type'
    ? (a: ItemSource, b: ItemSource): number => compareTypes(a.known, a.order, a.label, b.known, b.order, b.label)
    : (a: ItemSource, b: ItemSource): number => (a.end > 0 ? a.end : Infinity) - (b.end > 0 ? b.end : Infinity) || byName(a.label, b.label);
  return items.map((item, index) => ({ item, index })).sort((a, b) => compare(a.item, b.item) || a.index - b.index).map((entry) => entry.item);
}

/** R-PLN-48: the sub-items of an item: closed ones only when closed items are shown; by date (undated last) then by title. */
export function orderSubs(subs: readonly SubSource[], showClosed: boolean): SubSource[] {
  return subs.filter((sub) => showClosed || !sub.closed).map((sub, index) => ({ sub, index }))
    .sort((a, b) => (a.sub.date > 0 ? a.sub.date : Infinity) - (b.sub.date > 0 ? b.sub.date : Infinity) || byName(a.sub.title, b.sub.title) || a.index - b.index)
    .map((entry) => entry.sub);
}

interface Group { key: string; label: string; items: ItemSource[]; spans: Spans; baseline: Span | null; stageBaselines: (Span | null)[] }

export function buildRows(input: RowsInput): RowsResult {
  const { levels } = input;
  const stageCount = input.stages.reduce((max, stage) => Math.max(max, stage.rank), 0);
  const shown = input.items.filter((item) => input.showClosed || !item.closed).slice().sort((a, b) => a.seq - b.seq);
  const result: RowsResult = { rows: [], count: shown.length, undated: 0, legend: [], extent: null };
  const inLegend = new Set<number>();
  const newGroup = (key: string, label: string): Group => ({ key, label, items: [], spans: newSpans(stageCount), baseline: null, stageBaselines: new Array<Span | null>(stageCount + 1).fill(null) });
  const account = (group: Group, item: ItemSource): void => {
    const rank = item.stage >= 0 && item.stage <= stageCount ? item.stage : 0;
    if (item.kind !== 'none') addToSpan(group.spans, rank, item.start, item.end);
    group.baseline = widen(group.baseline, item.baseline);
    group.stageBaselines[rank] = widen(group.stageBaselines[rank] ?? null, item.baseline);
  };

  // R-PLN-44: the projects in the order of their first shown item, the lines of each in the same order.
  const projects = new Map<string, { whole: Group; steps: Group; lines: Map<string, Group> }>();
  for (const item of shown) {
    if (item.kind === 'none') result.undated++;
    let project = projects.get(item.projectId);
    if (!project) {
      project = { whole: newGroup(item.projectId, input.projectLabel(item.projectId)), steps: newGroup(item.lineKey, ''), lines: new Map() };
      projects.set(item.projectId, project);
    }
    account(project.whole, item);
    if (item.upper) {
      project.steps.items.push(item);
      continue;
    }
    let line = project.lines.get(item.lineKey);
    if (!line) {
      line = newGroup(item.lineKey, item.lineLabel);
      project.lines.set(item.lineKey, line);
    }
    line.items.push(item);
    account(line, item);
  }

  const push = (row: Partial<GanttRow> & Pick<GanttRow, 'id' | 'level' | 'depth' | 'projectId' | 'label'>): GanttRow => {
    const full: GanttRow = {
      parent: null, lineKey: '', itemId: '', subId: '', line: '', upper: false, stage: 0, status: '', kind: 'none', state: 'rollup', start: 0, end: 0,
      spans: null, critical: false, closed: false, float: null, baseline: null, folds: false, ...row,
    };
    result.rows.push(full);
    if (full.kind !== 'none') result.extent = widen(result.extent, { start: full.start, end: full.end });
    result.extent = widen(result.extent, full.baseline);
    return full;
  };
  const rollup = (group: Group): Pick<GanttRow, 'kind' | 'start' | 'end' | 'spans' | 'baseline'> => {
    const extent = extentOf(group.spans);
    for (let rank = 0; rank <= stageCount; rank++) if (hasSpan(group.spans, rank)) inLegend.add(rank);
    return { kind: extent ? 'bar' : 'none', start: extent?.start ?? 0, end: extent?.end ?? 0, spans: group.spans, baseline: group.baseline };
  };
  /** R-PLN-45: one row per stage that has a span, in the order of the stages; under a line only the stages of the lower levels. */
  const stageRows = (group: Group, owner: GanttRow | null, projectId: string, forLine: boolean, depth: number): void => {
    if (!levels.stages) return;
    for (const stage of [...input.stages].sort((a, b) => a.rank - b.rank)) {
      if (stage.rank < 1 || !hasSpan(group.spans, stage.rank) || (forLine && !stage.lowerLevels)) continue;
      inLegend.add(stage.rank);
      push({
        id: `s:${group.key}:${stage.rank}`, level: 'stage', depth, parent: owner?.id ?? null, projectId, lineKey: forLine ? group.key : '', label: stage.name,
        line: forLine ? group.label : '', stage: stage.rank, kind: 'bar', start: group.spans.starts[stage.rank]!, end: group.spans.ends[stage.rank]!,
        baseline: group.stageBaselines[stage.rank] ?? null,
      });
      if (owner) owner.folds = true;
    }
  };
  const itemRows = (items: readonly ItemSource[], owner: GanttRow | null, depth: number): void => {
    if (!levels.item) return;
    const ids = new Set(items.map((item) => item.id));
    const children = new Map<string, ItemSource[]>();
    const tops: ItemSource[] = [];
    for (const item of items) {
      if (item.parentId !== undefined && ids.has(item.parentId)) children.set(item.parentId, [...(children.get(item.parentId) ?? []), item]);
      else tops.push(item);
    }
    const draw = (item: ItemSource, parent: GanttRow | null, at: number): void => {
      const row = push({
        id: `i:${item.id}`, level: 'item', depth: at, parent: parent?.id ?? null, projectId: item.projectId, lineKey: item.lineKey, itemId: item.id, label: item.label,
        line: item.lineLabel, upper: item.upper, stage: item.stage, status: item.status, kind: item.kind, state: item.state, start: item.start, end: item.end,
        // R-PLN-50: the mark of the critical path, on open items only.
        critical: input.critical && item.critical && !item.closed, closed: item.closed, float: item.float, baseline: item.baseline,
      });
      if (parent) parent.folds = true;
      if (!levels.subItems) return;
      for (const sub of orderSubs(item.subs, input.showClosed)) {
        push({
          id: `t:${sub.id}`, level: 'sub', depth: at + 1, parent: row.id, projectId: item.projectId, lineKey: item.lineKey, itemId: item.id, subId: sub.id, label: sub.title,
          line: item.lineLabel, upper: item.upper, stage: item.stage, status: sub.status, kind: sub.date > 0 ? 'milestone' : 'none', state: sub.state, start: sub.date, end: sub.date,
          closed: sub.closed, baseline: sub.baseline,
        });
        row.folds = true;
      }
      for (const child of orderItems(children.get(item.id) ?? [], input.order)) draw(child, row, at + 1);
    };
    // Items nested in another one (a pack whose sub-items are items) are drawn under it, with the sub-item level only.
    for (const item of orderItems(tops, input.order)) draw(item, owner, depth);
  };

  for (const [projectId, project] of projects) {
    const root = levels.root ? push({ id: `p:${projectId}`, level: 'root', depth: 0, projectId, label: project.whole.label, ...rollup(project.whole) }) : null;
    const under = root ? 1 : 0;
    if (root) stageRows(project.whole, root, projectId, false, under);
    itemRows(project.steps.items, root, under);
    for (const line of project.lines.values()) {
      const row = levels.line
        ? push({ id: `l:${line.key}`, level: 'line', depth: under, parent: root?.id ?? null, projectId, lineKey: line.key, label: line.label, line: line.label, ...rollup(line) })
        : null;
      if (row && root) root.folds = true;
      if (row) stageRows(line, row, projectId, true, under + 1);
      itemRows(line.items, row ?? root, (row ? under + 1 : under));
    }
  }
  result.legend = [...inLegend].filter((rank) => rank > 0).sort((a, b) => a - b);
  if (inLegend.has(0)) result.legend.push(0);
  return result;
}

/** The rows left once the folded ones hide what stands under them. */
export function unfolded(rows: readonly GanttRow[], collapsed: ReadonlySet<string>): GanttRow[] {
  if (collapsed.size === 0) return rows.slice();
  const hidden = new Set<string>();
  const out: GanttRow[] = [];
  for (const row of rows) {
    if (row.parent !== null && (hidden.has(row.parent) || collapsed.has(row.parent))) {
      hidden.add(row.id);
      continue;
    }
    out.push(row);
  }
  return out;
}
