// Segmented choice (a few exclusive options) and on/off toggle.
import type { JSX, TargetedKeyboardEvent } from 'preact';
import { useT } from './context';

export interface SegmentedOption<V extends string> {
  value: V;
  label: string;
}

export interface SegmentedProps<V extends string> {
  options: readonly SegmentedOption<V>[];
  value: V;
  onChange(value: V): void;
  label: string;
}

export function Segmented<V extends string>({ options, value, onChange, label }: SegmentedProps<V>): JSX.Element {
  const move = (event: TargetedKeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const index = options.findIndex((option) => option.value === value);
    const next = options[(index + (event.key === 'ArrowRight' ? 1 : options.length - 1)) % options.length];
    if (next) onChange(next.value);
    event.preventDefault();
  };
  return (
    <div class="segmented" role="radiogroup" aria-label={label} onKeyDown={move}>
      {options.map((option) => (
        <button
          key={option.value} type="button" role="radio" class="segmented__option"
          aria-checked={option.value === value ? 'true' : 'false'} tabIndex={option.value === value ? 0 : -1}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export interface ToggleProps {
  checked: boolean;
  onChange(checked: boolean): void;
  label: string;
  /** Hides the visible label (it stays the accessible name). */
  hideLabel?: boolean;
  disabled?: boolean;
  id?: string;
}

/** The state is written next to the switch: it is never carried by the colour alone. */
export function Toggle({ checked, onChange, label, hideLabel = false, disabled = false, id }: ToggleProps): JSX.Element {
  const t = useT();
  return (
    <label class="toggle">
      <input
        id={id} type="checkbox" role="switch" checked={checked} disabled={disabled} aria-label={hideLabel ? label : undefined}
        onChange={(event) => onChange(event.currentTarget.checked)}
      />
      <span class="toggle__track" aria-hidden="true" />
      {hideLabel ? <span class="toggle__state">{checked ? t('kit.on') : t('kit.off')}</span> : <span>{label}</span>}
    </label>
  );
}
