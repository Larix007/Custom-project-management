// Select and MultiSelect: a button that opens a searchable list. A value the
// record carries but the list no longer offers is shown, selected and kept
// (R-CFG-46, R-APP-68).
import type { JSX, TargetedKeyboardEvent } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { filterChoices, requiredName, stepIndex, textToAdd, type Choice, type NewChoice } from './choices';
import { useT } from './context';
import { Icon } from './icons';
import { Popover } from './Popover';

/** Above this number of choices the list shows its search box. */
export const SEARCH_FROM = 8;

export interface ChoiceListProps {
  choices: readonly Choice[];
  selected: readonly string[];
  onPick(choice: Choice): void;
  onClose(): void;
  searchable: boolean;
  multi?: boolean;
  /** Offers "(none)" first: picking it clears the value. */
  clearable?: boolean;
  label: string;
  /** Offers to add what was searched when no choice bears its name. */
  create?: NewChoice;
}

const NONE = '\u0000none';
const ADD = '\u0000add';

/** The list of a select: search box, arrow keys, Enter to pick. */
export function ChoiceList({ choices, selected, onPick, onClose, searchable, multi, clearable, label, create }: ChoiceListProps): JSX.Element {
  const t = useT();
  const [query, setQuery] = useState('');
  const shown = useMemo(() => {
    const filtered = filterChoices(choices, query);
    const fresh = create ? textToAdd(choices, query) : undefined;
    if (fresh !== undefined) return [...filtered, { value: ADD, label: t('kit.addChoice', { text: fresh }) }];
    return clearable && query.trim().length === 0 ? [{ value: NONE, label: t('kit.none') }, ...filtered] : filtered;
  }, [choices, query, clearable, create !== undefined, t]);
  const [problem, setProblem] = useState('');
  const [active, setActive] = useState(() => Math.max(0, shown.findIndex((choice) => selected.includes(choice.value))));
  const list = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);

  useEffect(() => {
    (searchable ? search.current : list.current)?.focus();
  }, [searchable]);
  useEffect(() => {
    list.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active, shown]);

  const pick = (choice: Choice | undefined): void => {
    if (!choice) return;
    if (choice.value === ADD) {
      const added = create!.add(query.trim());
      if ('problem' in added) return setProblem(added.problem);
      setQuery('');
      return onPick({ value: added.value, label: query.trim() });
    }
    onPick(choice.value === NONE ? { value: '', label: '' } : choice);
  };
  const onKeyDown = (event: TargetedKeyboardEvent<HTMLElement>): void => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      setActive(stepIndex(shown.length, active, event.key === 'ArrowDown' ? 1 : -1));
      event.preventDefault();
    } else if (event.key === 'Enter' || (event.key === ' ' && !searchable)) {
      pick(shown[active]);
      event.preventDefault();
    } else if (event.key === 'Tab') {
      onClose();
    }
  };

  return (
    <div onKeyDown={onKeyDown}>
      {searchable ? (
        <div class="listbox__search">
          <input
            ref={search} type="text" class="input" placeholder={t('kit.search')} value={query} aria-label={t('kit.search')}
            autocomplete="off" spellcheck={false}
            onInput={(event) => {
              setQuery(event.currentTarget.value);
              setProblem('');
              setActive(0);
            }}
          />
        </div>
      ) : null}
      <div ref={list} class="listbox" role="listbox" aria-label={label} aria-multiselectable={multi ? 'true' : undefined} tabIndex={-1}>
        {problem !== '' ? <div class="listbox__problem" role="alert">{problem}</div> : null}
        {shown.length === 0 ? <div class="listbox__empty">{t(create ? 'kit.noChoiceYet' : 'kit.noMatch')}</div> : null}
        {shown.map((choice, index) => {
          const isSelected = selected.includes(choice.value);
          return (
            <button
              key={choice.value} type="button" role="option" tabIndex={-1}
              class={`listbox__option${choice.held ? ' listbox__option--held' : ''}`}
              aria-selected={isSelected ? 'true' : 'false'} data-active={index === active ? 'true' : 'false'}
              data-value={choice.value === NONE ? '' : choice.value}
              onMouseEnter={() => setActive(index)} onClick={() => pick(choice)}
            >
              {choice.value === ADD ? <Icon name="plus" size="sm" /> : multi ? <span class="listbox__check">{isSelected ? <Icon name="check" size="sm" /> : null}</span> : null}
              {choice.color ? <span class="pill__dot" style={{ background: choice.color }} aria-hidden="true" /> : null}
              <span>{choice.label}</span>
              {choice.held ? <span class="listbox__note">{choice.note ?? t('kit.heldNote')}</span>
                : choice.note ? <span class="listbox__note">{choice.note}</span> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface SelectBase {
  id?: string;
  choices: readonly Choice[];
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  /** A choice must be made: added to the name read by assistive technologies. */
  required?: boolean;
  label: string;
  describedBy?: string;
  /** Forces the search box on or off; by default it appears from SEARCH_FROM choices. */
  searchable?: boolean;
  /** The list can be added to from here: its search box is then always shown. */
  create?: NewChoice;
}

export interface SelectProps extends SelectBase {
  value: string | null;
  onChange(value: string | null): void;
  clearable?: boolean;
}

export function Select({ id, choices, value, onChange, placeholder, disabled, invalid, required, label, describedBy, searchable, clearable, create }: SelectProps): JSX.Element {
  const t = useT();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const current = choices.find((choice) => choice.value === value);
  const close = (): void => {
    setOpen(false);
    button.current?.focus();
  };
  return (
    <div class="select">
      <button
        ref={button} id={id} type="button" class="select__button" aria-haspopup="listbox" aria-expanded={open ? 'true' : 'false'}
        aria-label={requiredName(label, required, t)} aria-describedby={describedBy} aria-invalid={invalid ? 'true' : undefined}
        aria-disabled={disabled ? 'true' : undefined} data-value={value ?? ''}
        onClick={() => !disabled && setOpen(!open)}
        onKeyDown={(event) => {
          if (disabled || open) return;
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            setOpen(true);
            event.preventDefault();
          }
        }}
      >
        {current?.color ? <span class="pill__dot" style={{ background: current.color }} aria-hidden="true" /> : null}
        <span class={`select__value${value ? '' : ' select__value--placeholder'}`}>
          {value ? current?.label ?? value : placeholder ?? ''}
        </span>
        {disabled ? null : <Icon name="chevronDown" size="sm" />}
      </button>
      {open ? (
        <Popover anchor={button.current} onClose={close} matchWidth>
          <ChoiceList
            choices={choices} selected={value ? [value] : []} label={label} clearable={clearable} create={create}
            searchable={searchable ?? (create !== undefined || choices.length >= SEARCH_FROM)}
            onPick={(choice) => {
              onChange(choice.value === '' ? null : choice.value);
              close();
            }}
            onClose={close}
          />
        </Popover>
      ) : null}
    </div>
  );
}

export interface MultiSelectProps extends SelectBase {
  value: readonly string[];
  onChange(value: string[]): void;
}

export function MultiSelect({ id, choices, value, onChange, placeholder, disabled, invalid, required, label, describedBy, searchable, create }: MultiSelectProps): JSX.Element {
  const t = useT();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const close = (): void => {
    setOpen(false);
    button.current?.focus();
  };
  return (
    <div class="select">
      <button
        ref={button} id={id} type="button" class="select__button select__button--multi" aria-haspopup="listbox"
        aria-expanded={open ? 'true' : 'false'} aria-label={requiredName(label, required, t)} aria-describedby={describedBy}
        aria-invalid={invalid ? 'true' : undefined} aria-disabled={disabled ? 'true' : undefined}
        onClick={() => !disabled && setOpen(!open)}
      >
        {value.length === 0 ? <span class="select__value select__value--placeholder">{placeholder ?? ''}</span> : (
          <span class="select__chips">
            {value.map((item) => <span key={item} class="chip">{choices.find((choice) => choice.value === item)?.label ?? item}</span>)}
          </span>
        )}
        {disabled ? null : <Icon name="chevronDown" size="sm" />}
      </button>
      {open ? (
        <Popover anchor={button.current} onClose={close} matchWidth>
          <ChoiceList
            choices={choices} selected={value} label={label} multi create={create} searchable={searchable ?? (create !== undefined || choices.length >= SEARCH_FROM)}
            onPick={(choice) => onChange(value.includes(choice.value) ? value.filter((item) => item !== choice.value) : [...value, choice.value])}
            onClose={close}
          />
        </Popover>
      ) : null}
    </div>
  );
}
