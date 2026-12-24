// The filter panel of one column, fed from the grid: the values and states it
// offers are those of the rows the OTHER filters keep.
import type { JSX } from 'preact';
import { useMemo } from 'preact/hooks';
import { Popover } from '../Popover';
import { applyFilters, conditionTypeOf, distinctStates, distinctValues, filtersWithout, withFilter } from './filter';
import { GridFilterPanel } from './GridFilterPanel';
import { alignOf } from './renderers';
import type { GridRuntime } from './runtime';
import { withSort } from './sort';

export interface GridFilterPopoverProps<R> {
  rt: GridRuntime<R>;
  columnId: string;
  anchor: Element | null;
  onClose(): void;
}

export function GridFilterPopover<R>({ rt, columnId, anchor, onClose }: GridFilterPopoverProps<R>): JSX.Element | null {
  const { model, props } = rt;
  const column = model.columnById.get(columnId);
  const { view, setView } = model;
  const format = model.format;
  const offered = useMemo(() => {
    const rows = applyFilters(props.rows, filtersWithout(view.filters, columnId), model.filterAccess);
    const labels = new Map<string, string>();
    if (format && column) {
      for (const row of rows) {
        const state = format(row, column);
        if (state?.tone && !labels.has(state.tone)) labels.set(state.tone, state.label ?? state.tone);
      }
    }
    return { values: distinctValues(rows, columnId, model.access), states: format ? distinctStates(rows, columnId, model.access) : [], labels };
  }, [props.rows, view.filters, columnId, model.access, model.filterAccess]);
  if (!column) return null;
  const sortable = props.sortable !== false && column.sortable !== false;
  return (
    <Popover anchor={anchor} onClose={onClose} align={alignOf(column) === 'right' ? 'end' : 'start'}>
      <GridFilterPanel
        title={column.title} conditionType={conditionTypeOf(column.kind)} values={offered.values} states={offered.states}
        stateLabel={(state) => offered.labels.get(state) ?? state}
        filter={view.filters[columnId]} onFilter={(filter) => setView((current) => ({ ...current, filters: withFilter(current.filters, columnId, filter) }))}
        sortDir={view.sort.find((spec) => spec.columnId === columnId)?.dir ?? null}
        onSort={sortable ? (dir) => setView((current) => ({ ...current, sort: withSort(current.sort, columnId, dir) })) : undefined}
        onClose={onClose}
      />
    </Popover>
  );
}
