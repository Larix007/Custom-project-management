// The status bar of the grid: how many rows are shown, what is selected,
// the total of the selected numbers, and the keyboard hints.
import type { JSX } from 'preact';
import type { FieldKind } from '../../../core/model/schema';
import { formatCents } from '../../../core/util/money';
import { numberText } from '../../../core/util/numbers';
import { useT } from '../context';
import { totalsOf } from './layout';
import { selectedCells, selectedRows, type Bounds, type Selection } from './selection';

export interface GridStatusProps {
  shown: number;
  total: number;
  filtered: boolean;
  selection: Selection;
  bounds: Bounds;
  valueAt(row: number, col: number): unknown;
  kindAt(col: number): FieldKind;
  editable: boolean;
  onClearFilters(): void;
}

/** Above this number of selected cells the totals are not computed at each move. */
const MAX_TOTALLED_CELLS = 20000;

export function GridStatus(props: GridStatusProps): JSX.Element {
  const t = useT();
  const rowCount = selectedRows(props.selection).length;
  const cells = selectedCells(props.selection, props.bounds);
  let totals: JSX.Element | null = null;
  if (cells.length > 1 && cells.length <= MAX_TOTALLED_CELLS) {
    const numeric = cells.filter((cell) => {
      const kind = props.kindAt(cell.col);
      return kind === 'integer' || kind === 'number' || kind === 'money' || kind === 'percent';
    });
    const kinds = new Set(numeric.map((cell) => props.kindAt(cell.col)));
    const sums = totalsOf(numeric.map((cell) => props.valueAt(cell.row, cell.col)));
    // A sum only means something over cells of one kind (amounts with amounts).
    if (sums.numbers > 1 && kinds.size === 1) {
      const money = kinds.has('money');
      const write = (value: number): string => (money ? formatCents(Math.round(value), { group: ' ' }) : numberText(Math.round(value * 100) / 100));
      totals = (
        <>
          <span>{t('grid.sum', { value: write(sums.sum) })}</span>
          <span>{t('grid.average', { value: write(sums.sum / sums.numbers) })}</span>
          <span>{t('grid.count', { value: sums.numbers })}</span>
        </>
      );
    }
  }
  return (
    <div class="grid__status">
      <span data-testid="grid-count">
        {props.filtered || props.shown !== props.total ? t('grid.rowsOf', { shown: props.shown, total: props.total }) : t('grid.rows', { shown: props.shown })}
      </span>
      {props.filtered ? <button type="button" class="btn btn--ghost btn--sm" onClick={props.onClearFilters}>{t('grid.clearFilters')}</button> : null}
      {rowCount > 1 ? <span>{t('grid.selected', { count: rowCount })}</span> : null}
      {totals}
      {props.editable ? <span class="grid__status-hint">{t('grid.hint')}</span> : null}
    </div>
  );
}
