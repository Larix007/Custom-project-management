// The rows of the grid: only those in view are drawn, two spacer rows stand
// for the others; then the inline "add" row.
import type { JSX, TargetedMouseEvent } from 'preact';
import { useState } from 'preact/hooks';
import { isNumericKind } from '../../../core/records/entry';
import { useT } from '../context';
import { Icon } from '../icons';
import { cellText, editableState } from './edits';
import { GridCellEditor } from './GridCellEditor';
import type { RowWindow } from './layout';
import { isRowSelected, isSelected, selectedRows, type Bounds, type Selection } from './selection';
import type { GridColumn, GridProps } from './types';

export interface EditingCell {
  row: number;
  col: number;
  text: string;
  selectAll: boolean;
}

export interface GridBodyProps<R> {
  grid: GridProps<R>;
  viewRows: readonly R[];
  window: RowWindow;
  rowHeight: number;
  offsets: readonly number[];
  frozenCount: number;
  gutter: boolean;
  selection: Selection;
  bounds: Bounds;
  editing: EditingCell | null;
  commitText: { current: (() => string) | null };
  idPrefix: string;
  emptyText: string;
  onEditText(text: string): void;
  onEditorPick(value: string): void;
  onEditorBlur(): void;
  onEditorCancel(): void;
  onMouseDown(event: TargetedMouseEvent<HTMLTableSectionElement>): void;
  onMouseOver(event: TargetedMouseEvent<HTMLTableSectionElement>): void;
  onDblClick(event: TargetedMouseEvent<HTMLTableSectionElement>): void;
  onContextMenu(event: TargetedMouseEvent<HTMLTableSectionElement>): void;
  onAdded(): void;
}

function alignOf<R>(column: GridColumn<R>): string {
  const align = column.align ?? (isNumericKind(column.kind) ? 'right' : column.kind === 'bool' ? 'center' : 'left');
  return align === 'right' ? ' grid__cell--numeric' : align === 'center' ? ' grid__cell--center' : '';
}

