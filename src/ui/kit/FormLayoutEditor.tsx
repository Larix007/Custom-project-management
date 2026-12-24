// The editor of the arrangement of a generated form (architecture § 8 bis D):
// the order of the fields, the group each one is under, the fields left out.
// It edits a layout and hands every change back: the caller stores it (for
// the workspace, or for one user). Every control is a button or an input:
// the arrangement is done from the keyboard as well.
import type { JSX } from 'preact';
import { arrangeFields, moveField, setFieldGroup, setFieldHidden } from '../../domain/config/form-layout';
import type { FormLayout } from '../../domain/model/pack';
import type { EntityDef } from '../../domain/model/schema';
import { IconButton } from './Button';
import { useT } from './context';
import { Toggle } from './Segmented';

export interface FormLayoutEditorProps {
  def: EntityDef;
  layout: FormLayout;
  onChange(layout: FormLayout): void;
  /** Why nothing can be changed. */
  locked?: string;
  testId?: string;
}

export function FormLayoutEditor({ def, layout, onChange, locked, testId = 'form-layout' }: FormLayoutEditorProps): JSX.Element {
  const t = useT();
  const rows = arrangeFields(def, layout);
  const groups = Array.from(new Set(rows.map((row) => row.group).filter((group) => group.length > 0)));
  const listId = `${testId}-groups`;
  return (
    <div class="layout-editor" data-testid={testId}>
      <datalist id={listId}>{groups.map((group) => <option key={group} value={group} />)}</datalist>
      <table class="table layout-editor__table">
        <thead>
          <tr>
            <th scope="col">{t('layout.field')}</th>
            <th scope="col">{t('layout.group')}</th>
            <th scope="col">{t('layout.shown')}</th>
            <th scope="col"><span class="sr-only">{t('layout.order')}</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.field.key} data-testid="layout-row" data-field={row.field.key} data-hidden={row.hidden ? 'true' : 'false'}>
              <th scope="row" class={row.hidden ? 'muted' : undefined}>{row.field.label}{row.field.required ? ' *' : ''}</th>
              <td>
                <input
                  type="text" class="input input--sm" value={row.group} list={listId} maxLength={60} disabled={locked !== undefined}
                  aria-label={t('layout.groupOf', { field: row.field.label })}
                  onChange={(event) => onChange(setFieldGroup(def, layout, row.field.key, event.currentTarget.value))}
                />
              </td>
              <td>
                <Toggle
                  checked={!row.hidden} label={t('layout.showField', { field: row.field.label })} hideLabel
                  disabled={locked !== undefined || !row.canHide}
                  onChange={(shown) => onChange(setFieldHidden(def, layout, row.field.key, !shown))}
                />
                {row.canHide ? null : <span class="muted layout-editor__note">{t('layout.required')}</span>}
              </td>
              <td class="layout-editor__moves">
                <IconButton
                  size="sm" icon="arrowUp" label={t('layout.moveUp', { field: row.field.label })} disabled={locked ?? index === 0}
                  onClick={() => onChange(moveField(def, layout, row.field.key, -1))} data-testid="layout-up"
                />
                <IconButton
                  size="sm" icon="arrowDown" label={t('layout.moveDown', { field: row.field.label })} disabled={locked ?? index === rows.length - 1}
                  onClick={() => onChange(moveField(def, layout, row.field.key, 1))} data-testid="layout-down"
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
