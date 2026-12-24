// The columns of a pivot view (F-BUD-01, F-BUD-07, R-BUD-65..69): the label
// of the row with its indent and its fold mark, one column of amounts per
// period of the time axis, the total of the row. A cell says by itself
// whether it takes an amount — and why not (R-BUD-69): the shared grid shows
// that reason when the user tries, and reports it for a paste.
import type { JSX } from 'preact';
import type { BudgetServices } from '../../../application/budget/context';
import { cellExtension } from '../../../application/budget/extensions';
import { cellAmount, pivotCell, type PivotModel, type PivotRow } from '../../../application/budget/pivot-model';
import { budgetRefusal } from '../../../domain/budget/messages';
import { formatCents, parseMoney } from '../../../domain/util/money';
import type { GridColumn } from '../../kit/grid';
import type { App } from '../../shell/app-model';

export const LABEL_ID = 'label';
export const TOTAL_ID = 'total';

/** The id of a period column: its position (a saved view keeps the widths of the positions, whatever the months shown). */
export const columnId = (index: number): string => `c${index}`;

export interface PivotColumns {
  columns: GridColumn<PivotRow>[];
  /** The index, in the model, of the period column of this id; -1 for the label and the total. */
  indexOf(columnId: string): number;
  ids: string[];
}

export function pivotColumns(app: App, services: BudgetServices, model: PivotModel, onFold: (node: string) => void): PivotColumns {
  const { t } = app;
  const formats = app.formats();
  const show = (cents: number | null): string => formatCents(cents, { group: formats.group, decimal: formats.decimal });
  const ids = model.columns.map((_column, index) => columnId(index));
  const byId = new Map(ids.map((id, index) => [id, index]));
  const label: GridColumn<PivotRow> = {
    id: LABEL_ID, title: model.rowsTitle, kind: 'text', width: 320, pin: 'left', sortable: false, filterable: false,
    value: (row) => row.label,
    indent: (row) => row.indent,
    render: (row, text): JSX.Element => (
      <span class="pivot-label">
        {row.node ? (
          <button
            type="button" class="pivot-fold" aria-expanded={!row.folded} aria-label={t(row.folded ? 'budget.pivot.expand' : 'budget.pivot.collapse', { label: text })}
            data-testid="pivot-fold" onClick={(event) => { event.stopPropagation(); onFold(row.node!); }} onDblClick={(event) => event.stopPropagation()}
          >{row.folded ? '▸' : '▾'}</button>
        ) : <span class="pivot-fold pivot-fold--none" />}
        <span class="pivot-label__text">{text}</span>
      </span>
    ),
  };
  const amounts = model.columns.map((column, index): GridColumn<PivotRow> => ({
    id: ids[index]!, title: model.headers[index] ?? '', kind: 'money', width: column.kind === 'month' ? 104 : 116, sortable: false, filterable: false, aggregate: false, series: false,
    value: (row) => (row.role === 'structure' ? null : cellAmount(model, row, index)),
    text: (row) => (row.role === 'structure' ? '' : show(cellAmount(model, row, index))),
    editText: (row) => formatCents(cellAmount(model, row, index)),
    // A cell the view locks may belong to another feature (a total typed, the draft of the snapshot): it is asked before the cell is locked.
    editable: (row) => { const cell = pivotCell(services, model, row, index); const own = cell.rule.mode === 'locked' ? cellExtension(services, model, row, index) : undefined; return own?.locked ?? (cell.rule.mode !== 'locked' || own ? true : cell.reason); },
    // R-BUD-09: blank is "no entry" (it deletes), 0 is an amount; a text that is no number is refused before anything is written.
    parse: (typed) => { const read = parseMoney(typed); return read.ok ? { ok: true, value: read.cents } : { ok: false, problem: app.say(budgetRefusal('BUD_AMOUNT_NOT_NUMERIC')) }; },
  }));
  const total: GridColumn<PivotRow> = {
    id: TOTAL_ID, title: t('budget.column.rowTotal'), kind: 'money', width: 124, sortable: false, filterable: false, aggregate: false,
    value: (row) => (row.role === 'structure' ? null : row.amounts.total),
    text: (row) => (row.role === 'structure' ? '' : show(row.amounts.total)),
    editable: () => t('budget.pivot.lock.total'),
  };
  return { columns: [label, ...amounts, total], indexOf: (id) => byId.get(id) ?? -1, ids: [LABEL_ID, ...ids, TOTAL_ID] };
}

/** C-BUD-47: a negative amount reads in red (its sign says it too), in a month and in the total of its row. */
export function isNegativeCell(model: PivotModel, columns: PivotColumns, row: PivotRow, id: string): boolean {
  if (row.role === 'structure') return false;
  const index = columns.indexOf(id);
  const amount = id === TOTAL_ID ? row.amounts.total : index >= 0 ? cellAmount(model, row, index) : null;
  return typeof amount === 'number' && amount < 0;
}

/** The look of a cell: an amount that can be typed, a row that adds up, a label of group. */
export function cellClassOf(services: BudgetServices, model: PivotModel, columns: PivotColumns, row: PivotRow, id: string): string | undefined {
  const index = columns.indexOf(id);
  const negative = isNegativeCell(model, columns, row, id) ? 'pivot-cell--negative' : '';
  if (index < 0) return negative || undefined;
  const taken = pivotCell(services, model, row, index).rule.mode !== 'locked' ? { marked: false } : cellExtension(services, model, row, index);
  const classes = [taken ? 'pivot-cell--entry' : '', taken?.marked ? 'pivot-cell--marked' : '', negative].filter((name) => name !== '');
  return classes.length > 0 ? classes.join(' ') : undefined;
}

export const rowClassOf = (row: PivotRow): string => `pivot-row pivot-row--${row.role}${row.notBrokenDown ? ' pivot-row--own' : ''}`;
