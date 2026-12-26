// The windows of the Schedule as the Tracker pack declares them (`features.forms`): every name the pack gives
// exists - a field, a group, a part a feature registered, a command, a column of the catalogue - and the words are
// those of the Tracker (frm_activity, frm_task, frm_transition, frm_sourcing_line, Sch_Tasks, Sch_Transitions).
import { describe, expect, it } from 'vitest';
import { arrangeSections, isPresetOpening, listWindowsOf, readFormsFeature, shownViews, windowTitle, type FormWindowSpec } from '../../src/domain/config/form-windows';
import { workspaceLayout } from '../../src/domain/config/form-layout';
import type { EntityDef } from '../../src/domain/model/schema';
import { cascadeText, deleteQuestion } from '../../src/domain/records';
import { fillTemplate } from '../../src/domain/util/text';
import { heldNoteOf } from '../../src/ui/kit/form/choices';
import { trackerPack } from '../../src/packs/tracker';
import { LEVEL_READ_COLUMNS } from '../../src/packs/tracker/features/forms';
import { LEVEL_FIELD_GROUPS } from '../../src/packs/tracker/features/level-fields';

const SOURCES = import.meta.glob('../../src/ui/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const found = (pattern: RegExp): Set<string> => {
  const out = new Set<string>();
  for (const text of Object.values(SOURCES)) for (const match of text.matchAll(pattern)) out.add(match[1]!);
  return out;
};
/** What the features register, read in their source. */
const FORM_PARTS = found(/formParts\.register\('([\w.]+)'/g);
const LIST_PARTS = found(/listParts\.register\('([\w.]+)'/g);
const COMMANDS = found(/\bid: '([a-zA-Z][\w]*(?:\.[\w]+)+)'/g);

const feature = readFormsFeature(trackerPack.features.forms);
const forms = feature.forms ?? {};
const windows = feature.windows ?? [];
const schema = trackerPack.entities;
const entity = (key: string): EntityDef => schema.find((def) => def.key === key)!;
const fieldKeys = (key: string): Set<string> => new Set(entity(key).fields.map((field) => field.key));
const labels = trackerPack.labels ?? {};
const menuOf = (featureKey: string): string[] => ((trackerPack.features[featureKey] as { menu?: string[] }).menu ?? []);
const words = { label: 'x', fallback: 'x', readOnlyWord: 'Read only' };
const title = (spec: FormWindowSpec, mode: 'create' | 'edit' | 'view', preset = false): string => windowTitle(spec, { ...words, mode, preset });
/** The groups of the form of an entity, in the order its delivered layout draws them. */
const groupsOf = (key: string): string[] => {
  const layout = workspaceLayout(entity(key));
  const byKey = new Map(entity(key).fields.map((field) => [field.key, field]));
  const ordered = [...(layout.order ?? []), ...entity(key).fields.map((field) => field.key).filter((field) => !(layout.order ?? []).includes(field))];
  const groups = new Set<string>();
  for (const field of ordered) groups.add(layout.groups?.[field] ?? byKey.get(field)?.group ?? '');
  return [...groups];
};

describe('the windows of the Schedule in the Tracker pack', () => {
  it('F-SCH-12 F-SCH-17 F-SCH-24 F-SCH-31 every name a window gives exists: fields, groups, parts of the features, list windows, commands', () => {
    // `project`: R-DAT-56, the form of a new project opens on the default currency (part `budget.currency`).
    // `purchaseOrder`: R-BUD-87, reopening a closed order is asked by the form (part `budget.order`).
    // Adapted with C-BUD-58: the line of a purchase order has its own window title (Bud_Orders.TITLE_LINE).
    // `externalRef`, `quote`: F-IMP-15, how a document and a quote are named in the sentences about them (no other rule).
    expect(Object.keys(forms).sort()).toEqual(['activity', 'externalRef', 'poLine', 'project', 'projectEvent', 'purchaseOrder', 'quote', 'sourcing', 'task', 'transition']);
    for (const [key, spec] of Object.entries(forms)) {
      const fields = fieldKeys(key);
      const named = [
        ...Object.keys(spec.captions ?? {}), ...Object.keys(spec.readOnly ?? {}), ...(spec.lockedOnPreset ?? []), ...(spec.lockedOnEdit ?? []), ...(spec.takes ?? []),
        ...(spec.hidden ?? []), ...(spec.locks ?? []).map((lock) => lock.field), ...(spec.many ? [spec.many.field] : []),
      ];
      expect(named.filter((field) => !fields.has(field)), `fields of ${key}`).toEqual([]);
      const groups = groupsOf(key);
      expect(Object.keys(spec.sections ?? {}).filter((group) => !groups.includes(group)), `groups of ${key}`).toEqual([]);
      expect((spec.parts ?? []).filter((part) => !FORM_PARTS.has(part)), `parts of ${key}`).toEqual([]);
      for (const extra of spec.extras ?? []) {
        if (extra.part) expect(FORM_PARTS.has(extra.part), `${key}.${extra.id}: part ${extra.part}`).toBe(true);
        if (extra.window) expect(windows.some((window) => window.id === extra.window), `${key}.${extra.id}: window ${extra.window}`).toBe(true);
        for (const command of extra.commands ?? []) expect(COMMANDS.has(command), `${key}.${extra.id}: command ${command}`).toBe(true);
        if (extra.after !== undefined && extra.after !== '') expect(groups, `${key}.${extra.id} after`).toContain(extra.after);
      }
    }
    for (const window of windows) {
      const fields = fieldKeys(window.entity);
      const parent = entity(window.entity).fields.find((field) => field.key === window.parentField);
      expect(parent?.kind, `${window.id}: parent`).toBe('ref');
      for (const column of window.columns) {
        if (column.field) expect(fields.has(column.field), `${window.id}: column ${column.field}`).toBe(true);
        if (column.part) expect(LIST_PARTS.has(column.part), `${window.id}: part ${column.part}`).toBe(true);
      }
      if (window.parentText) expect(LIST_PARTS.has(window.parentText.part), `${window.id}: parent text`).toBe(true);
    }
  });

  it('F-SCH-12 F-SCH-13 the activity form: New Activity, New Activity from Schedule (PN Level and type fixed by the cell), Edit Activity; its frames in the order of frm_activity', () => {
    const spec = forms.activity!;
    expect([title(spec, 'create'), title(spec, 'create', true), title(spec, 'edit')]).toEqual(['New Activity', 'New Activity from Schedule', 'Edit Activity']);
    expect(title(spec, 'view')).toBe('Edit Activity - Read only');
    expect(isPresetOpening(spec, { transition: 't', type: 'y' })).toBe(true);
    expect(spec.lockedOnPreset).toEqual(['transition', 'type']);
    // F-SCH-13: the project, the PN Level and the type of an existing activity are shown and never changed here.
    expect(spec.lockedOnEdit).toEqual(['project', 'transition', 'type']);
    // F-SCH-14: the start date is typed in the form although the engine computes the field.
    expect(spec.takes).toEqual(['startDate']);
    expect(spec.parts).toEqual(['work.dates', 'budget.item', 'agenda.followUp']);
    expect(spec.captions).toMatchObject({ postponedUntil: 'Next follow-up', forecastedTotalCost: 'Forecasted Cost' });
    const edit = arrangeSections(spec, groupsOf('activity'), 'edit').map((section) => section.title ?? section.id);
    const frames = ['Activity', 'Schedule', 'Budget', 'Comments', 'Cancellation Justification', 'Source'];
    expect(edit.filter((name) => frames.includes(name))).toEqual(frames);
    // The Source frame (where the activity comes from) is of the saved activity only.
    expect(arrangeSections(spec, groupsOf('activity'), 'create').map((section) => section.title ?? section.id)).not.toContain('Source');
    // The cancellation is justified only while the status is cancelled.
    expect(spec.locks).toEqual([{ field: 'cancellationJustification', unless: [{ field: 'status', op: 'eq', value: 'CANCELLED' }] }]);
    expect(spec.gestures).toEqual({ create: 'New Activity', edit: 'Edit Activity' });
  });

  it('F-SCH-15 C-SCH-59 the Budget frame of the activity form: the lines of the budget, the ECE line, Spread... and Open Budget; F-SCH-16 its tasks once saved', () => {
    const spec = forms.activity!;
    const extras = Object.fromEntries((spec.extras ?? []).map((extra) => [extra.id, extra]));
    expect(extras.budget).toMatchObject({ kind: 'info', after: 'Budget', part: 'budget.item' });
    expect(extras.ece).toMatchObject({ kind: 'info', after: 'Budget', part: 'imports.estimate', keys: ['currency'] });
    expect(extras.budgetActions).toMatchObject({ kind: 'actions', commands: ['budget.spread', 'budget.open'] });
    expect(extras.tasks).toMatchObject({ kind: 'list', window: 'tasks', pending: 'Tasks (available after save)' });
    // A new activity has no saved budget action and no ECE line yet.
    const create = arrangeSections(spec, groupsOf('activity'), 'create').map((section) => section.id);
    expect(create).toContain('budget');
    expect(create).not.toContain('ece');
    expect(create).not.toContain('budgetActions');
    expect([labels['imports.breakdown.none'], labels['imports.breakdown.head']]).toEqual(['ECE: no row for this activity.', 'ECE']);
    // C-SCH-59: four cost categories are counted; Information costs nothing.
    const estimate = trackerPack.features.imports as { estimate?: unknown };
    expect(JSON.stringify(estimate)).toContain('Labour');
  });

  it('F-SCH-16 F-SCH-17 F-SCH-18 the Tasks window of an activity and the form of a task, in the words of Sch_Tasks', () => {
    const window = windows.find((candidate) => candidate.id === 'tasks')!;
    expect(window).toMatchObject({ entity: 'task', parentField: 'activity', title: 'Tasks - {parent}', command: 'Tasks...' });
    expect(listWindowsOf(feature, entity('activity'), schema).map((candidate) => candidate.id)).toEqual(['tasks']);
    expect(window.messages).toEqual({ needsParent: 'Select the cell of an activity first.', parentGone: 'This activity no longer exists. Refresh the sheet.' });
    const spec = forms.task!;
    expect([title(spec, 'create'), title(spec, 'edit')]).toEqual(['New Task', 'Edit Task']);
    expect(spec.lockedOnEdit).toEqual(['activity']);
    expect(spec.parts).toEqual(['agenda.followUp']);
    // F-SCH-18: the question of a deletion, and where a deleted task comes back from.
    expect(fillTemplate(labels['records.deleteOne.task']!, { title: 'Order tooling' })).toBe("Delete the task 'Order tooling'?");
    expect(fillTemplate(labels['records.deleteMany.task']!, { count: 3 })).toBe('Delete the 3 selected tasks?');
    expect(labels['records.deleteRestorable.task']).toBe('Nothing is erased: Setup > Restore Deleted... restores a deleted task.');
  });

  it('F-SCH-24 F-SCH-25 C-SCH-39 C-SCH-40 the PN Level form: General and PN Level Fields, the ten groups of the view, its read-only columns and the ECE information', () => {
    const spec = forms.transition!;
    expect([title(spec, 'create'), title(spec, 'edit')]).toEqual(['New PN Level', 'Edit PN Level']);
    expect(spec.gestures).toEqual({ create: 'New PN Level', edit: 'Edit PN Level' });
    // F-SCH-27: a PN Level is named "<project> / <part>" in the sentences about it, by the feature that knows its line.
    expect(spec.named).toEqual({ part: 'work.labels', key: 'line' });
    expect(LIST_PARTS.has(spec.named!.part)).toBe(true);
    expect(spec.views).toEqual(['General', 'PN Level Fields']);
    // F-SCH-24: one PN Level per part picked; F-SCH-25: the project and the part of an existing one are fixed.
    expect(spec.many?.field).toBe('part');
    expect(spec.many).toMatchObject({ required: 'Please select at least one Part.', refusedHeading: 'Some PN Levels could not be created:' });
    // Sch_Transitions.NewTransition: nothing to pick from yet.
    expect(spec.requires).toEqual([
      { entity: 'project', message: 'There is no project yet: create one first (Home, Projects).' }, { entity: 'part', message: 'There is no part yet: create one first (Home, Parts).' },
    ]);
    expect(spec.lockedOnEdit).toEqual(['project', 'part']);
    const sections = arrangeSections(spec, groupsOf('transition'), 'edit');
    expect(shownViews(spec, sections)).toEqual(['General', 'PN Level Fields']);
    const inFields = sections.filter((section) => section.view === 'PN Level Fields');
    // C-SCH-39: the ten groups, in the order of Sch_LevelFields.Layout; the legend closes the view.
    expect(inFields.filter((section) => section.kind === 'fields').map((section) => section.title)).toEqual(LEVEL_FIELD_GROUPS.map(([group]) => group));
    expect(LEVEL_FIELD_GROUPS).toHaveLength(10);
    expect(inFields.at(-1)?.note).toMatch(/read only|read-only/i);
    // The columns the view only reads come from the catalogue of the Schedule, by their code.
    const read = (spec.extras ?? []).find((extra) => extra.id === 'levelRead')!;
    expect(read).toMatchObject({ kind: 'info', part: 'matrix.columns', keys: LEVEL_READ_COLUMNS });
    const catalogue = (trackerPack.features.matrix as { columns: { code: string }[] }).columns.map((column) => column.code);
    expect(LEVEL_READ_COLUMNS.filter((code) => !catalogue.includes(code))).toEqual([]);
    expect(LEVEL_READ_COLUMNS).toEqual(['PART', 'PDESC', 'T.DEMAND', 'FSCTRY', 'T.UPRICE', 'T.TOOLING', 'T.RM']);
    // C-SCH-40: the six ECE columns, written by the import and read only, in the "Sourcing & ECE information" of General.
    const ece = entity('transition').fields.filter((field) => field.group === 'ece');
    expect(ece.map((field) => field.label)).toEqual(['ECE QTY New HW', 'ECE QTY Old HW', 'ECE Change Request', 'ECE New PN Required', 'ECE Consumed Material Qty', 'ECE Comments']);
    expect(ece.every((field) => field.readOnly === true)).toBe(true);
    expect(sections.find((section) => section.id === 'ece')).toMatchObject({ title: 'Sourcing & ECE information', view: 'General' });
    expect(arrangeSections(spec, groupsOf('transition'), 'create').some((section) => section.id === 'ece')).toBe(false);
  });

  it('F-SCH-26 F-SCH-30 F-SCH-31 the PN Levels list with its Other Current column, the Suppliers window of a PN Level and the Sourcing Line form', () => {
    const levels = windows.find((candidate) => candidate.id === 'pnLevels')!;
    expect(levels).toMatchObject({ entity: 'transition', parentField: 'project', command: 'All PN Levels...' });
    expect(levels.columns.map((column) => column.label ?? column.field)).toEqual(['Project', 'Part', 'From Supplier', 'Other Current', 'To Supplier', 'status', 'priority']);
    expect(levels.columns[3]).toMatchObject({ part: 'work.sourcing', key: 'other:CURRENT' });
    const suppliers = windows.find((candidate) => candidate.id === 'suppliers')!;
    expect(suppliers).toMatchObject({ entity: 'sourcing', parentField: 'transition', title: 'Suppliers - {parent}' });
    // Sch_Sourcing.EditLines: Role, Supplier, USM/VSM, Plant, Cur., Unit Cost, Quota, Quote.
    expect(suppliers.columns.map((column) => column.label ?? entity('sourcing').fields.find((field) => field.key === column.field)?.label))
      .toEqual(['Role', 'Supplier', 'USM/VSM', 'Plant', 'Cur.', 'Unit Cost', 'Quota', 'Quote']);
    expect(suppliers.messages?.parentGone).toBe('This PN Level no longer exists. Refresh the sheet.');
    expect(title(forms.sourcing!, 'create')).toBe('Sourcing Line');
    expect(forms.sourcing!.parts).toEqual(['work.sourcing']);
  });

  it('F-SCH-27 Delete PN Level: the question names the PN Level, what leaves every view and list with it, and where it comes back', () => {
    const impact = { counts: { transition: 1, activity: 5, task: 2 }, records: [] } as unknown as Parameters<typeof cascadeText>[0];
    const cascade = cascadeText(impact, 'transition', 1, schema);
    expect(cascade).toBe('- 5 activities\n- 2 tasks');
    const question = deleteQuestion({
      ask: fillTemplate(labels['records.deleteOne.transition']!, { title: 'P-100 / 0332417130' }), withCascade: fillTemplate(labels['records.deleteWith.transition']!, { cascade }),
      alone: labels['records.deleteAlone.transition'], after: labels['records.deleteRestorable.transition']!, spaced: true,
    }, cascade);
    expect(question).toBe('Delete PN Level P-100 / 0332417130?\n\nIt leaves every view and list with:\n- 5 activities\n- 2 tasks\n\nNothing is erased: Setup > Restore Deleted... brings it back.');
    expect(fillTemplate(labels['records.deleteMany.transition']!, { count: 2 })).toBe('Delete the 2 selected PN Levels?');
  });

  it('F-SCH-07 F-SCH-08 F-SCH-09 F-SCH-34 F-SCH-40 the windows are reached from the Schedule, the Gantt and the Agenda by the id of the record', () => {
    for (const id of ['work.addRootItem', 'window.tasks', 'window.suppliers', 'work.subset', 'work.predecessors']) expect(menuOf('matrix'), id).toContain(id);
    for (const id of ['window.tasks', 'window.suppliers', 'window.pnLevels', 'work.predecessors']) expect(menuOf('gantt'), id).toContain(id);
    const agenda = trackerPack.views.find((view) => view.id === 'agenda')!;
    expect((agenda.options as { menu: string[] }).menu).toContain('window.tasks');
    // The commands the menus name and the windows do not generate are registered by the interface.
    for (const id of ['work.addRootItem', 'work.subset', 'work.predecessors', 'planning.dependencies']) expect(COMMANDS.has(id), id).toBe(true);
    expect([labels['work.addRootItem'], labels['work.addRootItem.needsRoot']]).toEqual(['Add Project Activity', "Select a cell on one of the project's rows first."]);
    expect(labels['planning.deps.window']).toBe('Dependencies');
  });

  it('F-SCH-22 F-SCH-33 F-SCH-40 C-SCH-52 the gestures of the guide and of the windows are named in the Undo list as in the Tracker', () => {
    expect([labels['guide.dates.leadGesture'], labels['guide.dates.startGesture'], labels['guide.suppliers.gesture'], labels['work.subset.gesture']])
      .toEqual(['Change Lead Time', 'Set Start Date', 'Set Suppliers', 'Set Substantiation Type']);
    const steps = (trackerPack.features.guide as { steps: { id: string; actions?: { id: string; command?: string }[] }[] }).steps;
    expect(steps.find((step) => step.id === 'levels')!.actions!.find((action) => action.id === 'setType')).toMatchObject({ command: 'work.subset' });
    expect(labels['work.subset']).toBe('Set type...');
  });

  it('F-SCH-42 C-SCH-60 the form of a project event and the texts of absence: (project level), (not in the parts list), no type, --', () => {
    expect(forms.projectEvent).toMatchObject({ titles: { create: 'Add Project Event', edit: 'Edit Project Event' }, parts: ['work.events', 'variance.comment'], captions: { transition: 'PN Level' } });
    expect(entity('projectEvent').fields.find((field) => field.key === 'transition')?.options?.emptyLabel).toBe('(project level)');
    const t = (key: string): string => labels[key] ?? ({ 'kit.heldNote': 'no longer offered' } as Record<string, string>)[key] ?? key;
    expect([heldNoteOf(t, 'part'), heldNoteOf(t, 'supplier'), heldNoteOf(t, 'project'), heldNoteOf(t, undefined)])
      .toEqual(['(not in the parts list)', '(not in the supplier list)', 'no longer offered', 'no longer offered']);
    expect([labels['work.subset.noValue'], labels['work.subset.none']]).toEqual(['no type', '(none)']);
    const budget = JSON.stringify(trackerPack.features.budget);
    expect(budget).toContain('"none":"--"');
    expect(budget).toContain('negative, counted 0');
  });
});
