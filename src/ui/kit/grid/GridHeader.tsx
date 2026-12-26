// The header of the grid: optional bands over groups of columns, then the
// titles with their sort mark, filter button and resize handle. A title is
// dragged to move its column; only the columns in view are drawn.
import type { JSX } from 'preact';
import { Icon } from '../icons';
import { inkOn } from '../ink';
import { isFilterActive } from './filter';
import { headerBands, type ColumnWindow, type HeaderBand } from './layout';
import { alignOf } from './renderers';
import type { GridRuntime } from './runtime';
import { isColumnSelected } from './selection';
import { BAND_HEIGHT, TITLE_HEIGHT } from './use-grid-model';

export interface GridHeaderProps<R> {
  rt: GridRuntime<R>;
  colWin: ColumnWindow;
  allSelected: boolean;
  openFilter: string | null;
  onTitlePointerDown(columnId: string, event: PointerEvent): void;
  onOpenFilter(columnId: string, anchor: Element): void;
  onResizeStart(columnId: string, event: PointerEvent): void;
  onAutoFit(columnId: string): void;
  onHeaderMenu(columnId: string, at: { x: number; y: number }): void;
  onToggleAll(): void;
}

export function GridHeader<R>(props: GridHeaderProps<R>): JSX.Element {
  const { rt, colWin } = props;
  const { model, t } = rt;
  const { columns, metrics, leftCount, centerCount, view, bounds } = model;
  const gutter = metrics.gutterWidth > 0;
  const actions = metrics.actionsWidth > 0;
  const sortable = rt.props.sortable !== false;
  const filterable = rt.props.filterable !== false;
  const titleTop = metrics.hasBands ? BAND_HEIGHT : 0;
  const firstCenter = leftCount + colWin.start;
  const endCenter = leftCount + colWin.end;
  const rightStart = leftCount + centerCount;

  const frozenStyle = (col: number): { cls: string; left?: string; right?: string } => {
    if (col < leftCount) return { cls: ` grid__cell--frozen${col === leftCount - 1 ? ' grid__cell--frozen-last' : ''}`, left: `${metrics.leftOffsets[col] ?? 0}px` };
    if (col >= rightStart) return { cls: ` grid__cell--frozen${col === rightStart ? ' grid__cell--frozen-first' : ''}`, right: `${metrics.rightOffsets[col - rightStart] ?? 0}px` };
    return { cls: '' };
  };
  const gap = (width: number, key: string, top: number, height: number): JSX.Element | null =>
    (width > 0 ? <th key={key} class="grid__gap" style={{ top: `${top}px`, height: `${height}px` }} aria-hidden="true" /> : null);

  // Bands never straddle a frozen boundary: the parts scroll differently.
  const bandCells = (from: number, to: number): JSX.Element[] => {
    if (to <= from) return [];
    const bands: HeaderBand[] = headerBands(columns.slice(from, to));
    const list = bands.length > 0 ? bands : [{ label: '', span: to - from, start: 0 }];
    return list.map((band) => {
      const first = from + band.start;
      const end = first + band.span;
      // A band frozen on the right is held by its last column.
      const sticky = { cls: frozenStyle(first).cls, left: frozenStyle(first).left, right: frozenStyle(end - 1).right };
      const last = end === leftCount;
      return (
        <th
          key={`band-${from + band.start}`} colSpan={band.span} scope="colgroup" role="columnheader"
          class={`grid__band${sticky.cls.replace(' grid__cell--frozen-last', '')}${last ? ' grid__cell--frozen-last' : ''}`}
          style={{ top: 0, height: `${BAND_HEIGHT}px`, left: sticky.left, right: sticky.right, background: band.color, color: band.color ? inkOn(band.color) : undefined }}
        >
          {band.label}
        </th>
      );
    });
  };

  const titleCell = (col: number): JSX.Element => {
    const column = columns[col]!;
    const sticky = frozenStyle(col);
    const sortIndex = view.sort.findIndex((spec) => spec.columnId === column.id);
    const spec = view.sort[sortIndex];
    const canSort = sortable && column.sortable !== false;
    const canFilter = filterable && column.filterable !== false;
    const filtered = isFilterActive(view.filters[column.id]);
    const grouped = view.groupBy.includes(column.id);
    const whole = rt.hasSelection && isColumnSelected(rt.selection, col, bounds);
    const filterLabel = t('grid.filter', { column: column.title });
    return (
      <th
        key={column.id} scope="col" role="columnheader" aria-colindex={col + 1} data-column={column.id}
        aria-sort={spec ? (spec.dir === 'asc' ? 'ascending' : 'descending') : canSort ? 'none' : undefined}
        class={`grid__head${alignOf(column) === 'right' ? ' grid__head--right' : ''}${sticky.cls}${whole ? ' grid__head--selected' : ''}`}
        style={{ top: `${titleTop}px`, height: `${TITLE_HEIGHT}px`, left: sticky.left, right: sticky.right }}
        onContextMenu={(event) => {
          event.preventDefault();
          props.onHeaderMenu(column.id, { x: event.clientX, y: event.clientY });
        }}
      >
        <div class="grid__head-inner">
          <button
            type="button" class={`grid__title${canSort ? '' : ' grid__title--static'}`} tabIndex={-1} title={column.title}
            onPointerDown={(event) => props.onTitlePointerDown(column.id, event)}
          >
            {grouped ? <Icon name="list" size="sm" title={t('grid.grouped')} /> : null}
            <span>{column.title}</span>
            {spec ? <Icon name={spec.dir === 'asc' ? 'sortAsc' : 'sortDesc'} size="sm" title={t(spec.dir === 'asc' ? 'grid.sortAsc' : 'grid.sortDesc')} /> : null}
            {spec && view.sort.length > 1 ? <span class="grid__sort-order">{sortIndex + 1}</span> : null}
          </button>
          {canFilter ? (
            <button
              type="button" class="grid__filter-btn" tabIndex={-1} aria-pressed={filtered ? 'true' : 'false'} aria-haspopup="dialog"
              aria-expanded={props.openFilter === column.id ? 'true' : 'false'} aria-label={filterLabel}
              title={filtered ? `${filterLabel} — ${t('grid.filtered')}` : filterLabel}
              onClick={(event) => props.onOpenFilter(column.id, event.currentTarget)}
            >
              <Icon name="filter" size="sm" />
            </button>
          ) : null}
        </div>
        <span
          class="grid__resize" data-resize={column.id} onPointerDown={(event) => props.onResizeStart(column.id, event)}
          onDblClick={(event) => {
            event.stopPropagation();
            props.onAutoFit(column.id);
          }}
        />
      </th>
    );
  };

  const titles: JSX.Element[] = [];
  for (let col = 0; col < leftCount; col++) titles.push(titleCell(col));
  const before = gap(colWin.before, 'gap-before', titleTop, TITLE_HEIGHT);
  if (before) titles.push(before);
  for (let col = firstCenter; col < endCenter; col++) titles.push(titleCell(col));
  const after = gap(colWin.after, 'gap-after', titleTop, TITLE_HEIGHT);
  if (after) titles.push(after);
  titles.push(<th key="filler" class="grid__filler" style={{ top: `${titleTop}px`, height: `${TITLE_HEIGHT}px` }} aria-hidden="true" />);
  for (let col = rightStart; col < columns.length; col++) titles.push(titleCell(col));

  return (
    <thead>
      {metrics.hasBands ? (
        <tr role="row">
          {gutter ? <th class="grid__gutter grid__cell--frozen" style={{ top: 0, left: 0, height: `${BAND_HEIGHT}px` }} /> : null}
          {bandCells(0, leftCount)}
          {gap(colWin.before, 'gap-before', 0, BAND_HEIGHT)}
          {bandCells(firstCenter, endCenter)}
          {gap(colWin.after, 'gap-after', 0, BAND_HEIGHT)}
          <th class="grid__filler" style={{ top: 0, height: `${BAND_HEIGHT}px` }} aria-hidden="true" />
          {bandCells(rightStart, columns.length)}
          {actions ? <th class="grid__actions" style={{ top: 0, height: `${BAND_HEIGHT}px` }} /> : null}
        </tr>
      ) : null}
      <tr role="row" aria-rowindex={1}>
        {gutter ? (
          <th class="grid__gutter grid__cell--frozen" style={{ top: `${titleTop}px`, left: 0, height: `${TITLE_HEIGHT}px` }}>
            <input type="checkbox" tabIndex={-1} checked={props.allSelected} aria-label={t('grid.selectAll')} title={t('grid.selectAll')} onChange={props.onToggleAll} />
          </th>
        ) : null}
        {titles}
        {actions ? <th class="grid__actions" style={{ top: `${titleTop}px`, height: `${TITLE_HEIGHT}px` }} /> : null}
      </tr>
    </thead>
  );
}
