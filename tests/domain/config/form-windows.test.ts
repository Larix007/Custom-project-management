// The windows of the records as a pack describes them (`features.forms`): titles by mode, sections and views,
// locks, list windows, the one-record-per-value creation. Pure functions; the Tracker words are in its pack.
import { describe, expect, it } from 'vitest';
import {
  arrangeSections, gestureLabel, isPresetOpening, layoutWithTaken, listWindowsOf, lockedByRules, lockedCaption, missingRequirement, readFormsFeature, refusedText, shownViews,
  windowSpecOf, windowTitle, withCaptions, type FormWindowSpec, type FormsFeature,
} from '../../../src/domain/config/form-windows';
import type { EntityDef } from '../../../src/domain/model/schema';

const words = { readOnlyWord: 'Read only' };
const spec: FormWindowSpec = {
  titles: { create: 'New Activity', preset: 'New Activity from Schedule', edit: 'Edit Activity' },
  gestures: { edit: 'Edit Activity' },
  views: ['General', 'Fields'],
  sections: { '': {}, Budget: { title: 'Budget', columns: 2 }, Ids: { view: 'Fields', note: 'Grey boxes are read only.' }, Source: { modes: ['edit', 'view'] } },
  extras: [
    { id: 'gap', kind: 'info', after: 'Budget', part: 'budget.item' },
    { id: 'tasks', kind: 'list', after: 'Budget', window: 'tasks', pending: 'Tasks (available after save)' },
    { id: 'read', kind: 'info', view: 'Fields', part: 'matrix.columns', keys: ['PART'], modes: ['edit', 'view'] },
  ],
  locks: [{ field: 'justification', unless: [{ field: 'status', op: 'eq', value: 'CANCELLED' }] }],
  lockedOnPreset: ['line', 'type'],
};

