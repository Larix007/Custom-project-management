// The rows of the grid: only the rows and the columns in view are drawn,
// spacers stand for the others; the rows and the columns frozen stay in
// place. Then the inline "add" row.
import type { ComponentChildren, JSX, TargetedMouseEvent } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { isNumericKind } from '../../../domain/records/entry';
import { Icon } from '../icons';
import { inkOn } from '../ink';
import { aggregateText } from './aggregate';
import { cellText, editableState } from './edits';
import { inRange } from './fill-plan';
import { GridCellEditor } from './GridCellEditor';
import type { GroupRow } from './grouping';
import type { ColumnWindow, RowWindow } from './layout';
import { alignClass, GroupLabel, renderCell } from './renderers';
import type { GridRuntime } from './runtime';
import { isRowSelected, isSelected, rangeEdges, type Range } from './selection';
import type { CellFormat, GridProps } from './types';

export interface GridBodyProps<R> {
  rt: GridRuntime<R>;
  rowWin: RowWindow;
  colWin: ColumnWindow;
  /** The cell that carries the fill handle. */
  handle: Range | null;
  commitText: { current: (() => string) | null };
  idPrefix: string;
  emptyText: string;
  onEditText(text: string): void;
  onEditorPick(value: string): void;
  onEditorBlur(): void;
  onMouseDown(event: TargetedMouseEvent<HTMLElement>): void;
  onDblClick(event: TargetedMouseEvent<HTMLElement>): void;
  onContextMenu(event: TargetedMouseEvent<HTMLElement>): void;
  onAdded(): void;
}

type CellStyle = Record<string, string | number | undefined>;

/** The tones the kit draws by itself; any other tone is only a state filters can keep. */
const KNOWN_TONES = new Set(['muted', 'strong', 'warn', 'good', 'bad', 'info']);

function formatStyle(format: CellFormat | undefined): CellStyle | undefined {
  if (!format || (!format.color && !format.background && !format.bold)) return undefined;
  // On a colour of its own (a rule of the user, a tone of the pack) the text keeps an ink that reads, in the light theme and in the dark one.
  return { color: format.color ?? (format.background ? inkOn(format.background) : undefined), background: format.background, fontWeight: format.bold ? 600 : undefined };
}

/**
 * The box of a row shows whether the row is selected, and the selection is made on the press (pointer.ts): the
 * click that follows must not tick it by itself, or a selected row would show an empty box.
 */
const keepChecked = (event: Event): void => event.preventDefault();

