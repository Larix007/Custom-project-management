// The window of a record as the pack describes it (`features.forms`) and the
// form parts the features plug in: what the drawer asks them while the form
// is typed in (live recalculation, choices, locks, lines) and when it is
// saved (problems, questions, a save that arbitrates). No rendering here.
import {
  FORMS_FEATURE, arrangeSections, listWindowOf, lockedByRules, readFormsFeature, shownViews, windowSpecOf, windowTitle,
  type ArrangedSection, type FormWindowSpec, type FormsFeature, type ListWindowSpec, type WindowMode,
} from '../../../domain/config/form-windows';
import type { Rec, Refusal, Result } from '../../../domain/model/records';
import type { EntityDef, FieldDef } from '../../../domain/model/schema';
import { recordTitle } from '../../../domain/records';
import type { FormInfoLine, FormPart, FormPartInput, FormSave } from '../../../application/plugins/form-parts';
import type { Choice } from '../../kit/choices';
import type { FormSection, FormState } from '../../kit/form';
import type { App } from '../../shell/app-model';

export interface RecordWindow {
  feature: FormsFeature;
  spec: FormWindowSpec;
  parts: FormPart<App>[];
}

/** F-SCH-27: the name of a record in the sentences about it: the one a feature gives when its window asks for it ("P-100 / 0332417130"), else its title. */
export function recordName(app: App, def: EntityDef, record: Rec): string {
  const named = windowSpecOf(formsFeature(app), def.key).named;
  return (named ? app.plugins.listParts.get(named.part)?.text(app, def.key, record, named.key) : undefined) || recordTitle(def, record, app.ws.store);
}

export function formsFeature(app: App): FormsFeature {
  return readFormsFeature(app.ws.config.feature<unknown>(FORMS_FEATURE));
}

/** The window of an entity: what the pack says of it, with the parts it names that a feature registered. */
export function recordWindow(app: App, entity: string): RecordWindow {
  const feature = formsFeature(app);
  const spec = windowSpecOf(feature, entity);
  const parts = (spec.parts ?? []).map((name) => app.plugins.formParts.get(name)).filter((part): part is FormPart<App> => part !== undefined);
  return { feature, spec, parts };
}

export function listWindow(app: App, id: string): ListWindowSpec | undefined {
  return listWindowOf(formsFeature(app), id);
}

export function partInput(def: EntityDef, mode: WindowMode, record: Rec | undefined, state: FormState): FormPartInput {
  return { entity: def.key, mode, record, draft: state.draft, opening: state.opening, typed: state.typed };
}

/** The entries that follow a field that was left: each part sees what the parts before it changed. */
export function leftPatch(app: App, win: RecordWindow, input: FormPartInput, field: string): Record<string, unknown> | undefined {
  let patch: Record<string, unknown> | undefined;
  for (const part of win.parts) {
    const own = part.fieldLeft?.(app, patch ? { ...input, draft: { ...input.draft, ...patch } } : input, field);
    if (own && Object.keys(own).length > 0) patch = { ...patch, ...own };
  }
  return patch;
}

export function partChoices(app: App, win: RecordWindow, input: FormPartInput, field: FieldDef): Choice[] | undefined {
  for (const part of win.parts) {
    const own = part.choices?.(app, input, field);
    if (own) return own;
  }
  return undefined;
}

/** The fields locked now: by the rules of the pack on the entries, and by the parts. */
export function lockedFields(app: App, win: RecordWindow, input: FormPartInput): string[] {
  return [...lockedByRules(win.spec, input.draft), ...win.parts.flatMap((part) => part.locked?.(app, input) ?? [])];
}

/** The lines of an `info` section: those of the part it names. */
export function infoLines(app: App, partName: string | undefined, input: FormPartInput, keys?: readonly string[]): FormInfoLine[] {
  return (partName ? app.plugins.formParts.get(partName) : undefined)?.info?.(app, input, keys) ?? [];
}

/** What a new record owes to its preset, from the parts (the default lead time of the type picked). */
export function partDefaults(app: App, win: RecordWindow, input: FormPartInput): Record<string, unknown> {
  return Object.assign({}, ...win.parts.map((part) => part.defaults?.(app, input) ?? {})) as Record<string, unknown>;
}

/** What the parts add to the values the form read (the fields of the engine the window takes). */
export function partValues(app: App, win: RecordWindow, input: FormPartInput): Record<string, unknown> {
  return Object.assign({}, ...win.parts.map((part) => part.values?.(app, input) ?? {})) as Record<string, unknown>;
}

export function partProblem(app: App, win: RecordWindow, input: FormPartInput, save: FormSave): Refusal | undefined {
  for (const part of win.parts) {
    const problem = part.problem?.(app, input, save);
    if (problem) return problem;
  }
  return undefined;
}

export function partQuestions(app: App, win: RecordWindow, input: FormPartInput, save: FormSave): string[] {
  return win.parts.flatMap((part) => part.questions?.(app, input, save) ?? []);
}

/** The save of the first part that takes it; undefined when the generic use case saves. */
export function partSave(app: App, win: RecordWindow, input: FormPartInput, save: FormSave): Result<Rec> | undefined {
  for (const part of win.parts) {
    const saved = part.save?.(app, input, save);
    if (saved) return saved;
  }
  return undefined;
}

/** The sections of the window as the form draws them, and the views it shows. */
export function windowSections(win: RecordWindow, groups: readonly string[], mode: WindowMode, groupLabel: (key: string) => string): { sections: (FormSection & { extra?: ArrangedSection['extra'] })[]; views: string[] } {
  const arranged = arrangeSections(win.spec, groups, mode);
  const views = shownViews(win.spec, arranged);
  return {
    views,
    sections: arranged.map((section) => ({
      kind: section.kind, id: section.id, columns: section.columns, note: section.note, view: views.length > 0 ? section.view : undefined, extra: section.extra,
      title: section.kind === 'fields' ? (win.spec.sections?.[section.id]?.title ?? groupLabel(section.id)) : section.title,
    })),
  };
}

export interface TitleContext { mode: WindowMode; preset?: boolean; reason?: string; label: string; fallback: string }

export function titleOf(app: App, win: RecordWindow, context: TitleContext): string {
  return windowTitle(win.spec, { ...context, readOnlyWord: app.t('form.readOnly') });
}
