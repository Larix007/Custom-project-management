// A form generated from an entity definition (architecture § 5.1: a field
// added to the schema appears in the form). Follows the window standard of
// the Tracker (R-APP-68): every error listed together, the entries kept after
// a refusal, the key locked in edit mode, the same layout in read-only.
import type { JSX } from 'preact';
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Rec } from '../../../domain/model/records';
import type { EntityDef, FieldDef } from '../../../domain/model/schema';
import type { ListService } from '../../../application/ports/services';
import { formatValue, type EntryContext, type RefOption } from '../../../domain/records/entry';
import type { DraftProblem } from '../../../domain/records/validate';
import { isEmptyValue } from '../../../domain/data/values';
import { Button } from '../Button';
import { useFormats, useT } from '../context';
import { describedBy, Field } from '../Field';
import { Icon } from '../icons';
import { ColorSwatch } from '../inputs';
import { Shortcut } from '../KeyCap';
import { Pill } from '../Pill';
import { listChoices, refChoices } from './choices';
import { FieldControl } from './FieldControl';
import { formGroups, initialDraft, isDirty, submitDraft, type Draft, type FormLayoutOptions, type FormMode } from './model';

export interface EntityFormProps {
  def: EntityDef;
  mode: FormMode;
  /** The record edited or viewed. */
  record?: Rec;
  /** Values the context gives to a new record. */
  preset?: Record<string, unknown>;
  lists: ListService;
  /** The records a reference field may hold. */
  refs(field: FieldDef): RefOption[];
  /** The label of a record a field holds, even deleted or inactive. */
  refLabel?(field: FieldDef, id: string): string;
  /** The plug-in of a kind of field, when one is registered for it. */
  kinds?: EntryContext['kinds'];
  layout?: FormLayoutOptions;
  /** The label of a group of fields; the key itself by default. */
  groupLabel?(key: string): string;
  /**
   * Writes the values. Returns the problems of a refusal (the form stays
   * open on what was entered), or nothing when it is done.
   */
  onSubmit(values: Record<string, unknown>): DraftProblem[] | void;
  onCancel?(): void;
  onDirtyChange?(dirty: boolean): void;
  /** Says a problem in the language of the interface; its own message by default. */
  problemText?(problem: DraftProblem): string;
  submitLabel?: string;
  /** One column (drawer) instead of two. */
  narrow?: boolean;
  idPrefix?: string;
}

const WIDE_KINDS = new Set(['longtext', 'multilist', 'multiref']);

