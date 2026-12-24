// Text-based inputs. Each one holds what the user TYPED (so that a refused
// entry stays on screen) and tidies it when the focus leaves, using the
// tolerant readings of core/util (R-SCH-21, R-SCH-85, C-APP-62).
import type { JSX, TargetedKeyboardEvent } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { parseColor } from '../../domain/records/entry';
import { parseDateEntry } from '../../domain/util/dates';
import { formatCents, parseMoney } from '../../domain/util/money';
import { DatePopover } from './Calendar';
import { useT } from './context';
import { Icon } from './icons';

export interface EntryInputProps {
  id?: string;
  /** The text typed. */
  value: string;
  onInput(text: string): void;
  placeholder?: string;
  readOnly?: boolean;
  invalid?: boolean;
  /** The field must be filled: said to assistive technologies (the star of the label is only seen). */
  required?: boolean;
  autoFocus?: boolean;
  label?: string;
  describedBy?: string;
  onKeyDown?(event: TargetedKeyboardEvent<HTMLInputElement | HTMLTextAreaElement>): void;
  onBlur?(): void;
  name?: string;
}

/**
 * Gives the focus to an element when it appears. The `autofocus` attribute is
 * not enough: a browser ignores it once another element has the focus.
 */
export function focusOnMount(element: HTMLElement | null): void {
  element?.focus({ preventScroll: true });
}

function common(props: EntryInputProps) {
  return {
    id: props.id, name: props.name, value: props.value, placeholder: props.placeholder, readOnly: props.readOnly,
    'aria-invalid': props.invalid ? ('true' as const) : undefined, 'aria-required': props.required ? ('true' as const) : undefined, 'aria-label': props.label,
    'aria-describedby': props.describedBy, ref: props.autoFocus ? focusOnMount : undefined, autocomplete: 'off', spellcheck: false,
    onKeyDown: props.onKeyDown,
  };
}

export function TextInput(props: EntryInputProps & { multiline?: boolean }): JSX.Element {
  if (props.multiline) {
    return (
      <textarea
        {...common(props)} class="input" rows={4} spellcheck
        onInput={(event) => props.onInput(event.currentTarget.value)} onBlur={props.onBlur}
      />
    );
  }
  return (
    <input {...common(props)} type="text" class="input" onInput={(event) => props.onInput(event.currentTarget.value)} onBlur={props.onBlur} />
  );
}

export function NumberInput(props: EntryInputProps): JSX.Element {
  return (
    <input
      {...common(props)} type="text" inputMode="decimal" class="input input--numeric"
      onInput={(event) => props.onInput(event.currentTarget.value)} onBlur={props.onBlur}
    />
  );
}

/** The amount typed, tidied as "1 234.50" when it reads; an empty entry stays empty (empty is not zero). */
export function tidyMoney(text: string): string {
  const read = parseMoney(text);
  return read.ok && read.cents !== null ? formatCents(read.cents, { group: ' ' }) : text;
}

export function MoneyInput(props: EntryInputProps): JSX.Element {
  return (
    <input
      {...common(props)} type="text" inputMode="decimal" class="input input--numeric"
      onInput={(event) => props.onInput(event.currentTarget.value)}
      onBlur={() => {
        const tidy = tidyMoney(props.value);
        if (tidy !== props.value) props.onInput(tidy);
        props.onBlur?.();
      }}
    />
  );
}

/** The date typed, rewritten yyyy-mm-dd when it reads; left as typed otherwise. */
export function tidyDate(text: string): string {
  return parseDateEntry(text.trim()) ?? text;
}

export function DateInput(props: EntryInputProps): JSX.Element {
  const t = useT();
  const wrap = useRef<HTMLDivElement>(null);
  // The calendar of the kit: its weeks start on the day the user chose (the one of the browser follows the device).
  const [open, setOpen] = useState(false);
  return (
    <div class="input-wrap" ref={wrap}>
      <input
        {...common(props)} type="text" class="input" placeholder={props.placeholder ?? 'yyyy-mm-dd'}
        onInput={(event) => props.onInput(event.currentTarget.value)}
        onBlur={() => {
          const tidy = tidyDate(props.value);
          if (tidy !== props.value) props.onInput(tidy);
          props.onBlur?.();
        }}
      />
      {props.readOnly ? null : (
        <button
          type="button" class="input-wrap__affix" tabIndex={-1} aria-label={t('kit.pickDate')} title={t('kit.pickDate')}
          aria-haspopup="dialog" aria-expanded={open ? 'true' : 'false'} onClick={() => setOpen(!open)}
        >
          <Icon name="calendar" />
        </button>
      )}
      {open ? <DatePopover anchor={wrap.current} value={parseDateEntry(props.value.trim()) ?? ''} onPick={(iso) => props.onInput(iso)} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

/** The swatch of a colour entry: the colour when it reads, "?" when it does not (C-APP-62). */
export function ColorSwatch({ value }: { value: string }): JSX.Element {
  const color = parseColor(value);
  return <span class="color-swatch" style={color ? { background: color } : undefined} aria-hidden="true">{color || !value.trim() ? '' : '?'}</span>;
}

export function ColorInput(props: EntryInputProps): JSX.Element {
  const t = useT();
  const native = useRef<HTMLInputElement>(null);
  return (
    <div class="row">
      <ColorSwatch value={props.value} />
      <div class="input-wrap">
        <input
          {...common(props)} type="text" class="input" placeholder={props.placeholder ?? '#RRGGBB'}
          onInput={(event) => props.onInput(event.currentTarget.value)}
          onBlur={() => {
            const color = parseColor(props.value);
            if (color && color !== props.value) props.onInput(color);
            props.onBlur?.();
          }}
        />
        {props.readOnly ? null : (
          <>
            <button
              type="button" class="input-wrap__affix" tabIndex={-1} aria-label={t('kit.pickColor')} title={t('kit.pickColor')}
              onClick={() => {
                if (!native.current) return;
                native.current.value = parseColor(props.value) ?? '#4338ca';
                native.current.click();
              }}
            >
              <Icon name="edit" size="sm" />
            </button>
            <input
              ref={native} type="color" class="input-wrap__native" tabIndex={-1} aria-hidden="true"
              onInput={(event) => props.onInput(event.currentTarget.value)}
            />
          </>
        )}
      </div>
    </div>
  );
}

export interface SearchInputProps extends EntryInputProps {
  onClear?(): void;
}

/** A filter box with a magnifier; Escape empties it. */
export function SearchInput(props: SearchInputProps): JSX.Element {
  const t = useT();
  return (
    <div class="input-wrap input-wrap--search">
      <span class="input-wrap__lead"><Icon name="search" size="sm" /></span>
      <input
        {...common(props)} type="search" class="input" placeholder={props.placeholder ?? t('kit.search')}
        data-escape-local={props.value.length > 0 ? '' : undefined}
        onInput={(event) => props.onInput(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && props.value.length > 0) {
            props.onInput('');
            event.stopPropagation();
            event.preventDefault();
            return;
          }
          props.onKeyDown?.(event);
        }}
      />
      {props.value.length > 0 ? (
        <button type="button" class="input-wrap__affix" aria-label={t('kit.clear')} title={t('kit.clear')} onClick={() => props.onInput('')}>
          <Icon name="close" size="sm" />
        </button>
      ) : null}
    </div>
  );
}
