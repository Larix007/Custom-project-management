// The windows of the records as a pack describes them (`features.forms`):
// what the generated form of an entity adds to its fields - titles by mode,
// the notes said once saved, the names of its gestures in the history, the
// captions of this window, the sections of its groups (title, columns, view),
// what stands between them (read-only lines, an embedded list, buttons), the
// fields a state locks, the parts features plug in - and the list windows
// (a title, a subtitle, columns, Add / Edit / Remove with their sentences).
// ONE form engine draws them all; nothing here knows an entity. Pure.
import type { FormLayout } from '../model/pack';
import type { Condition, EntityDef, FieldDef } from '../model/schema';
import { matches } from '../util/conditions';
import { fillTemplate } from '../util/text';

export const FORMS_FEATURE = 'forms';

export type WindowMode = 'create' | 'edit' | 'view';

/** What a pack says of one group of fields of a form. */
export interface FormSectionSpec {
  title?: string;
  /** Columns of the grid of fields (two by default, one in a narrow drawer). */
  columns?: number;
  /** The view of the form the group belongs to (a form with several views shows one at a time). */
  view?: string;
  /** A line under the fields (a legend). */
  note?: string;
  /** Only in these modes. */
  modes?: WindowMode[];
}

/** What stands between the groups of fields: lines a part computes, a list window, buttons. */
export interface FormExtraSpec {
  id: string;
  kind: 'info' | 'list' | 'actions';
  title?: string;
  /** The group it follows; first of the form when absent or unknown ("" = the fields without a group). */
  after?: string;
  view?: string;
  modes?: WindowMode[];
  /** `info`: the name of the form part that gives the lines, and what the section asks of it (its lines, by key). */
  part?: string;
  keys?: string[];
  /** `list`: the id of the list window shown in place. */
  window?: string;
  /** `actions`: the commands, as buttons. */
  commands?: string[];
  /** What is shown in place of a list while the record does not exist yet. */
  pending?: string;
}

/** A field locked unless the entries of the form match (a justification only while the status is "cancelled"). */
export interface LockRule { field: string; unless: Condition[] }

/** One record per value picked: at creation the field takes several values (a PN Level per part). */
export interface ManySpec {
  field: string;
  /** Said when nothing is picked. */
  required?: string;
  /** The heading of the records refused, each named `- {label}: {reason}`. */
  refusedHeading?: string;
  refusedLine?: string;
}

export interface FormWindowSpec {
  /** `created` and `gone` take {label}; `view` is the title of a read-only opening when it differs from `edit`. */
  titles?: Partial<Record<WindowMode | 'preset', string>>;
  notes?: { created?: string; createdMany?: string; updated?: string };
  /** The names of the gestures in the history (the Undo list). */
  gestures?: { create?: string; edit?: string };
  errorsHeading?: string;
  /** Said when the record of the window no longer exists. */
  gone?: string;
  /** The captions of this window over the labels of the entity. */
  captions?: Record<string, string>;
  help?: Record<string, string>;
  /** What is said of a required field left empty, by field, in place of "<label> is required.". */
  required?: Record<string, string>;
  /** Fields shown read only in this window, with where the value comes from (told as a tip). */
  readOnly?: Record<string, string>;
  /** By group key. */
  sections?: Record<string, FormSectionSpec>;
  /** The views of the form, in order; the groups that name none belong to the first. */
  views?: string[];
  extras?: FormExtraSpec[];
  locks?: LockRule[];
  /** The fields a new record receives from where the window was opened: when all are given they are shown locked and the title is `preset`. */
  lockedOnPreset?: string[];
  /** Fields the engine computes that this window takes all the same; a part reads what is typed in them. */
  takes?: string[];
  /** Fields typed when the record is created and shown locked afterwards (what the record is: its line, its type). */
  lockedOnEdit?: string[];
  /** Fields this window never shows. */
  hidden?: string[];
  /** How the record is named in the sentences about it (the question of its deletion), when a feature names it better than its title: a list part and its key. */
  named?: { part: string; key: string };
  /** The form parts features plug in (live recalculation, choices, save), by name. */
  parts?: string[];
  many?: ManySpec;
  /** Records that must exist before the window opens in creation, each with what is said otherwise. */
  requires?: { entity: string; message: string }[];
  /** Cancel / Close captions when the pack words them. */
  cancel?: string;
  close?: string;
  save?: string;
}

/** A column of a list window: a field of the entity, or a text a list part computes. */
export interface ListColumnSpec {
  field?: string;
  /** A computed column: `part` names the list part, `key` what it asks of it. */
  part?: string;
  key?: string;
  label?: string;
  width?: number;
}

