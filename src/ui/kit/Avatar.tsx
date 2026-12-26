// The initials of a user on his colour, and the swatches a colour is picked from.
import type { JSX } from 'preact';
import { inkOn } from './ink';

export function Avatar({ initials, color, size, title }: { initials: string; color: string; size?: 'lg'; title?: string }): JSX.Element {
  return <span class={`avatar${size === 'lg' ? ' avatar--lg' : ''}`} style={{ background: color, color: inkOn(color) }} title={title} aria-hidden="true">{initials}</span>;
}

export function Swatches({ colors, value, onChange, label }: { colors: readonly string[]; value: string; onChange(color: string): void; label: string }): JSX.Element {
  return (
    <div class="swatches" role="group" aria-label={label}>
      {colors.map((color) => (
        <button
          key={color} type="button" class="swatches__item" style={{ background: color }} aria-label={color} title={color}
          aria-pressed={color.toLowerCase() === value.toLowerCase() ? 'true' : 'false'} onClick={() => onChange(color)}
        />
      ))}
    </div>
  );
}
