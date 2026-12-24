// The header of the grid: optional bands over groups of columns, then the
// titles with their sort mark, filter button and resize handle.
import type { JSX } from 'preact';
import { isNumericKind } from '../../../core/records/entry';
import { useT } from '../context';
import { Icon } from '../icons';
import { isFilterActive, type Filters, type GridSort } from './filter';
import { headerBands } from './layout';
import type { GridColumn } from './types';

export const BAND_HEIGHT = 24;
export const TITLE_HEIGHT = 32;
export const GUTTER_WIDTH = 36;

export interface GridHeaderProps<R> {
  columns: readonly GridColumn<R>[];
  frozenCount: number;
  /** Left offset of each frozen column. */
  offsets: readonly number[];
  gutter: boolean;
  actions: boolean;
  sort: readonly GridSort[];
  filters: Filters;
  sortable: boolean;
  filterable: boolean;
  allSelected: boolean;
  onSort(columnId: string, additive: boolean): void;
  onOpenFilter(columnId: string, anchor: Element): void;
  onResizeStart(columnId: string, event: PointerEvent): void;
  onToggleAll(): void;
  openFilter: string | null;
}

export function GridHeader<R>(props: GridHeaderProps<R>): JSX.Element {
  const t = useT();
  const { columns, frozenCount, offsets } = props;
  // Bands never straddle the frozen boundary: the two parts scroll differently.
  const frozenBands = headerBands(columns.slice(0, frozenCount));
  const freeBands = headerBands(columns.slice(frozenCount));
  const hasBands = columns.some((column) => column.band);
  const titleTop = hasBands ? BAND_HEIGHT : 0;
  const bandCell = (band: { label: string; span: number; color?: string; start: number }, frozen: boolean, last: boolean): JSX.Element => (
    <th
      key={`${frozen ? 'f' : 'n'}${band.start}`} colSpan={band.span} scope="colgroup"
      class={`grid__band${band.color ? ' grid__band--tinted' : ''}${frozen ? ' grid__cell--frozen' : ''}${last ? ' grid__cell--frozen-last' : ''}`}
      style={{ top: 0, height: `${BAND_HEIGHT}px`, left: frozen ? `${offsets[band.start] ?? 0}px` : undefined, background: band.color }}
    >
      {band.label}
    </th>
  );
  return (
    <thead>
      {hasBands ? (
        <tr>
          {props.gutter ? <th class="grid__gutter grid__cell--frozen" style={{ top: 0, left: 0, height: `${BAND_HEIGHT}px` }} /> : null}
          {(frozenBands.length > 0 ? frozenBands : frozenCount > 0 ? [{ label: '', span: frozenCount, start: 0 }] : [])
            .map((band, index, all) => bandCell(band, true, index === all.length - 1))}
          {(freeBands.length > 0 ? freeBands : columns.length > frozenCount ? [{ label: '', span: columns.length - frozenCount, start: 0 }] : [])
            .map((band) => bandCell(band, false, false))}
          <th class="grid__filler" style={{ top: 0, height: `${BAND_HEIGHT}px` }} />
          {props.actions ? <th class="grid__actions" style={{ top: 0, height: `${BAND_HEIGHT}px` }} /> : null}
        </tr>
      ) : null}
      <tr>
        {props.gutter ? (
          <th class="grid__gutter grid__cell--frozen" style={{ top: `${titleTop}px`, left: 0, height: `${TITLE_HEIGHT}px` }}>
            <input type="checkbox" tabIndex={-1} checked={props.allSelected} aria-label={t('grid.selectAll')} title={t('grid.selectAll')} onChange={props.onToggleAll} />
          </th>
        ) : null}
        {columns.map((column, index) => {
          const frozen = index < frozenCount;
          const sortIndex = props.sort.findIndex((spec) => spec.columnId === column.id);
          const spec = props.sort[sortIndex];
          const canSort = props.sortable && column.sortable !== false;
          const canFilter = props.filterable && column.filterable !== false;
          const filtered = isFilterActive(props.filters[column.id]);
          const numeric = (column.align ?? (isNumericKind(column.kind) ? 'right' : 'left')) === 'right';
          return (
            <th
              key={column.id} scope="col" data-column={column.id}
              aria-sort={spec ? (spec.dir === 'asc' ? 'ascending' : 'descending') : undefined}
              class={`grid__head${numeric ? ' grid__head--right' : ''}${frozen ? ' grid__cell--frozen' : ''}${frozen && index === frozenCount - 1 ? ' grid__cell--frozen-last' : ''}`}
              style={{ top: `${titleTop}px`, height: `${TITLE_HEIGHT}px`, left: frozen ? `${offsets[index] ?? 0}px` : undefined }}
            >
              <div class="grid__head-inner">
                {canSort ? (
                  <button type="button" class="grid__title" tabIndex={-1} title={column.title} onClick={(event) => props.onSort(column.id, event.shiftKey)}>
                    <span>{column.title}</span>
                    {spec ? <Icon name={spec.dir === 'asc' ? 'sortAsc' : 'sortDesc'} size="sm" title={t(spec.dir === 'asc' ? 'grid.sortAsc' : 'grid.sortDesc')} /> : null}
                    {spec && props.sort.length > 1 ? <span class="grid__sort-order">{sortIndex + 1}</span> : null}
                  </button>
                ) : <span class="grid__title grid__title--static" title={column.title}><span>{column.title}</span></span>}
                {canFilter ? (
                  <button
                    type="button" class="grid__filter-btn" tabIndex={-1} aria-pressed={filtered ? 'true' : 'false'}
                    aria-expanded={props.openFilter === column.id ? 'true' : 'false'}
                    aria-label={t('grid.filter', { column: column.title })}
                    title={filtered ? `${t('grid.filter', { column: column.title })} — ${t('grid.filtered')}` : t('grid.filter', { column: column.title })}
                    onClick={(event) => props.onOpenFilter(column.id, event.currentTarget)}
                  >
                    <Icon name="filter" size="sm" />
                  </button>
                ) : null}
              </div>
              <span class="grid__resize" onPointerDown={(event) => props.onResizeStart(column.id, event)} />
            </th>
          );
        })}
        <th class="grid__filler" style={{ top: `${titleTop}px`, height: `${TITLE_HEIGHT}px` }} />
        {props.actions ? <th class="grid__actions" style={{ top: `${titleTop}px`, height: `${TITLE_HEIGHT}px` }} /> : null}
      </tr>
    </thead>
  );
}