describe('the window of a record as a pack describes it', () => {
  it('F-SCH-07 R-APP-68 a window opened read only says so in its title, with the first line of the reason cut at 80 characters', () => {
    expect(lockedCaption('Edit Activity', '', { readOnly: 'Read only' })).toBe('Edit Activity - Read only');
    expect(lockedCaption('Edit Activity', 'Opened by Ana.\nTry later.', { readOnly: 'Read only' })).toBe('Edit Activity - Read only: Opened by Ana.');
    const long = lockedCaption('Edit Activity', 'x'.repeat(120), { readOnly: 'Read only' });
    expect(long.endsWith(`${'x'.repeat(77)}...`)).toBe(true);
  });

  it('F-SCH-12 F-SCH-13 the title follows the mode: New, New from the place that says what it is, Edit, read only with its reason', () => {
    const base = { label: 'Activity', fallback: 'New activity', ...words };
    expect(windowTitle(spec, { ...base, mode: 'create' })).toBe('New Activity');
    expect(windowTitle(spec, { ...base, mode: 'create', preset: true })).toBe('New Activity from Schedule');
    expect(windowTitle(spec, { ...base, mode: 'edit' })).toBe('Edit Activity');
    expect(windowTitle(spec, { ...base, mode: 'view', reason: 'Archive.' })).toBe('Edit Activity - Read only: Archive.');
    expect(windowTitle({ titles: { edit: 'Edit Task', view: 'Task Details' } }, { ...base, mode: 'view' })).toBe('Task Details');
    // Without a title of the pack, the generic one.
    expect(windowTitle({}, { ...base, mode: 'create' })).toBe('New activity');
  });

  it('F-SCH-12 the cell of a schedule gives the line and the type: the window is "from Schedule" only when both are given', () => {
    expect(isPresetOpening(spec, { line: 'L1', type: 'T1' })).toBe(true);
    expect(isPresetOpening(spec, { line: 'L1' })).toBe(false);
    expect(isPresetOpening(spec, undefined)).toBe(false);
    expect(isPresetOpening({}, { line: 'L1', type: 'T1' })).toBe(false);
  });

  it('F-SCH-15 F-SCH-25 C-SCH-39 the sections follow the groups of the form, each extra after the group it names, each in its view', () => {
    const edit = arrangeSections(spec, ['', 'Budget', 'Ids', 'Source'], 'edit');
    expect(edit.map((section) => `${section.kind}:${section.id}@${section.view}`)).toEqual([
      'info:read@Fields', 'fields:@General', 'fields:Budget@General', 'info:gap@General', 'list:tasks@General', 'fields:Ids@Fields', 'fields:Source@General',
    ]);
    expect(edit.find((section) => section.id === 'Ids')?.note).toBe('Grey boxes are read only.');
    expect(shownViews(spec, edit)).toEqual(['General', 'Fields']);
    // A new record: no read-only lines of the saved record, no section of the edit mode.
    const create = arrangeSections(spec, ['', 'Budget', 'Ids', 'Source'], 'create');
    expect(create.map((section) => section.id)).toEqual(['', 'Budget', 'gap', 'tasks', 'Ids']);
    // One view at most is no view at all.
    expect(shownViews(spec, arrangeSections(spec, ['', 'Budget'], 'create'))).toEqual([]);
  });

  it('F-SCH-13 a field is locked unless the entries match: the justification is typed only while the status is cancelled', () => {
    expect(lockedByRules(spec, { status: 'OPEN' })).toEqual(['justification']);
    expect(lockedByRules(spec, { status: 'CANCELLED' })).toEqual([]);
  });

  it('F-SCH-14 a field the engine computes and the window takes goes back to its place in the delivered layout', () => {
    const delivered = { order: ['type', 'status', 'start', 'end', 'lead'], groups: { type: 'Activity', status: 'Activity', start: 'Schedule', end: 'Schedule', lead: 'Schedule' } };
    // The arrangement of a form leaves the computed field out.
    const arranged = { order: ['type', 'status', 'end', 'lead'], groups: { type: 'Activity', status: 'Activity', end: 'Schedule', lead: 'Schedule' } };
    expect(layoutWithTaken(arranged, delivered, ['start'])).toEqual({ order: ['type', 'status', 'start', 'end', 'lead'], groups: { ...arranged.groups, start: 'Schedule' } });
    expect(layoutWithTaken(arranged, delivered, undefined)).toBe(arranged);
    expect(layoutWithTaken({ order: ['end'] }, { order: ['start', 'end'] }, ['start']).order).toEqual(['start', 'end']);
  });

  it('F-SCH-16 F-SCH-26 F-SCH-30 a list window belongs to the window of the entity its rows hang under', () => {
    const schema = [
      { key: 'activity', label: 'Activity', labelPlural: 'Activities', fields: [] },
      { key: 'task', label: 'Task', labelPlural: 'Tasks', fields: [{ key: 'activity', label: 'Activity', kind: 'ref', ref: 'activity' }] },
    ] as unknown as EntityDef[];
    const feature: FormsFeature = readFormsFeature({
      forms: { task: { titles: { create: 'New Task' } } },
      windows: [{ id: 'tasks', entity: 'task', parentField: 'activity', title: 'Tasks - {parent}', columns: [{ field: 'title' }] }, { entity: 'broken' }],
    });
    expect(feature.windows?.map((window) => window.id)).toEqual(['tasks']);
    expect(listWindowsOf(feature, schema[0]!, schema).map((window) => window.id)).toEqual(['tasks']);
    expect(listWindowsOf(feature, schema[1]!, schema)).toEqual([]);
    expect(windowSpecOf(feature, 'task').titles?.create).toBe('New Task');
    expect(windowSpecOf(feature, 'other')).toEqual({});
    expect(readFormsFeature(undefined)).toEqual({});
  });

  it('F-SCH-24 the records a "one per value" creation refused are named under one heading, one line each', () => {
    const many = { field: 'part', refusedHeading: 'Some PN Levels could not be created:', refusedLine: '- Part {label}: {reason}' };
    expect(refusedText(many, [{ label: '0332', reason: 'Already in the project.' }], 'Refused:')).toBe('Some PN Levels could not be created:\n\n- Part 0332: Already in the project.');
    expect(refusedText(undefined, [{ label: 'A', reason: 'no' }], 'Refused:')).toBe('Refused:\n\n- A: no');
    expect(refusedText(many, [], 'Refused:')).toBe('');
  });

  it('F-SCH-24 a creation that needs other records to exist says which one is missing, in the order the pack gives', () => {
    const needs: FormWindowSpec = { requires: [{ entity: 'project', message: 'There is no project yet.' }, { entity: 'part', message: 'There is no part yet.' }] };
    expect(missingRequirement(needs, () => false)).toBe('There is no project yet.');
    expect(missingRequirement(needs, (entity) => entity === 'project')).toBe('There is no part yet.');
    expect(missingRequirement(needs, () => true)).toBeUndefined();
    expect(missingRequirement({}, () => false)).toBeUndefined();
  });

  it('C-SCH-52 the gesture of a window is named in the history as the pack words it; captions and read-only tips come over those of the entity', () => {
    expect(gestureLabel(spec, 'edit', 'Edit: activity')).toBe('Edit Activity');
    expect(gestureLabel(spec, 'create', 'New: activity')).toBe('New: activity');
    const def = { key: 'task', label: 'Task', labelPlural: 'Tasks', fields: [{ key: 'followUp', label: 'Postponed Until', kind: 'date' }, { key: 'ece', label: 'ECE', kind: 'text' }] } as unknown as EntityDef;
    const named = withCaptions(def, { captions: { followUp: 'Next follow-up' }, readOnly: { ece: 'From the import: read only.' } });
    expect(named.fields.map((field) => [field.label, field.help])).toEqual([['Next follow-up', undefined], ['ECE', 'From the import: read only.']]);
    expect(withCaptions(def, {})).toBe(def);
  });
});
