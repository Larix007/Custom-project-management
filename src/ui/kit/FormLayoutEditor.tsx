// The editor of the arrangement of a generated form (architecture § 8 bis D):
// the order of the fields, the group each one is under, the fields left out.
// It edits a layout and hands every change back: the caller stores it (for
// the workspace, or for one user). The fields are a table like another
// (§ 8 bis B): groups typed, pasted or filled down, boxes ticked — one
// gesture of the grid is one change handed back; the order has its buttons.
import type { JSX } from 'preact';
import { arrangeFields, moveField, setFieldGroup, setFieldHidden } from '../../domain/config/form-layout';
import type { FormLayout } from '../../domain/model/pack';
import type { EntityDef } from '../../domain/model/schema';
import { IconButton } from './Button';
import { useT } from './context';
import { checkColumn, DataGrid, type EditBatch, type GridColumn } from './grid';

export interface FormLayoutEditorProps {
  def: EntityDef;
  layout: FormLayout;
  onChange(layout: FormLayout): void;
  /** Why nothing can be changed. */
  locked?: string;
  testId?: string;
}

type LayoutRow = ReturnType<typeof arrangeFields>[number] & { index: number };

export function FormLayoutEditor({ def, layout, onChange, locked, testId = 'form-layout' }: FormLayoutEditorProps): JSX.Element {
  const t = useT();
  const rows: LayoutRow[] = arrangeFields(def, layout).map((row, index) => ({ ...row, index }));
  const columns: GridColumn<LayoutRow>[] = [
    {
      id: 'field', title: t('layout.field'), kind: 'text', width: 240, value: (row) => `${row.field.label}${row.field.required ? ' *' : ''}`,
      render: (row, text) => <span class={row.hidden ? 'muted' : undefined}>{text}</span>,
    },
    {
      id: 'group', title: t('layout.group'), kind: 'text', width: 220, editable: () => locked ?? true, value: (row) => row.group,
      parse: (typed) => (typed.trim().length > 60 ? { ok: false, problem: t('grid.tooLong', { max: 60 }) } : { ok: true, value: typed.trim() }),
    },
    // A required field is always shown.
    checkColumn<LayoutRow>({ id: 'shown', title: t('layout.shown'), width: 110, value: (row) => !row.hidden, editable: (row) => locked ?? (row.canHide ? true : t('layout.required')) }, t),
  ];
  const edit = (batch: EditBatch<LayoutRow>): void => {
    let next = layout;
    for (const cell of batch.edits) {
      next = cell.columnId === 'group' ? setFieldGroup(def, next, cell.rowId, String(cell.value ?? '')) : setFieldHidden(def, next, cell.rowId, cell.value !== true);
    }
    onChange(next);
  };
  return (
    <div class="layout-editor" data-testid={testId}>
      <DataGrid<LayoutRow>
        testId={`${testId}-grid`} label={t('layout.field')} columns={columns} rows={rows} rowId={(row) => row.field.key} selectable={false}
        embedded={{ maxRows: 14 }} stateKey="kit.formLayout" sortable={false} features={{ group: false }} onEdit={locked === undefined ? edit : undefined}
        rowAttributes={(row) => ({ 'data-testid': 'layout-row', 'data-field': row.field.key, 'data-hidden': row.hidden ? 'true' : 'false' })}
        rowActionsShown="always" rowActionsWidth={76}
        rowActions={(row) => (
          <>
            <IconButton
              size="sm" icon="arrowUp" label={t('layout.moveUp', { field: row.field.label })} disabled={locked ?? row.index === 0}
              onClick={() => onChange(moveField(def, layout, row.field.key, -1))} data-testid="layout-up"
            />
            <IconButton
              size="sm" icon="arrowDown" label={t('layout.moveDown', { field: row.field.label })} disabled={locked ?? row.index === rows.length - 1}
              onClick={() => onChange(moveField(def, layout, row.field.key, 1))} data-testid="layout-down"
            />
          </>
        )}
      />
    </div>
  );
}