export function EntityForm(props: EntityFormProps): JSX.Element {
  const t = useT();
  const formats = useFormats();
  const { def, mode, record, lists } = props;
  const prefix = props.idPrefix ?? `form-${def.key}`;
  const start = useMemo(() => initialDraft(def, record, props.preset, props.kinds), [def, record?.id, record?._v, mode]);
  const [draft, setDraft] = useState<Draft>(start);
  const [problems, setProblems] = useState<DraftProblem[]>([]);
  const summary = useRef<HTMLDivElement>(null);
  const dirty = isDirty(start, draft);

  // Another record, or the same one written elsewhere: the form starts again from it. Never when it has just
  // been shown: what is typed right after it appears (before the first paint is over) must stay.
  const startedFrom = useRef(start);
  useLayoutEffect(() => {
    if (startedFrom.current === start) return;
    startedFrom.current = start;
    setDraft(start);
    setProblems([]);
  }, [start]);
  // At once: Escape pressed right after a key must find the form already known as changed.
  useLayoutEffect(() => props.onDirtyChange?.(dirty), [dirty]);

  const groups = formGroups(def, mode, props.layout);
  const say = (problem: DraftProblem): string => props.problemText?.(problem) ?? problem.message;
  const errorOf = (key: string): string | undefined => {
    const problem = problems.find((candidate) => candidate.field === key);
    return problem ? say(problem) : undefined;
  };
  const refText = (field: FieldDef, id: string): string =>
    props.refs(field).find((option) => option.id === id)?.label ?? props.refLabel?.(field, id) ?? id;
  const choicesOf = (field: FieldDef) => {
    const held = record?.[field.key];
    if (field.kind === 'list' || field.kind === 'multilist') return listChoices(lists, field.list ?? '', held, t('kit.heldNote'));
    if (field.kind === 'ref' || field.kind === 'multiref') return refChoices(props.refs(field), held, (id) => refText(field, id), t('kit.heldNote'));
    return undefined;
  };

  const submit = (): void => {
    if (mode === 'view') return;
    const submission = submitDraft(def, draft, {
      mode, before: record, lists, refs: props.refs, kinds: props.kinds, monthFirst: formats.monthFirst, layout: props.layout, preset: props.preset,
    });
    const refused = submission.ok ? props.onSubmit(submission.values) ?? [] : submission.problems;
    setProblems(refused);
    // The list of errors takes the focus so that it is read, and seen, at once.
    if (refused.length > 0) requestAnimationFrame(() => summary.current?.focus());
  };

  const readOnlyValue = (field: FieldDef): JSX.Element => {
    const value = record ? record[field.key] : props.preset?.[field.key] ?? field.default;
    if (isEmptyValue(value)) return <div class="form__value form__value--empty">—</div>;
    const text = formatValue(field, value, { lists, refs: (f) => {
      const ids = Array.isArray(value) ? value.map(String) : [String(value)];
      return ids.map((id) => ({ id, label: refText(f, id) }));
    }, kinds: props.kinds, group: formats.group, decimal: formats.decimal, date: formats.date, yes: t('kit.yes'), no: t('kit.no') });
    if (field.kind === 'list') {
      const color = lists.values(field.list ?? '').find((item) => item.value === value)?.color;
      return <div class="form__value"><Pill label={text} color={color} /></div>;
    }
    return <div class="form__value">{field.kind === 'color' ? <ColorSwatch value={String(value)} /> : null}{text}</div>;
  };

  let first = true;
  return (
    <form
      class={`form${props.narrow ? ' form--narrow' : ''}`} noValidate data-testid={`form-${def.key}`} data-mode={mode}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
          event.preventDefault();
          submit();
        }
      }}
    >
      {problems.length > 0 ? (
        <div class="form__errors" role="alert" tabIndex={-1} ref={summary} data-testid="form-errors">
          <Icon name="error" />
          <div>
            <p class="form__errors-title">{t('form.errorsHeading')}</p>
            <ul>
              {problems.map((problem, index) => (
                <li key={`${problem.field ?? ''}${index}`}>
                  {problem.field ? <a href={`#${prefix}-${problem.field}`} onClick={(event) => {
                    event.preventDefault();
                    document.getElementById(`${prefix}-${problem.field}`)?.focus();
                  }}>{say(problem)}</a> : say(problem)}
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
      {groups.map((group) => (
        <fieldset key={group.key} class="form__group">
          {group.key.length > 0 ? <legend class="form__group-title">{props.groupLabel?.(group.key) ?? group.key}</legend> : null}
          <div class="form__grid">
            {group.fields.map(({ field, locked }) => {
              const id = `${prefix}-${field.key}`;
              const error = errorOf(field.key);
              const autoFocus = !locked && first && mode !== 'view';
              if (!locked) first = false;
              return (
                <Field
                  key={field.key} id={id} label={field.label} required={field.required === true && mode !== 'view'}
                  locked={locked && mode !== 'view'} help={mode === 'view' ? undefined : field.help} error={error}
                  class={WIDE_KINDS.has(field.kind) ? 'field--wide' : undefined}
                >
                  {locked ? readOnlyValue(field) : (
                    <FieldControl
                      id={id} field={field} entry={draft[field.key]} choices={choicesOf(field)} invalid={error !== undefined} required={field.required === true && mode !== 'view'}
                      describedBy={describedBy(id, { help: field.help, error })} autoFocus={autoFocus}
                      yes={t('kit.yes')} no={t('kit.no')}
                      onEntry={(entry) => setDraft((current) => ({ ...current, [field.key]: entry }))}
                    />
                  )}
                </Field>
              );
            })}
          </div>
        </fieldset>
      ))}
      {mode !== 'view' ? (
        <div class="form__actions">
          <Button type="submit" variant="primary" data-testid="form-submit">
            {props.submitLabel ?? t(mode === 'create' ? 'form.create' : 'form.save')}
          </Button>
          {props.onCancel ? <Button variant="ghost" onClick={props.onCancel} data-testid="form-cancel">{t('kit.cancel')}</Button> : null}
          <span class="form__actions-hint"><Shortcut keys="Ctrl+Enter" /> {t('form.saveHint')}</span>
        </div>
      ) : null}
    </form>
  );
}
