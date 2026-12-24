// What a cell shows, by the kind of its column: a check box for a yes/no, a
// swatch for a colour, the text otherwise — unless the column draws its own
// content. The text is always what is copied, filtered and found.
import type { ComponentChildren, JSX } from 'preact';
import { isNumericKind } from '../../../domain/records/entry';
import { Icon } from '../icons';
import type { GridColumn } from './types';

const INDENT_STEP = 18;

export function alignOf<R>(column: GridColumn<R>): 'left' | 'right' | 'center' {
  return column.align ?? (isNumericKind(column.kind) ? 'right' : column.kind === 'bool' ? 'center' : 'left');
}

export function alignClass<R>(column: GridColumn<R>): string {
  const align = alignOf(column);
  return align === 'right' ? ' grid__cell--numeric' : align === 'center' ? ' grid__cell--center' : '';
}

/** The content of a cell that is not being edited. */
export function renderCell<R>(column: GridColumn<R>, row: R, text: string, editable: boolean): ComponentChildren {
  let shown: ComponentChildren;
  if (column.render) shown = column.render(row, text);
  else if (column.kind === 'bool') {
    return (
      <input
        type="checkbox" data-bool="" tabIndex={-1} checked={column.value(row) === true} disabled={!editable}
        aria-label={`${column.title}: ${text}`} readOnly
        // The grid toggles the value on the press (one edit batch); the click itself must not flip the box a second time.
        onClick={(event) => event.preventDefault()}
      />
    );
  } else if (column.kind === 'color' && text.length > 0) {
    shown = (
      <span class="grid__swatch">
        <span class="grid__swatch-dot" style={{ background: text }} aria-hidden="true" />
        <span>{text}</span>
      </span>
    );
  } else shown = text;
  if (!column.indent) return shown;
  const depth = column.indent(row);
  return (
    <span class="grid__indent" style={{ paddingLeft: `${depth * INDENT_STEP}px` }}>
      {depth > 0 ? <Icon name="subItem" size="sm" class="grid__indent-mark" /> : null}
      <span>{shown}</span>
    </span>
  );
}

/** The chevron and the label of a group header: "Phase: Design (12)". */
export function GroupLabel(props: { groupKey: string; depth: number; title: string; text: string; count: number; collapsed: boolean; toggleLabel: string }): JSX.Element {
  return (
    <span class="grid__group-label" style={{ paddingLeft: `${props.depth * INDENT_STEP}px` }}>
      <button
        type="button" class="grid__group-toggle" tabIndex={-1} data-group-toggle={props.groupKey} aria-expanded={props.collapsed ? 'false' : 'true'}
        aria-label={props.toggleLabel} title={props.toggleLabel}
      >
        <Icon name={props.collapsed ? 'chevronRight' : 'chevronDown'} size="sm" />
      </button>
      <span class="grid__group-title">{props.title}</span>
      <strong>{props.text}</strong>
      <span class="grid__group-count">{props.count}</span>
    </span>
  );
}
