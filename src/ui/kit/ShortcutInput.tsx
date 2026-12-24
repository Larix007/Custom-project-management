// A box that takes a keyboard shortcut: the user presses the keys, the box
// shows their canonical writing ("Ctrl+Shift+K"). Escape leaves it unchanged,
// Backspace or Delete alone empties it (no shortcut).
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { shortcutOfKey } from '../../application/commands';
import { useT } from './context';

export interface ShortcutInputProps {
  value: string;
  /** "" for no shortcut. */
  onChange(shortcut: string): void;
  label: string;
  disabled?: boolean;
  invalid?: boolean;
  testId?: string;
}

export function ShortcutInput({ value, onChange, label, disabled, invalid, testId }: ShortcutInputProps): JSX.Element {
  const t = useT();
  const [listening, setListening] = useState(false);
  return (
    <input
      type="text" class="input shortcut-input" readOnly value={listening ? t('shortcuts.press') : value || t('shortcuts.none')}
      aria-label={label} aria-invalid={invalid ? 'true' : undefined} disabled={disabled} data-testid={testId} data-shortcut={value}
      onFocus={() => setListening(true)} onBlur={() => setListening(false)}
      onKeyDown={(event) => {
        if (event.key === 'Tab') return;
        event.preventDefault();
        event.stopPropagation();
        if (event.key === 'Escape') {
          event.currentTarget.blur();
          return;
        }
        const plain = !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey;
        if (plain && (event.key === 'Backspace' || event.key === 'Delete')) {
          onChange('');
          return;
        }
        const shortcut = shortcutOfKey(event);
        if (shortcut) onChange(shortcut);
      }}
    />
  );
}
