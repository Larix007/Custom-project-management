// The columns of the table of a Gantt chart (C-PLN-43: Project, Part, Stage,
// Item, Status, Start, End), drawn by the shared grid: sort, filters, column
// chooser, export. The first one folds the rows; the others say as text what
// the drawing shows (state, float, critical path, baseline, milestones): the
// table is the accessible alternative of the chart.
import type { GanttModel } from '../../../application/gantt/model';
import { COLUMN_IDS, type ColumnId } from '../../../domain/gantt/options';
import type { GanttRow } from '../../../domain/gantt/rows';
import { fromSerial } from '../../../domain/util/dates';
import type { GridColumn } from '../../kit/grid';
import { Icon } from '../../kit/icons';
import type { App } from '../../shell/app-model';

export const EXTRA_COLUMNS = ['state', 'critical', 'baseline', 'markers'] as const;
export type ExtraColumn = (typeof EXTRA_COLUMNS)[number];
export const ALL_COLUMNS: readonly string[] = [...COLUMN_IDS, ...EXTRA_COLUMNS];

/** The label of a row as the table and the exports write it: the mark of the critical path before it (R-PLN-50). */
export const rowLabel = (model: GanttModel, row: GanttRow): string => (row.critical ? `${model.options.symbols.critical} ${row.label}` : row.label);

export interface ColumnsInput {
  collapsed: ReadonlySet<string>;
  onFold(rowId: string): void;
  /** Every column shown (the table alone, without the drawing). */
  full: boolean;
}

export function ganttColumns(app: App, model: GanttModel, input: ColumnsInput): GridColumn<GanttRow>[] {
  const { t } = app;
  const date = (day: number): string | null => (day > 0 ? fromSerial(day) : null);
  const stageName = (row: GanttRow): string => (row.level === 'item' || row.level === 'stage' ? model.stages.find((stage) => stage.rank === row.stage)?.name ?? '' : '');
  const marks = (row: GanttRow): string => (model.markers.get(row.id) ?? [])
    .map((mark) => `${mark.name} ${fromSerial(mark.day) ?? ''} (${t(`gantt.marker.${mark.state}`)}${mark.missing ? `, ${t('gantt.marker.missing')}` : ''})`).join('; ');
  const shown = new Set<string>(model.options.columns);
  const defs: Record<ColumnId | ExtraColumn, Omit<GridColumn<GanttRow>, 'id' | 'title'>> = {
    item: {
      kind: 'text', width: 280, pin: 'left', value: (row) => row.label, text: (row) => rowLabel(model, row), indent: (row) => row.depth,
      render: (row, text) => (
        <span class={`gantt__label gantt__label--${row.level}`}>
          {row.folds ? (
            <button
              type="button" class="gantt__fold" aria-expanded={!input.collapsed.has(row.id)} data-testid={`gantt-fold-${row.id}`}
              aria-label={t(input.collapsed.has(row.id) ? 'gantt.unfold' : 'gantt.fold', { row: row.label })}
              onClick={(event) => { event.stopPropagation(); input.onFold(row.id); }} onDblClick={(event) => event.stopPropagation()}
            ><Icon name={input.collapsed.has(row.id) ? 'chevronRight' : 'chevronDown'} size="sm" /></button>
          ) : <span class="gantt__fold gantt__fold--none" />}
          <span class={row.critical ? 'gantt__critical' : undefined}>{text}</span>
        </span>
      ),
    },
    root: { kind: 'text', width: 180, value: (row) => model.projectLabels.get(row.projectId) ?? row.projectId },
    // R-PLN-43: a step of the project reads the wording of the pack in the column of the line.
    line: { kind: 'text', width: 140, value: (row) => (row.level === 'root' ? '' : row.upper ? t('gantt.upperStep') : row.line) },
    stage: { kind: 'text', width: 130, value: stageName },
    status: { kind: 'text', width: 120, value: (row) => row.status },
    start: { kind: 'date', width: 110, value: (row) => (row.kind === 'none' ? null : date(row.start)) },
    end: { kind: 'date', width: 110, value: (row) => (row.kind === 'none' ? null : date(row.end)) },
    float: { kind: 'integer', width: 90, value: (row) => row.float, aggregate: false },
    state: { kind: 'text', width: 110, value: (row) => (row.kind === 'none' && row.state !== 'rollup' ? t('gantt.tip.noDate') : t(`gantt.state.${row.state}`)) },
    critical: { kind: 'text', width: 90, value: (row) => (row.critical ? t('gantt.yes') : '') },
    baseline: { kind: 'date', width: 120, value: (row) => (row.baseline ? date(row.baseline.end) : null) },
    markers: { kind: 'text', width: 260, value: marks },
  };
  return (ALL_COLUMNS as readonly (ColumnId | ExtraColumn)[])
    .slice().sort((a, b) => (shown.has(a) ? model.options.columns.indexOf(a as ColumnId) : 99) - (shown.has(b) ? model.options.columns.indexOf(b as ColumnId) : 99))
    .map((id) => ({ id, title: t(`gantt.col.${id}`), sortable: true, filterable: true, ...defs[id], hidden: !(shown.has(id) || input.full) }));
}