export function GridBody<R>(props: GridBodyProps<R>): JSX.Element {
  const { rt, rowWin, colWin, handle } = props;
  const { model, selection, editing, t } = rt;
  const { columns, metrics, leftCount, centerCount, bounds, display } = model;
  const grid = rt.props;
  const gutter = metrics.gutterWidth > 0;
  const frozenRows = Math.min(model.view.frozenRows, display.length);
  const touched = (index: number): boolean => rt.hasSelection && selection.ranges.some((range) => index >= range.top && index <= range.bottom);
  // The columns drawn: those frozen on the left, the window of the scrolling ones, those frozen on the right.
  const drawn: number[] = [];
  for (let col = 0; col < leftCount; col++) drawn.push(col);
  for (let col = leftCount + colWin.start; col < leftCount + colWin.end; col++) drawn.push(col);
  for (let col = leftCount + centerCount; col < columns.length; col++) drawn.push(col);
  const firstCenter = leftCount + colWin.start;
  const lastCenter = leftCount + colWin.end - 1;
  const span = (gutter ? 1 : 0) + drawn.length + (colWin.before > 0 ? 1 : 0) + (colWin.after > 0 ? 1 : 0) + 1 + (grid.rowActions ? 1 : 0);

  const stickyOf = (col: number, index: number): { cls: string; style: CellStyle | undefined } => {
    const top = index < frozenRows ? metrics.headerHeight + index * metrics.rowHeight : undefined;
    const lastFrozenRow = index === frozenRows - 1 ? ' grid__cell--frozen-row-last' : '';
    if (col < leftCount) {
      return { cls: ` grid__cell--frozen${col === leftCount - 1 ? ' grid__cell--frozen-last' : ''}${top !== undefined ? ` grid__cell--corner${lastFrozenRow}` : ''}`, style: { left: `${metrics.leftOffsets[col] ?? 0}px`, top: top !== undefined ? `${top}px` : undefined } };
    }
    if (col >= leftCount + centerCount) {
      const at = col - leftCount - centerCount;
      return { cls: ` grid__cell--frozen${at === 0 ? ' grid__cell--frozen-first' : ''}${top !== undefined ? ` grid__cell--corner${lastFrozenRow}` : ''}`, style: { right: `${metrics.rightOffsets[at] ?? 0}px`, top: top !== undefined ? `${top}px` : undefined } };
    }
    return top !== undefined ? { cls: ` grid__cell--frozen-row${lastFrozenRow}`, style: { top: `${top}px` } } : { cls: '', style: undefined };
  };

  const selectionClass = (index: number, col: number, whole: boolean): string => {
    if (!rt.hasSelection) return '';
    const active = selection.anchor.row === index && selection.anchor.col === col;
    const selected = isSelected(selection, index, col);
    let cls = active ? ' grid__cell--active' : '';
    if (selected) {
      const edges = rangeEdges(selection, index, col);
      cls += `${whole && !active ? '' : ' grid__cell--selected'}${edges.top ? ' grid__cell--et' : ''}${edges.bottom ? ' grid__cell--eb' : ''}${edges.left ? ' grid__cell--el' : ''}${edges.right ? ' grid__cell--er' : ''}`;
    }
    if (inRange(rt.fillPreview, index, col)) cls += ' grid__cell--fill';
    return cls;
  };

  const handleAt = (index: number, col: number): JSX.Element | null => (handle && handle.bottom === index && handle.right === col
    ? <span class="grid__fill-handle" data-fill-handle="" title={t('grid.fillHandle')} aria-hidden="true" /> : null);

  const gap = (width: number, index: number, key: string, top: number | undefined): JSX.Element | null => (width > 0
    ? <td key={key} class={`grid__gap${top !== undefined ? ' grid__cell--frozen-row' : ''}`} data-r={index} style={top !== undefined ? { top: `${top}px` } : undefined} aria-hidden="true" /> : null);

  const dataCell = (row: R, index: number, col: number, whole: boolean): JSX.Element => {
    const column = columns[col]!;
    const isEditing = editing !== null && editing.row === index && editing.col === col;
    const text = cellText(column, row);
    const state = editableState(column, row);
    const editable = rt.writable && state === true;
    const format = model.format?.(row, column);
    const extra = grid.cellClass?.(row, column);
    const sticky = stickyOf(col, index);
    let content: ComponentChildren;
    if (isEditing && column.editor) {
      content = column.editor({ row, text: editing.text, setText: props.onEditText, commit: props.onEditorPick, cancel: rt.stopEdit });
    } else if (isEditing) {
      const value = column.value(row);
      content = (
        <GridCellEditor
          kind={column.kind} text={editing.text} selectAll={editing.selectAll} choices={column.choices?.(row)}
          current={typeof value === 'string' ? value : undefined} commitText={props.commitText} label={column.title}
          numeric={isNumericKind(column.kind)} onText={props.onEditText} onPick={props.onEditorPick} onBlur={props.onEditorBlur} onCancel={rt.stopEdit}
        />
      );
    } else content = renderCell(column, row, text, editable);
    const selected = rt.hasSelection && (whole || isSelected(selection, index, col));
    return (
      <td
        key={column.id} id={`${props.idPrefix}-c-${index}-${col}`} role="gridcell" aria-colindex={col + 1} data-r={index} data-c={col} data-column={column.id}
        aria-selected={selected ? 'true' : 'false'} aria-readonly={editable ? undefined : 'true'}
        aria-description={format?.label}
        title={isEditing ? undefined : typeof state === 'string' && state.length > 0 ? state : !column.render && text.length > 24 ? text : undefined}
        class={`grid__cell${alignClass(column)}${sticky.cls}${selectionClass(index, col, whole)}${isEditing ? ' grid__cell--editing' : ''}`
          + `${editable ? '' : ' grid__cell--readonly'}${format?.tone && KNOWN_TONES.has(format.tone) ? ` grid__cell--${format.tone}` : ''}${extra ? ` ${extra}` : ''}`}
        style={sticky.style || format ? { ...formatStyle(format), ...sticky.style } : undefined}
      >
        {content}
        {handleAt(index, col)}
      </td>
    );
  };

  const groupCells = (group: GroupRow, index: number): JSX.Element[] => {
    const cells: JSX.Element[] = [];
    const title = model.columnById.get(group.columnId)?.title ?? group.columnId;
    // The label takes the first cells of its section that carry no subtotal.
    const sectionEnd = leftCount > 0 ? leftCount : lastCenter + 1;
    let labelSpan = 0;
    if (leftCount > 0 || colWin.start === 0) {
      labelSpan = 1;
      while (labelSpan < sectionEnd && group.totals[columns[labelSpan]!.id] === undefined) labelSpan += 1;
    }
    for (const col of drawn) {
      if (col === firstCenter) {
        const before = gap(colWin.before, index, 'gap-before', index < frozenRows ? metrics.headerHeight + index * metrics.rowHeight : undefined);
        if (before) cells.push(before);
      }
      if (col > 0 && col < labelSpan) continue;
      const column = columns[col]!;
      const sticky = stickyOf(col, index);
      const total = group.totals[column.id];
      const subtotal = model.subtotals.find((item) => item.columnId === column.id);
      const label = col === 0 && labelSpan > 0;
      cells.push(
        <td
          key={column.id} id={`${props.idPrefix}-c-${index}-${col}`} role="gridcell" aria-colindex={col + 1} data-r={index} data-c={col} data-column={column.id}
          colSpan={label && labelSpan > 1 ? labelSpan : undefined} aria-readonly="true"
          class={`grid__cell grid__cell--group${label ? '' : alignClass(column)}${sticky.cls}${selectionClass(index, col, false)}`} style={sticky.style}
        >
          {label ? (
            <GroupLabel
              groupKey={group.key} depth={group.depth} title={title} text={group.text === '' ? t('grid.blank') : group.text} count={group.count}
              collapsed={group.collapsed} toggleLabel={t(group.collapsed ? 'grid.group.expand' : 'grid.group.collapse')}
            />
          ) : total !== undefined && total !== null && subtotal ? (
            <span title={t(`grid.agg.${subtotal.aggregate}`)}>{aggregateText(total, column.kind, subtotal.aggregate)}</span>
          ) : null}
        </td>,
      );
    }
    return cells;
  };

  const renderRow = (index: number): JSX.Element => {
    const item = display[index]!;
    const id = model.idAt(index)!;
    const frozenTop = index < frozenRows ? metrics.headerHeight + index * metrics.rowHeight : undefined;
    const whole = rt.hasSelection && isRowSelected(selection, index, bounds);
    const current = rt.hasSelection && selection.anchor.row === index;
    const isData = item.kind === 'data';
    const rowClass = isData ? grid.rowClass?.(item.row) : undefined;
    let cells: JSX.Element[];
    if (isData) {
      cells = [];
      for (const col of drawn) {
        if (col === firstCenter) {
          const before = gap(colWin.before, index, 'gap-before', frozenTop);
          if (before) cells.push(before);
        }
        cells.push(dataCell(item.row, index, col, whole));
      }
    } else cells = groupCells(item, index);
    // The gap that stands for the scrolling columns after the window goes before the filler.
    const after = gap(colWin.after, index, 'gap-after', frozenTop);
    const rightStart = cells.length - model.rightCount;
    const tail = model.rightCount > 0 ? cells.splice(rightStart, model.rightCount) : [];
    const stickyRow = frozenTop !== undefined ? { top: `${frozenTop}px` } : undefined;
    return (
      <tr
        key={id} role="row" aria-rowindex={index + 2} aria-selected={touched(index) ? 'true' : 'false'} aria-level={isData ? undefined : item.depth + 1}
        aria-expanded={isData ? undefined : item.collapsed ? 'false' : 'true'}
        {...(isData ? grid.rowAttributes?.(item.row) : undefined)}
        data-row-id={isData ? id : undefined} data-group={isData ? undefined : item.key}
        class={`grid__row${isData ? '' : ' grid__row--group'}${whole ? ' grid__row--selected' : ''}${current ? ' grid__row--current' : ''}${frozenTop !== undefined ? ' grid__row--frozen' : ''}${rowClass ? ` ${rowClass}` : ''}`}
        style={{ height: `${metrics.rowHeight}px` }}
      >
        {gutter ? (
          <td class={`grid__gutter grid__cell--frozen${frozenTop !== undefined ? ' grid__cell--corner' : ''}`} role="presentation" data-r={index} style={{ left: 0, top: stickyRow?.top }}>
            {isData ? <input type="checkbox" tabIndex={-1} checked={whole} aria-label={t('grid.selectRow')} readOnly onClick={keepChecked} /> : null}
          </td>
        ) : null}
        {cells}
        {after}
        <td class={`grid__filler${frozenTop !== undefined ? ' grid__cell--frozen-row' : ''}`} data-r={index} style={stickyRow} />
        {tail}
        {grid.rowActions ? (
          <td class={`grid__actions${grid.rowActionsShown === 'always' ? ' grid__actions--always' : ''}${frozenTop !== undefined ? ' grid__cell--corner' : ''}`} style={stickyRow}>
            {isData ? <div class="grid__actions-inner">{grid.rowActions(item.row)}</div> : null}
          </td>
        ) : null}
      </tr>
    );
  };

  const rows: JSX.Element[] = [];
  for (let index = 0; index < frozenRows; index++) rows.push(renderRow(index));
  const start = Math.max(rowWin.start, frozenRows);
  for (let index = start; index < rowWin.end; index++) rows.push(renderRow(index));
  const before = (start - frozenRows) * metrics.rowHeight;
  return (
    <>
      <tbody onMouseDown={props.onMouseDown} onDblClick={props.onDblClick} onContextMenu={props.onContextMenu}>
        {rows.slice(0, frozenRows)}
        {before > 0 ? <tr class="grid__spacer" aria-hidden="true"><td colSpan={span} style={{ height: `${before}px` }} /></tr> : null}
        {rows.slice(frozenRows)}
        {rowWin.after > 0 ? <tr class="grid__spacer" aria-hidden="true"><td colSpan={span} style={{ height: `${rowWin.after}px` }} /></tr> : null}
        {display.length === 0 ? (
          <tr class="grid__spacer"><td colSpan={span}><div class="grid__empty">{props.emptyText}</div></td></tr>
        ) : null}
      </tbody>
      {grid.addRow ? <AddRow spec={grid.addRow} span={span} height={metrics.rowHeight} onProblem={rt.say} onAdded={props.onAdded} /> : null}
    </>
  );
}

