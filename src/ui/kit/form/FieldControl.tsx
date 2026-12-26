// The control of one field of a form, chosen by the kind of the field.
import type { JSX } from 'preact';
import type { FieldDef } from '../../../domain/model/schema';
import { emptyRefLabel } from '../../../domain/records/refs';
import type { Choice, NewChoice } from '../choices';
import { ColorInput, DateInput, MoneyInput, NumberInput, TextInput } from '../inputs';
import { Toggle } from '../Segmented';
import { MultiSelect, Select } from '../Select';

export interface FieldControlProps {
  id: string;
  field: FieldDef;
  /** The entry of the draft: typed text, picked value(s) or checked state. */
  entry: unknown;
  onEntry(entry: unknown): void;
  /** Choices of a list or reference field. */
  choices?: readonly Choice[];
  /** Adds to the list a reference field chooses from. */
  create?: NewChoice;
  invalid: boolean;
  /** The field must be filled, and the form can be changed. */
  required?: boolean;
  describedBy?: string;
  autoFocus?: boolean;
  yes: string;
  no: string;
}

export function FieldControl({ id, field, entry, onEntry, choices, create, invalid, required, describedBy, autoFocus, yes, no }: FieldControlProps): JSX.Element {
  const text = typeof entry === 'string' ? entry : '';
  const common = { id, value: text, onInput: onEntry, invalid, required, describedBy, autoFocus, name: field.key };
  switch (field.kind) {
    case 'bool':
      return <Toggle id={id} checked={entry === true} onChange={onEntry} label={entry === true ? yes : no} />;
    case 'list': case 'ref':
      return (
        <Select
          id={id} choices={choices ?? []} value={typeof entry === 'string' && entry.length > 0 ? entry : null} onChange={onEntry}
          invalid={invalid} required={required} label={field.label} describedBy={describedBy} clearable={field.required !== true}
          placeholder={field.kind === 'ref' ? emptyRefLabel(field) : undefined} create={create}
        />
      );
    case 'multilist': case 'multiref':
      return (
        <MultiSelect
          id={id} choices={choices ?? []} value={Array.isArray(entry) ? (entry as string[]) : []} onChange={onEntry}
          invalid={invalid} required={required} label={field.label} describedBy={describedBy} create={create}
        />
      );
    case 'integer': case 'number': case 'percent':
      return <NumberInput {...common} />;
    case 'money':
      return <MoneyInput {...common} />;
    case 'date':
      return <DateInput {...common} />;
    case 'month':
      return <TextInput {...common} placeholder="yyyy-mm" />;
    case 'color':
      return <ColorInput {...common} />;
    case 'longtext':
      return <TextInput {...common} multiline />;
    default:
      return <TextInput {...common} />;
  }
}
