// Status pill (a dot and a label) and progress bar.
import type { JSX } from 'preact';

export type Tone = 'neutral' | 'accent' | 'green' | 'orange' | 'red';

export interface PillProps {
  label: string;
  tone?: Tone;
  /** A colour of the pack (phase, status): it tints the dot; the label stays readable ink. */
  color?: string;
  /** Struck through with a hollow dot: an inactive or cancelled state, readable without colour. */
  off?: boolean;
  outline?: boolean;
  title?: string;
}

export function Pill({ label, tone = 'neutral', color, off = false, outline = false, title }: PillProps): JSX.Element {
  const classes = ['pill', tone !== 'neutral' ? `pill--${tone}` : '', off ? 'pill--off' : '', outline ? 'pill--outline' : '']
    .filter(Boolean).join(' ');
  return (
    <span class={classes} title={title}>
      <span class="pill__dot" style={color && !off ? { background: color } : undefined} aria-hidden="true" />
      <span class="pill__label">{label}</span>
    </span>
  );
}

export interface ProgressBarProps {
  /** 0..100; clamped. */
  value: number;
  tone?: 'accent' | 'green' | 'orange';
  label?: string;
  showValue?: boolean;
}

export function ProgressBar({ value, tone = 'accent', label, showValue = true }: ProgressBarProps): JSX.Element {
  const percent = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  return (
    <div class={`progress${tone !== 'accent' ? ` progress--${tone}` : ''}`}>
      <div
        class="progress__track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)}
        aria-label={label}
      >
        <div class="progress__bar" style={{ width: `${percent}%` }} />
      </div>
      {showValue ? <span class="progress__value">{Math.round(percent)} %</span> : null}
    </div>
  );
}
