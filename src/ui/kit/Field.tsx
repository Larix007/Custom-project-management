// A field of a form: label, control, help and error. The error is a text
// with an icon, tied to the control for assistive technologies.
import type { ComponentChildren, JSX } from 'preact';
import { useT } from './context';
import { Icon } from './icons';

export interface FieldProps {
  /** Id of the control: the label points to it; "<id>-error" and "<id>-help" describe it. */
  id: string;
  label: string;
  required?: boolean;
  /** The control cannot be changed here (locked in edit mode, read-only). */
  locked?: boolean | string;
  help?: string;
  error?: string;
  children: ComponentChildren;
  class?: string;
}

export function describedBy(id: string, props: { help?: string; error?: string }): string | undefined {
  const ids = [props.error ? `${id}-error` : '', props.help ? `${id}-help` : ''].filter(Boolean);
  return ids.length > 0 ? ids.join(' ') : undefined;
}

export function Field({ id, label, required, locked, help, error, children, class: extra }: FieldProps): JSX.Element {
  const t = useT();
  return (
    <div class={`field${extra ? ` ${extra}` : ''}`} data-field={id}>
      <label class="field__label" for={id}>
        {label}
        {required ? <span class="field__required" aria-hidden="true">*</span> : null}
        {locked ? (
          <span class="field__lock" title={typeof locked === 'string' ? locked : t('form.locked')}>
            <Icon name="lock" size="sm" title={typeof locked === 'string' ? locked : t('form.locked')} />
          </span>
        ) : null}
      </label>
      {children}
      {error ? (
        <div class="field__error" id={`${id}-error`} role="alert">
          <Icon name="warning" size="sm" />
          <span>{error}</span>
        </div>
      ) : null}
      {help ? <div class="field__help" id={`${id}-help`}>{help}</div> : null}
    </div>
  );
}