/**
 * A list window: the records of one entity under the record it is opened on (the tasks of an activity), with its
 * own title, subtitle and columns. It is shown in the window of that record, beside its form.
 */
export interface ListWindowSpec {
  id: string;
  entity: string;
  /** The field that links a row to the record the window is opened on. */
  parentField: string;
  /** {parent} is the label of the record the window is opened on. */
  title: string;
  /** The label of that record as a list part words it (`part`, `key`), in place of its title. */
  parentText?: { part: string; key: string };
  /** The short name of the window (the tab, the section). */
  label?: string;
  subtitle?: string;
  columns: ListColumnSpec[];
  /** How the window is named in the menus; the command is `window.<id>`. */
  command?: string;
  messages?: { needsParent?: string; parentGone?: string };
}

export interface FormsFeature {
  forms?: Record<string, FormWindowSpec>;
  windows?: ListWindowSpec[];
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The forms feature of a pack, as the workspace changed it; empty when the pack describes no window. */
export function readFormsFeature(raw: unknown): FormsFeature {
  if (!isObject(raw)) return {};
  return {
    forms: isObject(raw.forms) ? (raw.forms as Record<string, FormWindowSpec>) : {},
    windows: Array.isArray(raw.windows) ? (raw.windows as ListWindowSpec[]).filter((spec) => isObject(spec) && typeof spec.id === 'string' && typeof spec.entity === 'string') : [],
  };
}

export const windowSpecOf = (feature: FormsFeature, entity: string): FormWindowSpec => feature.forms?.[entity] ?? {};
export const listWindowOf = (feature: FormsFeature, id: string): ListWindowSpec | undefined => feature.windows?.find((spec) => spec.id === id);

/** The longest reason a title carries (Frm_Common.LockedCaption). */
export const LOCKED_REASON_MAX = 80;

/**
 * R-APP-68 (Frm_Common.LockedCaption): the title of a window opened read only says so, with the first line of the
 * reason, cut at 80 characters: "Edit Activity - Read only: <reason>".
 */
export function lockedCaption(caption: string, reason: string | undefined, words: { readOnly: string }): string {
  let first = (reason ?? '').replace(/\r/g, '\n').split('\n')[0]!.trim();
  if (first.length > LOCKED_REASON_MAX) first = `${first.slice(0, LOCKED_REASON_MAX - 3)}...`;
  return first.length === 0 ? `${caption} - ${words.readOnly}` : `${caption} - ${words.readOnly}: ${first}`;
}

export interface TitleInput {
  mode: WindowMode;
  /** The record is created from a place that already says what it is (a cell): the `preset` title. */
  preset?: boolean;
  /** The reason of a read-only opening. */
  reason?: string;
  label: string;
  fallback: string;
  readOnlyWord: string;
}

/** The title of a window in its mode; a read-only opening is the edit title, marked with its reason. */
export function windowTitle(spec: FormWindowSpec, input: TitleInput): string {
  const params = { label: input.label };
  if (input.mode === 'create') return fillTemplate((input.preset ? spec.titles?.preset : undefined) ?? spec.titles?.create ?? input.fallback, params);
  const edit = fillTemplate(spec.titles?.edit ?? input.fallback, params);
  if (input.mode === 'edit') return edit;
  return spec.titles?.view ? fillTemplate(spec.titles.view, params) : lockedCaption(edit, input.reason, { readOnly: input.readOnlyWord });
}

/** The fields the entries of the form lock now (a lock rule holds unless its conditions match). */
export function lockedByRules(spec: FormWindowSpec, entries: Record<string, unknown>): string[] {
  return (spec.locks ?? []).filter((rule) => !matches(entries, rule.unless)).map((rule) => rule.field);
}

/** The entity as the window names its fields: captions and help of the window over those of the entity. */
export function withCaptions(def: EntityDef, spec: FormWindowSpec): EntityDef {
  if (!spec.captions && !spec.help && !spec.readOnly) return def;
  const fields = def.fields.map((field): FieldDef => {
    const label = spec.captions?.[field.key];
    const help = spec.help?.[field.key] ?? spec.readOnly?.[field.key];
    return label === undefined && help === undefined ? field : { ...field, ...(label !== undefined ? { label } : {}), ...(help !== undefined ? { help } : {}) };
  });
  return { ...def, fields };
}

export interface ArrangedSection {
  kind: 'fields' | FormExtraSpec['kind'];
  /** The group key of a section of fields, the id of an extra. */
  id: string;
  title: string;
  columns?: number;
  note?: string;
  view: string;
  extra?: FormExtraSpec;
}

const inMode = (modes: readonly WindowMode[] | undefined, mode: WindowMode): boolean => !modes || modes.includes(mode);

/**
 * The sections of a window in order: the groups of fields in the order the form gives them, each followed by the
 * extras that name it; an extra that names no group (or one the form does not show) comes first. Each belongs to a
 * view of the form: the first one unless it names another.
 */
export function arrangeSections(spec: FormWindowSpec, groups: readonly string[], mode: WindowMode): ArrangedSection[] {
  const first = spec.views?.[0] ?? '';
  const viewOf = (view: string | undefined): string => (view !== undefined && (spec.views ?? []).includes(view) ? view : first);
  const extras = (spec.extras ?? []).filter((extra) => inMode(extra.modes, mode));
  const asSection = (extra: FormExtraSpec): ArrangedSection => ({ kind: extra.kind, id: extra.id, title: extra.title ?? '', view: viewOf(extra.view), extra });
  const out: ArrangedSection[] = extras.filter((extra) => extra.after === undefined || !groups.includes(extra.after)).map(asSection);
  for (const group of groups) {
    const section = spec.sections?.[group];
    if (inMode(section?.modes, mode)) out.push({ kind: 'fields', id: group, title: section?.title ?? group, columns: section?.columns, note: section?.note, view: viewOf(section?.view) });
    out.push(...extras.filter((extra) => extra.after === group).map(asSection));
  }
  return out;
}

/** The views a window really shows: those of the pack that hold a section, in order; none when there is one at most. */
export function shownViews(spec: FormWindowSpec, sections: readonly ArrangedSection[]): string[] {
  const used = (spec.views ?? []).filter((view) => sections.some((section) => section.view === view));
  return used.length > 1 ? used : [];
}

/** The gesture a window writes, as the history names it: the pack's own name, else the generic one. */
export function gestureLabel(spec: FormWindowSpec, kind: 'create' | 'edit', fallback: string): string {
  return spec.gestures?.[kind] ?? fallback;
}

export interface ManyOutcome { created: number; refused: { label: string; reason: string }[] }

/** What is said of the records a "one per value" creation refused: the heading, then one line per record. */
export function refusedText(spec: ManySpec | undefined, refused: ManyOutcome['refused'], fallbackHeading: string): string {
  if (refused.length === 0) return '';
  const line = spec?.refusedLine ?? '- {label}: {reason}';
  return [spec?.refusedHeading ?? fallbackHeading, '', ...refused.map((item) => fillTemplate(line, item))].join('\n');
}

/** The list windows shown in the window of an entity: those whose rows hang under its records. */
export function listWindowsOf(feature: FormsFeature, parent: EntityDef, schema: readonly EntityDef[]): ListWindowSpec[] {
  return (feature.windows ?? []).filter((spec) => {
    const links = schema.find((def) => def.key === spec.entity)?.fields.find((field) => field.key === spec.parentField);
    return links?.ref === parent.key;
  });
}

/** True when every field a preset must give for the "preset" title is there (the cell of a matrix says project, line and type). */
export function isPresetOpening(spec: FormWindowSpec, preset: Record<string, unknown> | undefined): boolean {
  const wanted = spec.lockedOnPreset ?? [];
  return wanted.length > 0 && wanted.every((field) => preset !== undefined && preset[field] !== undefined && preset[field] !== null && preset[field] !== '');
}

/**
 * The arrangement of a form with the fields its window takes although the engine computes them: an arrangement
 * leaves such fields out (nobody types them), so each one is put back where the layout of the pack (`delivered`)
 * has it - its group, and its rank after the nearest field before it that the arrangement kept.
 */
export function layoutWithTaken(arranged: FormLayout, delivered: FormLayout, takes: readonly string[] | undefined): FormLayout {
  if (!takes || takes.length === 0) return arranged;
  const order = [...(arranged.order ?? [])];
  const groups = { ...arranged.groups };
  for (const key of takes) {
    const group = delivered.groups?.[key];
    if (group !== undefined) groups[key] = group;
    const at = delivered.order?.indexOf(key) ?? -1;
    if (at < 0 || order.includes(key)) continue;
    let placed = false;
    for (let before = at - 1; before >= 0 && !placed; before--) {
      const rank = order.indexOf(delivered.order![before]!);
      if (rank >= 0) { order.splice(rank + 1, 0, key); placed = true; }
    }
    if (!placed) order.unshift(key);
  }
  return { ...arranged, order, groups };
}

/** F-SCH-24: what is said when a record this window needs before a creation does not exist yet ("There is no part yet: ..."); undefined when all exist. */
export function missingRequirement(spec: FormWindowSpec, exists: (entity: string) => boolean): string | undefined {
  return (spec.requires ?? []).find((required) => !exists(required.entity))?.message;
}