export function GridBody<R>(props: GridBodyProps<R>): JSX.Element {
  const t = useT();
  const { grid, viewRows, window: win, selection, bounds, editing, frozenCount, offsets } = props;
  const columns = grid.columns;
  const span = columns.length + (props.gutter ? 1 : 0) + 1 + (grid.rowActions ? 1 : 0);
  const touched = new Set(selectedRows(selection));
  const hasSelection = selection.ranges.length > 0;
  const rows: JSX.Element[] = [];
  for (let index = win.start; index < win.end; index++) {
    const row = viewRows[index]!;
    const id = grid.rowId(row);
    const whole = isRowSelected(selection, index, bounds);
    const current = hasSelection && selection.anchor.row === index;
    rows.push(
      <tr
        key={id} role="row" aria-rowindex={index + 2} aria-selected={touched.has(index) ? 'true' : 'false'} data-row-id={id}
        class={`grid__row${whole ? ' grid__row--selected' : ''}${current ? ' grid__row--current' : ''}${grid.rowClass?.(row) ? ` ${grid.rowClass(row)}` : ''}`}
        style={{ height: `${props.rowHeight}px` }}
      >
        {props.gutter ? (
          <td class="grid__gutter grid__cell--frozen" data-r={index} style={{ left: 0 }}>
            <input type="checkbox" tabIndex={-1} checked={whole} aria-label={t('grid.selectRow')} readOnly />
          </td>
        ) : null}
        {columns.map((column, col) => {
          const frozen = col < frozenCount;
          const isEditing = editing !== null && editing.row === index && editing.col === col;
          const active = current && selection.anchor.col === col;
          const selected = !whole && isSelected(selection, index, col);
          const text = cellText(column, row);
          const editable = editableState(column, row) === true;
          const extra = grid.cellClass?.(row, column);
          const depth = column.indent?.(row) ?? 0;
          let content: JSX.Element | string | null;
          if (isEditing) {
            content = (
              <GridCellEditor
                kind={column.kind} text={editing.text} selectAll={editing.selectAll} choices={column.choices?.(row)}
                current={typeof column.value(row) === 'string' ? (column.value(row) as string) : undefined}
                commitText={props.commitText} label={column.title} numeric={isNumericKind(column.kind)}
                onText={props.onEditText} onPick={props.onEditorPick} onBlur={props.onEditorBlur} onCancel={props.onEditorCancel}
              />
            );
          } else if (column.kind === 'bool' && !column.render) {
            content = (
              <input
                type="checkbox" data-bool="" tabIndex={-1} checked={column.value(row) === true} disabled={!editable}
                aria-label={`${column.title}: ${text}`} readOnly
              />
            );
          } else {
            const shown = column.render ? column.render(row, text) : text;
            content = depth > 0 || column.indent ? (
              <span class="grid__indent" style={{ paddingLeft: `${depth * 18}px` }}>
                {depth > 0 ? <Icon name="subItem" size="sm" class="grid__indent-mark" /> : null}
                <span>{shown}</span>
              </span>
            ) : (shown as JSX.Element | string);
          }
          return (
            <td
              key={column.id} id={`${props.idPrefix}-c-${index}-${col}`} role="gridcell" data-r={index} data-c={col} data-column={column.id}
              aria-selected={active || selected || whole ? 'true' : 'false'} aria-readonly={editable ? undefined : 'true'}
              title={!isEditing && !column.render && text.length > 24 ? text : undefined}
              class={`grid__cell${alignOf(column)}${frozen ? ' grid__cell--frozen' : ''}${frozen && col === frozenCount - 1 ? ' grid__cell--frozen-last' : ''}`
                + `${selected ? ' grid__cell--selected' : ''}${active ? ' grid__cell--active' : ''}${isEditing ? ' grid__cell--editing' : ''}`
                + `${editable ? '' : ' grid__cell--readonly'}${extra ? ` ${extra}` : ''}`}
              style={frozen ? { left: `${offsets[col] ?? 0}px` } : undefined}
            >
              {content}
            </td>
          );
        })}
        <td class="grid__filler" data-r={index} />
        {grid.rowActions ? <td class="grid__actions"><div class="grid__actions-inner">{grid.rowActions(row)}</div></td> : null}
      </tr>,
    );
  }
  return (
    <>
      <tbody onMouseDown={props.onMouseDown} onMouseOver={props.onMouseOver} onDblClick={props.onDblClick} onContextMenu={props.onContextMenu}>
        {win.before > 0 ? <tr class="grid__spacer" aria-hidden="true"><td colSpan={span} style={{ height: `${win.before}px` }} /></tr> : null}
        {rows}
        {win.after > 0 ? <tr class="grid__spacer" aria-hidden="true"><td colSpan={span} style={{ height: `${win.after}px` }} /></tr> : null}
        {viewRows.length === 0 ? (
          <tr class="grid__spacer"><td colSpan={span}><div class="grid__empty">{props.emptyText}</div></td></tr>
        ) : null}
      </tbody>
      {grid.addRow ? <AddRow spec={grid.addRow} span={span} height={props.rowHeight} onProblem={grid.onProblem} onAdded={props.onAdded} /> : null}
    </>
  );
}

interface AddRowProps {
  spec: NonNullable<GridProps<unknown>['addRow']>;
  span: number;
  height: number;
  onProblem?(message: string): void;
  onAdded(): void;
}

/** Create in place: type a name, Enter adds the row and the line is ready for the next one. */
function AddRow({ spec, span, height, onProblem, onAdded }: AddRowProps): JSX.Element {
  const [text, setText] = useState('');
  const off = spec.disabled !== undefined;
  return (
    <tfoot>
      <tr class={`grid__add${off ? ' grid__add--off' : ''}`} style={{ height: `${height}px` }}>
        <td colSpan={span}>
          <div class="grid__add-inner" style={{ left: 0 }} data-grid-ignore="" title={spec.disabled}>
            <Icon name="plus" size="sm" />
            <input
              type="text" class="grid__add-input" value={text} placeholder={spec.placeholder} aria-label={spec.placeholder}
              disabled={off} autocomplete="off" data-testid="grid-add" data-escape-local={text.length > 0 ? '' : undefined}
              onInput={(event) => setText(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape' && text.length > 0) {
                  setText('');
                  event.stopPropagation();
                  event.preventDefault();
                  return;
                }
                if (event.key !== 'Enter' || text.trim().length === 0) return;
                event.preventDefault();
                const refusal = spec.onAdd(text.trim());
                // A refusal leaves what was typed in place.
                if (typeof refusal === 'string' && refusal.length > 0) {
                  onProblem?.(refusal);
                  return;
                }
                setText('');
                onAdded();
              }}
            />
          </div>
        </td>
      </tr>
    </tfoot>
  );
}
