import { describe, expect, it } from 'vitest';
import type { Rec } from '../../../../src/domain/model/records';
import type { EntityDef } from '../../../../src/domain/model/schema';
import { listChoices, refChoices } from '../../../../src/ui/kit/form/choices';
import {
  formGroups, initialDraft, isDirty, lockedKeys, problemsByField, submitDraft,
} from '../../../../src/ui/kit/form/model';
import { fixture } from '../../../support/records';

const env = fixture();
const task: EntityDef = {
  key: 'item', label: 'Item', labelPlural: 'Items', removal: 'soft', undo: true, titleField: 'title',
  fields: [
    { key: 'project', label: 'Project', kind: 'ref', ref: 'project', required: true },
    { key: 'title', label: 'Title', kind: 'text', required: true },
    { key: 'status', label: 'Status', kind: 'list', list: 'STATUS', default: 'OPEN' },
    { key: 'due', label: 'Due', kind: 'date' },
    { key: 'cost', label: 'Cost', kind: 'money' },
    { key: 'done', label: 'Done', kind: 'bool', default: false },
    { key: 'tags', label: 'Tags', kind: 'multilist', list: 'SOURCE' },
  ],
};
const person = env.store.entityDef('person') as EntityDef;
const PROJECTS = [{ id: 'P1', label: 'Alpha', keys: ['A-1'] }, { id: 'P2', label: 'Beta', keys: ['B-2'] }];
const refs = () => PROJECTS;
const existing: Rec = { id: 'I1', _v: 3, project: 'P1', title: 'Draft the plan', status: 'OPEN', due: null, cost: null, done: false, tags: [] };

describe('form layout', () => {
  const def: EntityDef = {
    key: 'thing', label: 'Thing', labelPlural: 'Things', removal: 'soft', undo: true,
    fields: [
      { key: 'code', label: 'Code', kind: 'code', required: true, options: { lockOnEdit: true } },
      { key: 'name', label: 'Name', kind: 'text', required: true },
      { key: 'start', label: 'Start', kind: 'date', group: 'Planning' },
      { key: 'notes', label: 'Notes', kind: 'longtext' },
      { key: 'end', label: 'End', kind: 'date', group: 'Planning' },
      { key: 'total', label: 'Total', kind: 'money', derived: 'sum' },
      { key: 'stamp', label: 'Stamp', kind: 'timestamp', readOnly: true },
      { key: 'blob', label: 'Blob', kind: 'json' },
      { key: 'owner', label: 'Owner', kind: 'ref', ref: 'person' },
    ],
  };
  const keys = (mode: 'create' | 'edit' | 'view', options = {}) =>
    formGroups(def, mode, options).map((group) => `${group.key}:${group.fields.map((f) => f.field.key + (f.locked ? '!' : '')).join(',')}`);

  it('gathers the fields by group, in order of first appearance, and leaves out engine-owned values at creation', () => {
    expect(keys('create')).toEqual([':code,name,notes,owner', 'Planning:start,end']);
  });
  it('locks the key and shows the computed values in edit mode', () => {
    expect(keys('edit')).toEqual([':code!,name,notes,total!,stamp!,owner', 'Planning:start,end']);
    expect(lockedKeys(def, 'edit')).toEqual(['code', 'total', 'stamp']);
  });
  it('keeps the same layout in read-only, every field locked', () => {
    expect(keys('view')).toEqual([':code!,name!,notes!,total!,stamp!,owner!', 'Planning:start!,end!']);
  });
  it('hides the fields the context fills and locks those it imposes', () => {
    expect(keys('create', { hidden: ['owner'], locked: ['name'] })).toEqual([':code,name!,notes', 'Planning:start,end']);
  });
});

describe('draft of a form', () => {
  it('starts from the defaults and the context at creation', () => {
    const draft = initialDraft(task, undefined, { project: 'P1' });
    expect(draft.project).toBe('P1');
    expect(draft.status).toBe('OPEN');
    expect(draft.title).toBe('');
    expect(draft.done).toBe(false);
  });
  it('starts from the record in edit mode, as the texts the user would type', () => {
    const draft = initialDraft(task, { ...existing, due: '2026-03-01', cost: 123450, tags: ['A', 'B'] });
    expect(draft.title).toBe('Draft the plan');
    expect(draft.due).toBe('2026-03-01');
    expect(draft.cost).toBe('1234.50');
    expect(draft.tags).toEqual(['A', 'B']);
  });
  it('is dirty only when an entry differs', () => {
    const start = initialDraft(task, undefined, { project: 'P1' });
    expect(isDirty(start, { ...start })).toBe(false);
    expect(isDirty(start, { ...start, tags: [] })).toBe(false);
    expect(isDirty(start, { ...start, title: 'x' })).toBe(true);
    expect(isDirty(start, { ...start, tags: ['A'] })).toBe(true);
  });
});

