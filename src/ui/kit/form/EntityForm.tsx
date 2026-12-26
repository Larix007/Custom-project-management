// A form generated from an entity definition (architecture § 5.1: a field
// added to the schema appears in the form). Follows the window standard of
// the Tracker (R-APP-68): every error listed together, the entries kept after
// a refusal, the key locked in edit mode, the same layout in read-only.
import type { ComponentChildren, JSX } from 'preact';
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Rec } from '../../../domain/model/records';
import type { EntityDef, FieldDef } from '../../../domain/model/schema';
import type { ListService } from '../../../application/ports/services';
import { formatValue, type EntryContext, type RefOption } from '../../../domain/records/entry';
import type { DraftProblem } from '../../../domain/records/validate';
import { isEmptyValue } from '../../../domain/data/values';
import { tabPanel, Tabs } from '../Tabs';
import { Button } from '../Button';
import { useFormats, useT } from '../context';
import { describedBy, Field } from '../Field';
import { Icon } from '../icons';
import { ColorSwatch } from '../inputs';
import { Shortcut } from '../KeyCap';
import { Pill } from '../Pill';
import { MultiSelect } from '../Select';
import type { Choice, NewChoice } from '../choices';
import { heldNoteOf, listChoices, refChoices } from './choices';
import { FieldControl } from './FieldControl';
import { formGroups, initialDraft, isDirty, submitDraft, type Draft, type FormLayoutOptions, type FormMode } from './model';
import { leftField, orderedSections, type FormSection, type FormState } from './sections';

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
  /** How a reference field adds a record that is not in its list yet; undefined when it only chooses. */
  createRef?(field: FieldDef): NewChoice | undefined;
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
  onSubmit(values: Record<string, unknown>, state: FormState): DraftProblem[] | void | Promise<DraftProblem[] | void>;
  onCancel?(): void;
  onDirtyChange?(dirty: boolean): void;
  /** Says a problem in the language of the interface; its own message by default. */
  problemText?(problem: DraftProblem): string;
  submitLabel?: string;
  /** One column (drawer) instead of two. */
  narrow?: boolean;
  idPrefix?: string;
  /**
   * The sections of the window, in order: groups of fields (by group key) and what stands between them. A group the
   * list does not name follows the others. Absent: the groups of the entity, one after the other.
   */
  sections?: readonly FormSection[];
  /** The views of the form (one shown at a time); the sections say which they belong to. */
  views?: readonly string[];
  /** Draws a section that is not made of fields (read-only lines, a list, buttons). */
  renderSection?(section: FormSection, state: FormState): ComponentChildren;
  /** After a field was left or picked: the entries that follow it (a live recalculation). */
  onFieldLeft?(key: string, state: FormState): Record<string, unknown> | undefined;
  /** Why a field of the layout is locked, when a reason is known (a value computed from other records): said under it. */
  lockReason?(field: FieldDef): string | undefined;
  /** The fields the entries lock now, besides those of the layout. */
  lockedNow?(state: FormState): readonly string[];
  /** The choices of a field in place of the generic ones. */
  choicesFor?(field: FieldDef, state: FormState): Choice[] | undefined;
  /** At creation, a reference field that takes several values: one record per value (the host creates them). */
  manyField?: string;
  /** What is said when nothing is picked in it. */
  manyRequired?: string;
  errorsHeading?: string;
  cancelLabel?: string;
  /** In read-only, the way out is named "Close"; shown when `onCancel` is given. */
  closeLabel?: string;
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
  const [typed, setTyped] = useState<ReadonlySet<string>>(() => new Set());
  const [many, setMany] = useState<string[]>(() => {
    const given = props.manyField ? props.preset?.[props.manyField] : undefined;
    return Array.isArray(given) ? given.map(String) : typeof given === 'string' && given !== '' ? [given] : [];
  });
  const [view, setView] = useState(props.views?.[0] ?? '');
  const summary = useRef<HTMLDivElement>(null);
  const dirty = isDirty(start, draft) || (mode === 'create' && many.length > 0 && props.manyField !== undefined && !(props.manyField in (props.preset ?? {})));
  const state: FormState = { draft, opening: start, typed, many };
  // What the handlers of an event read: the entries as they are when it fires, not as they were drawn.
  const live = useRef(state);
  live.current = state;
  const left = useRef<Draft>(start);

  // Another record, or the same one written elsewhere: the form starts again from it. Never when it has just
  // been shown: what is typed right after it appears (before the first paint is over) must stay.
  const startedFrom = useRef(start);
  useLayoutEffect(() => {
    if (startedFrom.current === start) return;
    startedFrom.current = start;
    left.current = start;
    setDraft(start);
    setTyped(new Set());
    setProblems([]);
  }, [start]);
  // At once: Escape pressed right after a key must find the form already known as changed.
  useLayoutEffect(() => props.onDirtyChange?.(dirty), [dirty]);

  const lockedByState = new Set(mode === 'view' ? [] : props.lockedNow?.(state) ?? []);
  const groups = formGroups(def, mode, props.layout).map((group) => ({
    ...group, fields: group.fields.map((item) => (lockedByState.has(item.field.key) ? { ...item, locked: true } : item)),
  }));
  const manyField = mode === 'create' ? props.manyField : undefined;
  const enter = (key: string, entry: unknown): void => {
    setDraft((current) => ({ ...current, [key]: entry }));
    setTyped((current) => (current.has(key) ? current : new Set([...current, key])));
  };
  /** A field was left, or a value picked: what follows it is entered as if the form had shown it from the start. */
  const leave = (key: string, picked?: unknown): void => {
    if (!props.onFieldLeft || mode === 'view') return;
    const now = picked === undefined ? live.current : { ...live.current, draft: { ...live.current.draft, [key]: picked } };
    if (!leftField(left.current, now.draft, key)) return;
    left.current = { ...left.current, [key]: now.draft[key] };
    const patch = props.onFieldLeft(key, now);
    if (!patch || Object.keys(patch).length === 0) return;
    left.current = { ...left.current, ...patch };
    setDraft((current) => ({ ...current, ...patch }));
  };
  const say = (problem: DraftProblem): string => props.problemText?.(problem) ?? problem.message;
  const errorOf = (key: string): string | undefined => {
    const problem = problems.find((candidate) => candidate.field === key);
    return problem ? say(problem) : undefined;
  };
  const refText = (field: FieldDef, id: string): string =>
    props.refs(field).find((option) => option.id === id)?.label ?? props.refLabel?.(field, id) ?? id;
  const choicesOf = (field: FieldDef) => {
    const held = record?.[field.key];
    const own = props.choicesFor?.(field, state);
    if (own) return own;
    if (field.kind === 'list' || field.kind === 'multilist') return listChoices(lists, field.list ?? '', held, t('kit.heldNote'));
    if (field.kind === 'ref' || field.kind === 'multiref') return refChoices(props.refs(field), held, (id) => refText(field, id), heldNoteOf(t, field.ref));
    return undefined;
  };

  const submit = async (): Promise<void> => {
    if (mode === 'view') return;
    // One record per value picked: the form is read with the first one, the host creates one record for each.
    const entries = manyField ? { ...draft, [manyField]: many[0] ?? null } : draft;
    const submission = submitDraft(def, entries, {
      mode, before: record, lists, refs: props.refs, kinds: props.kinds, monthFirst: formats.monthFirst, layout: props.layout, preset: props.preset,
    });
    const unpicked = manyField !== undefined && many.length === 0 && props.manyRequired !== undefined && !lockedByState.has(manyField);
    const refused = unpicked ? [{ field: manyField, code: 'REQUIRED', message: props.manyRequired! }, ...(submission.ok ? [] : submission.problems.filter((problem) => problem.field !== manyField))]
      : submission.ok ? await props.onSubmit(submission.values, live.current) ?? [] : submission.problems;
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
        void submit();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
          event.preventDefault();
          void submit();
        }
      }}
      // A field is "left" once its own blur has tidied what was typed (a date): read just after.
      onFocusOut={(event) => {
        const holder = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-field]');
        const key = holder?.dataset.field?.startsWith(`${prefix}-`) ? holder.dataset.field.slice(prefix.length + 1) : undefined;
        if (key) setTimeout(() => leave(key), 0);
      }}
    >
      {problems.length > 0 ? (
        <div class="form__errors" role="alert" tabIndex={-1} ref={summary} data-testid="form-errors">
          <Icon name="error" />
          <div>
            <p class="form__errors-title">{props.errorsHeading ?? t('form.errorsHeading')}</p>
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
      {props.views && props.views.length > 1 ? (
        <Tabs
          tabs={props.views.map((name) => ({ id: name, label: name }))} active={view ?? ''} onChange={setView} label={def.label} panel={`${prefix}-view`} class="form__views"
          tabClass={(_tab, on) => `form__view${on ? ' form__view--on' : ''}`} testId={(tab) => `form-view-${tab.id}`}
        />
      ) : null}
      <div class="tabs__panel" {...(props.views && props.views.length > 1 ? tabPanel(`${prefix}-view`, view ?? '') : {})}>
      {orderedSections(props.sections, groups.map((group) => group.key)).map((section) => {
        // A view that is not shown keeps its fields in the form: what is typed there is kept and saved.
        const hiddenView = props.views !== undefined && props.views.length > 1 && (section.view ?? props.views[0]) !== view;
        if (section.kind !== 'fields') {
          return hiddenView ? null : (
            <section key={`x-${section.id}`} class="form__group form__extra" data-testid={`form-section-${section.id}`} aria-label={section.title || section.id}>
              {section.title ? <h3 class="form__group-title">{section.title}</h3> : null}
              {props.renderSection?.(section, state)}
            </section>
          );
        }
        const group = groups.find((candidate) => candidate.key === section.id);
        if (!group) return null;
        const title = section.title ?? props.groupLabel?.(group.key) ?? group.key;
        return (
        <fieldset key={group.key} class="form__group" hidden={hiddenView} data-group={group.key}>
          {title.length > 0 ? <legend class="form__group-title">{title}</legend> : null}
          <div class="form__grid" style={section.columns && !props.narrow ? { gridTemplateColumns: `repeat(${section.columns}, minmax(0, 1fr))` } : undefined}>
            {group.fields.map(({ field, locked }) => {
              const id = `${prefix}-${field.key}`;
              const error = errorOf(field.key);
              const autoFocus = !locked && first && mode !== 'view';
              if (!locked) first = false;
              const isMany = manyField === field.key && !locked;
              return (
                <Field
                  key={field.key} id={id} label={field.label} required={field.required === true && mode !== 'view'}
                  locked={locked && mode !== 'view' ? props.lockReason?.(field) ?? true : false}
                  help={mode === 'view' ? undefined : locked ? props.lockReason?.(field) ?? field.help : field.help} error={error}
                  class={WIDE_KINDS.has(field.kind) || isMany ? 'field--wide' : undefined}
                >
                  {locked ? readOnlyValue(field) : isMany ? (
                    <MultiSelect
                      id={id} choices={choicesOf(field) ?? []} value={many} onChange={setMany} invalid={error !== undefined} required
                      label={field.label} describedBy={describedBy(id, { help: field.help, error })} searchable create={props.createRef?.(field)}
                    />
                  ) : (
                    <FieldControl
                      id={id} field={field} entry={draft[field.key]} choices={choicesOf(field)} create={props.createRef?.(field)} invalid={error !== undefined} required={field.required === true && mode !== 'view'}
                      describedBy={describedBy(id, { help: field.help, error })} autoFocus={autoFocus}
                      yes={t('kit.yes')} no={t('kit.no')}
                      onEntry={(entry) => {
                        enter(field.key, entry);
                        // A value picked in a list is entered at once: what follows it too.
                        if (field.kind === 'list' || field.kind === 'ref' || field.kind === 'bool') leave(field.key, entry);
                      }}
                    />
                  )}
                </Field>
              );
            })}
          </div>
          {section.note ? <p class="form__note">{section.note}</p> : null}
        </fieldset>
        );
      })}
      </div>
      {mode !== 'view' ? (
        <div class="form__actions">
          <Button type="submit" variant="primary" data-testid="form-submit">
            {props.submitLabel ?? t(mode === 'create' ? 'form.create' : 'form.save')}
          </Button>
          {props.onCancel ? <Button variant="ghost" onClick={props.onCancel} data-testid="form-cancel">{props.cancelLabel ?? t('kit.cancel')}</Button> : null}
          <span class="form__actions-hint"><Shortcut keys="Ctrl+Enter" /> {t('form.saveHint')}</span>
        </div>
      ) : props.onCancel && props.closeLabel ? (
        <div class="form__actions"><Button variant="ghost" onClick={props.onCancel} data-testid="form-close">{props.closeLabel}</Button></div>
      ) : null}
    </form>
  );
}
