// The status bar of the grid: how many rows are shown, what is selected, the
// figures of the selected cells (sum, average, count, min, max), and the
// tools of the grid (find, columns, export).
import type { JSX } from 'preact';
import type { MenuItem } from '../../../application/commands';
import { Button } from '../Button';
import { MenuButton } from '../Menu';
import { aggregateText, AGGREGATE_KINDS, pickAggregate } from './aggregate';
import type { GridRuntime } from './runtime';
import { selectedRows } from './selection';
import type { ExportFormat } from './types';
import type { SelectionTotals } from './use-aggregates';

export interface GridStatusProps<R> {
  rt: GridRuntime<R>;
  total: number;
  /** Data rows shown (group headers aside). */
  shown: number;
  totals: SelectionTotals | null;
  pending: boolean;
  onClearFilters(): void;
  onColumns(anchor: Element): void;
  onExport?(format: ExportFormat): void;
}

export function GridStatus<R>(props: GridStatusProps<R>): JSX.Element {
  const { rt, totals } = props;
  const { t, model } = rt;
  const rowCount = rt.hasSelection ? selectedRows(rt.selection).length : 0;
  const figures: JSX.Element[] = [];
  if (totals && totals.cells > 1) {
    const { aggregates, kind } = totals;
    for (const aggregate of AGGREGATE_KINDS) {
      // Sum, average, min and max need numbers of one kind; the count is of the cells that hold something.
      if (aggregate !== 'count' && (kind === null || aggregates.numbers < 1)) continue;
      const value = pickAggregate(aggregates, aggregate);
      if (value === null) continue;
      figures.push(
        <span key={aggregate} data-testid={`grid-agg-${aggregate}`}>
          {t(`grid.agg.${aggregate}`)} <strong>{aggregateText(value, kind ?? 'number', aggregate)}</strong>
        </span>,
      );
    }
  }
  const exportItems = (): MenuItem[] => [
    { kind: 'command', id: 'xlsx', label: t('grid.export.xlsx'), enabled: true },
    { kind: 'command', id: 'csv', label: t('grid.export.csv'), enabled: true },
  ];
  return (
    <div class="grid__status" data-grid-ignore="">
      <span data-testid="grid-count">
        {model.filtered || props.shown !== props.total ? t('grid.rowsOf', { shown: props.shown, total: props.total, count: props.total }) : t('grid.rows', { shown: props.shown, count: props.shown })}
      </span>
      {model.filtered ? <button type="button" class="btn btn--ghost btn--sm" data-testid="grid-clear-filters" onClick={props.onClearFilters}>{t('grid.clearFilters')}</button> : null}
      {rowCount > 1 ? <span data-testid="grid-selected">{t('grid.selected', { count: rowCount })}</span> : null}
      <span class="grid__status-figures" data-testid="grid-aggregates" aria-live="off">
        {props.pending ? <span>{t('grid.agg.pending')}</span> : figures}
      </span>
      <span class="grid__status-tools">
        {model.features.find ? (
          <Button size="sm" variant="ghost" icon="search" title={t('grid.find.open')} aria-label={t('grid.find.open')} data-testid="grid-find-open" onClick={() => rt.openFind()} />
        ) : null}
        {model.features.columns ? (
          <Button
            size="sm" variant="ghost" icon="settings" title={t('grid.columns.open')} aria-label={t('grid.columns.open')} aria-haspopup="dialog"
            data-testid="grid-columns-open" onClick={(event) => props.onColumns(event.currentTarget)}
          />
        ) : null}
        {props.onExport ? (
          <MenuButton
            items={exportItems} onRun={(id) => props.onExport?.(id as ExportFormat)} label={t('grid.export.open')} icon="download" variant="ghost"
            size="sm" testId="grid-export"
          />
        ) : null}
      </span>
    </div>
  );
}
