// The in-place editor of a cell, by the kind of its column: a text box for
// typed kinds (numbers aligned right), a searchable list for list and
// reference cells, a date box with its calendar.
import type { JSX, TargetedKeyboardEvent } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { FieldKind } from '../../../domain/model/schema';
import { filterChoices, stepIndex, type Choice } from '../choices';
import { parseDateEntry } from '../../../domain/util/dates';
import { useT } from '../context';
import { Icon } from '../icons';
import { Popover } from '../Popover';

export interface CellEditorProps {
  kind: FieldKind;
  text: string;
  onText(text: string): void;
  choices?: readonly Choice[];
  /** The stored value of the cell, to mark the current choice. */
  current?: string;
  /** Opened by Enter or F2 (the value is kept, a list shows every choice) rather than by typing a character. */
  selectAll: boolean;
  /** Filled by the editor: the text to keep when the grid commits (the highlighted choice of a list). */
  commitText: { current: (() => string) | null };
  /** A choice was clicked: keep it at once. */
  onPick(value: string): void;
  onBlur(): void;
  onCancel(): void;
  label: string;
  numeric: boolean;
}

const NONE = '\u0000none';

export function GridCellEditor(props: CellEditorProps): JSX.Element {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const native = useRef<HTMLInputElement>(null);
  // The list is anchored to the text box once it exists.
  const [anchor, setAnchor] = useState<HTMLInputElement | null>(null);
  const hasChoices = props.choices !== undefined;
  const [typed, setTyped] = useState(!props.selectAll);
  const shown = useMemo(() => {
    if (!props.choices) return [];
    // Until the user types, the whole list is offered, the current value marked.
    const query = typed ? props.text : '';
    const filtered = filterChoices(props.choices, query);
    return query.trim().length === 0 ? [{ value: NONE, label: t('kit.none') } as Choice, ...filtered] : filtered;
  }, [props.choices, props.text, typed, t]);
  const [active, setActive] = useState(() => {
    const index = shown.findIndex((choice) => choice.value === props.current);
    return index >= 0 ? index : typed ? 0 : -1;
  });
  const list = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = input.current;
    if (!element) return;
    element.focus();
    // As in a spreadsheet, the caret goes after the text: typing adds to it.
    element.setSelectionRange(element.value.length, element.value.length);
    setAnchor(element);
  }, []);
  useEffect(() => {
    list.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active, shown]);

  // What the grid keeps on Enter or Tab: the highlighted choice, else the text typed.
  props.commitText.current = hasChoices
    ? () => {
        const choice = shown[active];
        if (choice) return choice.value === NONE ? '' : choice.value;
        return typed ? props.text : props.current ?? '';
      }
    : null;

  const onKeyDown = (event: TargetedKeyboardEvent<HTMLInputElement>): void => {
    if (!hasChoices) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      setActive(stepIndex(shown.length, active, event.key === 'ArrowDown' ? 1 : -1));
      event.preventDefault();
    }
  };

  return (
    <span class={`grid__editor${props.kind === 'date' && !hasChoices ? ' grid__editor--affix' : ''}`}>
      <input
        ref={input} type="text" class={`input${props.numeric ? ' input--numeric' : ''}`} value={hasChoices && !typed ? '' : props.text}
        placeholder={hasChoices && !typed ? props.text : props.kind === 'date' ? 'yyyy-mm-dd' : undefined}
        aria-label={props.label} autocomplete="off" spellcheck={false} role={hasChoices ? 'combobox' : undefined}
        aria-expanded={hasChoices ? 'true' : undefined} data-grid-editor="" data-escape-local={hasChoices ? undefined : ''}
        onInput={(event) => {
          setTyped(true);
          setActive(0);
          props.onText(event.currentTarget.value);
        }}
        onKeyDown={onKeyDown} onBlur={props.onBlur}
      />
      {props.kind === 'date' && !hasChoices ? (
        <>
          <button
            type="button" class="grid__editor-affix" tabIndex={-1} aria-label={t('kit.pickDate')} title={t('kit.pickDate')}
            // The focus stays in the editor: opening the calendar is not a blur.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              const element = native.current;
              if (!element) return;
              element.value = parseDateEntry(props.text.trim()) ?? '';
              if (typeof element.showPicker === 'function') element.showPicker();
            }}
          >
            <Icon name="calendar" size="sm" />
          </button>
          <input ref={native} type="date" class="input-wrap__native" tabIndex={-1} aria-hidden="true" onChange={(event) => props.onPick(event.currentTarget.value)} />
        </>
      ) : null}
      {hasChoices ? (
        <Popover anchor={anchor} onClose={props.onCancel} matchWidth>
          <div ref={list} class="listbox" role="listbox" aria-label={props.label}>
            {shown.length === 0 ? <div class="listbox__empty">{t('kit.noMatch')}</div> : null}
            {shown.map((choice, index) => (
              <button
                key={choice.value} type="button" role="option" tabIndex={-1}
                class={`listbox__option${choice.held ? ' listbox__option--held' : ''}`}
                aria-selected={choice.value === props.current ? 'true' : 'false'} data-active={index === active ? 'true' : 'false'}
                data-value={choice.value === NONE ? '' : choice.value}
                // The focus stays in the editor: a click on a choice is not a blur.
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActive(index)}
                onClick={() => props.onPick(choice.value === NONE ? '' : choice.value)}
              >
                {choice.color ? <span class="pill__dot" style={{ background: choice.color }} aria-hidden="true" /> : null}
                <span>{choice.label}</span>
                {choice.held ? <span class="listbox__note">{choice.note ?? t('kit.heldNote')}</span>
                  : choice.note ? <span class="listbox__note">{choice.note}</span> : null}
              </button>
            ))}
          </div>
        </Popover>
      ) : null}
    </span>
  );
}