interface AddRowProps {
  spec: NonNullable<GridProps<unknown>['addRow']>;
  span: number;
  height: number;
  onProblem(message: string): void;
  onAdded(): void;
}

/** Create in place: type a name, Enter adds the row and the line is ready for the next one. */
function AddRow({ spec, span, height, onProblem, onAdded }: AddRowProps): JSX.Element {
  const [text, setText] = useState('');
  const off = spec.disabled !== undefined;
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (spec.place) input.current?.focus(); }, [spec.place?.key]);
  const line = (content: JSX.Element): JSX.Element => (
    <tfoot>
      <tr class={`grid__add${off ? ' grid__add--off' : ''}`} style={{ height: `${height}px` }}>
        <td colSpan={span}><div class="grid__add-inner" style={{ left: 0 }} data-grid-ignore="" title={spec.disabled}>{content}</div></td>
      </tr>
    </tfoot>
  );
  if (spec.onOpen) {
    return line(
      <button type="button" class="grid__add-open" disabled={off} onClick={() => spec.onOpen?.()} data-testid="grid-add-open">
        <Icon name="plus" size="sm" /> {spec.placeholder}
      </button>,
    );
  }
  return line(
    <>
      <Icon name="plus" size="sm" />
      <input
        ref={input} type="text" class="grid__add-input" value={text} placeholder={spec.placeholder} aria-label={spec.placeholder}
        disabled={off} autocomplete="off" data-testid="grid-add" data-escape-local={text.length > 0 || spec.place ? '' : undefined}
        onInput={(event) => setText(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && (text.length > 0 || spec.place)) {
            if (text.length > 0) setText('');
            else spec.place?.onLeave();
            event.stopPropagation();
            event.preventDefault();
            return;
          }
          if (event.key !== 'Enter' || text.trim().length === 0) return;
          event.preventDefault();
          const refusal = spec.onAdd(text.trim());
          // A refusal leaves what was typed in place.
          if (typeof refusal === 'string' && refusal.length > 0) {
            onProblem(refusal);
            return;
          }
          setText('');
          onAdded();
        }}
      />
    </>,
  );
}