describe('submitting a form', () => {
  it('lists every problem together and writes nothing', () => {
    const draft = { ...initialDraft(task, undefined, { project: 'P1' }), title: '  ', due: '31/02/2026', cost: 'abc' };
    const result = submitDraft(task, draft, { mode: 'create', lists: env.lists, refs, preset: { project: 'P1' } });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.problems.map((problem) => problem.field)).toEqual(['title', 'due', 'cost']);
    expect(result.problems[0]!.message).toBe('Title is required.');
    expect(problemsByField(result.problems).byField.due).toContain('is not a date');
  });
  it('reads the entries of a new record and adds what the context imposes on hidden fields', () => {
    const draft = { ...initialDraft(task, undefined, {}), title: ' Write the spec ', due: '5/3/2026', cost: '1 200,50', project: null };
    const result = submitDraft(task, draft, { mode: 'create', lists: env.lists, refs, preset: { project: 'P1' }, layout: { hidden: ['project'] } });
    expect(result).toMatchObject({ ok: true, values: { title: 'Write the spec', due: '2026-03-05', cost: 120050, project: 'P1', status: 'OPEN' } });
  });
  it('refuses a new record whose required reference is missing', () => {
    const draft = { ...initialDraft(task, undefined, {}), title: 'T' };
    const result = submitDraft(task, draft, { mode: 'create', lists: env.lists, refs });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.problems.map((problem) => problem.code)).toEqual(['REQUIRED']);
  });
  it('writes only what changed in edit mode: an unchanged form writes nothing (R-APP-31)', () => {
    const rec = existing;
    const start = initialDraft(task, rec);
    expect(submitDraft(task, start, { mode: 'edit', before: rec, lists: env.lists, refs })).toEqual({ ok: true, values: {} });
    const changed = submitDraft(task, { ...start, title: 'Renamed', done: true }, { mode: 'edit', before: rec, lists: env.lists, refs });
    expect(changed).toEqual({ ok: true, values: { title: 'Renamed', done: true } });
  });
  it('ignores the entries of locked fields', () => {
    const rec = existing;
    const result = submitDraft(task, { ...initialDraft(task, rec), title: 'Hacked' }, { mode: 'edit', before: rec, lists: env.lists, refs, layout: { locked: ['title'] } });
    expect(result).toEqual({ ok: true, values: {} });
  });
  it('keeps a value the record carries although the list no longer offers it, and refuses to pick one (R-CFG-46)', () => {
    const held = { ...existing, status: 'LEGACY' };
    const kept = submitDraft(task, { ...initialDraft(task, held), title: 'Other' }, { mode: 'edit', before: held, lists: env.lists, refs });
    expect(kept).toEqual({ ok: true, values: { title: 'Other' } });
    const open = { ...held, status: 'OPEN' };
    const picked = submitDraft(task, { ...initialDraft(task, open), status: 'LEGACY' }, { mode: 'edit', before: open, lists: env.lists, refs });
    expect(picked.ok).toBe(false);
    if (!picked.ok) expect(picked.problems[0]!.code).toBe('NOT_OFFERED');
  });
  it('writes nothing in read-only', () => {
    expect(submitDraft(person, { name: 'x' }, { mode: 'view', lists: env.lists })).toEqual({ ok: true, values: {} });
  });
});

describe('choices of a form', () => {
  it('offers the active values, plus the value held that is no longer offered, marked', () => {
    const choices = listChoices(env.lists, 'STATUS', 'LEGACY', 'no longer offered');
    expect(choices.map((choice) => choice.value)).toEqual(['OPEN', 'IN_PROGRESS', 'DONE', 'LEGACY']);
    expect(choices[3]).toMatchObject({ value: 'LEGACY', held: true });
    expect(choices[0]).toMatchObject({ value: 'OPEN', label: 'Open' });
    expect(listChoices(env.lists, 'STATUS', 'OPEN').some((choice) => choice.held)).toBe(false);
    expect(listChoices(env.lists, 'STATUS', null).map((choice) => choice.value)).toEqual(['OPEN', 'IN_PROGRESS', 'DONE']);
  });
  it('keeps a reference to a record that is no longer among the options', () => {
    const notes = (id: string, label: string, keys: string[]) => refChoices([{ id, label, keys }], null, (held) => held)[0]!.note;
    // The code of the record is said beside its label, never its technical identifier, nor what the label holds already.
    const uuid = 'd59f15ee-d46d-4eb5-bd28-05826426998c';
    expect([notes(uuid, 'Alpha', [uuid, 'A-1']), notes(uuid, 'A-1 - Alpha', [uuid, 'A-1']), notes(uuid, 'Alpha', [uuid]), notes('DEV_NRE', 'NRE', ['DEV_NRE'])]).toEqual(['A-1', undefined, undefined, 'DEV_NRE']);
    const choices = refChoices([{ id: 'P1', label: 'Alpha', keys: ['A-1'] }], 'P9', (id) => `${id} (deleted)`);
    expect(choices).toEqual([{ value: 'P1', label: 'Alpha', note: 'A-1' }, { value: 'P9', label: 'P9 (deleted)', held: true, note: undefined }]);
    expect(refChoices([{ id: 'P1', label: 'Alpha' }], ['P1'], (id) => id)).toHaveLength(1);
  });
});
