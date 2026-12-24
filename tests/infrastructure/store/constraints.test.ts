import { describe, expect, it } from 'vitest';
import { isEmptyValue, kindProblem, sameValue } from '../../../src/domain/data/values';
import type { FieldDef } from '../../../src/domain/model/schema';
import { harness, refusalOf } from '../../support/store';

describe('required fields and kinds', () => {
  it('refuses a missing required field, naming it', () => {
    const h = harness();
    expect(refusalOf(h.store, (w) => w.insert('project', { code: 'P1' }))).toMatchObject({
      code: 'REQUIRED', message: 'Name is required.', entity: 'project', field: 'name',
    });
    expect(refusalOf(h.store, (w) => w.insert('project', { code: '   ', name: 'x' })).field).toBe('code');
    const id = h.project('P1');
    expect(refusalOf(h.store, (w) => w.update('project', id, { name: '' })).code).toBe('REQUIRED');
  });

  it('refuses a value that does not fit the kind of its field', () => {
    const h = harness();
    const id = h.project('P1');
    const bad = (patch: Record<string, unknown>) => refusalOf(h.store, (w) => w.update('project', id, patch));
    expect(bad({ budget: 12.5 })).toMatchObject({ code: 'INVALID_VALUE', message: 'Budget: an amount in whole cents is expected.' });
    expect(bad({ budget: '1200' }).code).toBe('INVALID_VALUE');
    expect(bad({ start: '07/11/2026' }).message).toBe('Start: a date written yyyy-mm-dd is expected.');
    expect(bad({ start: '2026-02-30' }).code).toBe('INVALID_VALUE');
    expect(bad({ name: 42 }).message).toBe('Name: a text is expected.');
    expect(bad({ progress: 1.5 }).message).toBe('Progress: a whole number is expected.');
    expect(bad({ progress: 101 }).message).toBe('Progress: the value cannot be above 100.');
    expect(bad({ progress: -1 }).message).toBe('Progress: the value cannot be below 0.');
    h.store.tx({ label: 'ok' }, (w) => w.update('project', id, { budget: 120000, start: '2026-11-07', progress: 100 }));
    expect(h.store.table('project').get(id)).toMatchObject({ budget: 120000, start: '2026-11-07', progress: 100 });
  });

  it('keeps an absent amount apart from zero', () => {
    const h = harness();
    const none = h.project('P1');
    const zero = h.project('P2', { budget: 0 });
    expect(h.store.table('project').get(none)?.budget).toBeUndefined();
    expect(h.store.table('project').get(zero)?.budget).toBe(0);
    h.store.tx({ label: 'clear' }, (w) => w.update('project', zero, { budget: null }));
    expect(h.store.table('project').get(zero)?.budget).toBeNull();
  });

  it('checks each kind', () => {
    const field = (kind: FieldDef['kind'], extra: Partial<FieldDef> = {}): FieldDef => ({ key: 'f', label: 'F', kind, ...extra });
    expect(kindProblem(field('bool'), 'yes')).toBe('true or false is expected');
    expect(kindProblem(field('bool'), false)).toBe('');
    expect(kindProblem(field('month'), '2026-13')).toBe('a month written yyyy-mm is expected');
    expect(kindProblem(field('month'), '2026-11')).toBe('');
    expect(kindProblem(field('multiref'), 'a')).toBe('a list of texts is expected');
    expect(kindProblem(field('multilist'), ['a', 'b'])).toBe('');
    expect(kindProblem(field('multilist'), ['a', 1])).toBe('a list of texts is expected');
    expect(kindProblem(field('number'), Number.NaN)).toBe('a number is expected');
    expect(kindProblem(field('percent'), 12.5)).toBe('');
    expect(kindProblem(field('json'), { any: ['thing'] })).toBe('');
    expect(kindProblem(field('money'), null)).toBe('');
    expect(kindProblem(field('integer', { min: 1 }), 0)).toBe('the value cannot be below 1');
    for (const kind of ['text', 'longtext', 'code', 'list', 'ref', 'color', 'timestamp', 'user'] as const) {
      expect(kindProblem(field(kind), 1)).toBe('a text is expected');
      expect(kindProblem(field(kind), 'a')).toBe('');
    }
  });

  it('compares stored values: blanks are equal, lists member by member', () => {
    expect(sameValue(null, '')).toBe(true);
    expect(sameValue(undefined, [])).toBe(true);
    expect(sameValue('  ', null)).toBe(true);
    expect(sameValue(0, null)).toBe(false);
    expect(sameValue(false, null)).toBe(false);
    expect(sameValue('a', 'A')).toBe(false);
    expect(sameValue(['a', 'b'], ['a', 'b'])).toBe(true);
    expect(sameValue(['a', 'b'], ['b', 'a'])).toBe(false);
    expect(sameValue({ a: 1, b: [1] }, { b: [1], a: 1 })).toBe(true);
    expect(sameValue({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(isEmptyValue(0)).toBe(false);
    expect(isEmptyValue(false)).toBe(false);
  });
});

describe('uniqueness — R-DAT-08, R-DAT-09, R-DAT-38, R-DAT-94', () => {
  it('keeps the business key unique among the living, in its normal form', () => {
    const h = harness();
    h.project('AB12');
    const refusal = refusalOf(h.store, (w) => w.insert('project', { code: ' ab 12 ', name: 'Twin' }));
    expect(refusal).toMatchObject({
      code: 'DUPLICATE', entity: 'project', field: 'code',
      message: "Code ' ab 12 ' is already used by another project.",
    });
    const other = h.project('CD34');
    expect(refusalOf(h.store, (w) => w.update('project', other, { code: 'ab12' })).code).toBe('DUPLICATE');
    // The same record may be rewritten in another case.
    const first = h.store.table('project').byKey({ code: 'AB12' })!.id;
    h.store.tx({ label: 'case' }, (w) => w.update('project', first, { code: 'ab12' }));
    expect(h.store.table('project').get(first)?.code).toBe('ab12');
  });

  it('keeps a name unique inside its parent only, case and edge spaces aside', () => {
    const h = harness();
    const p1 = h.project('P1');
    const p2 = h.project('P2');
    h.task(p1, 'Design');
    h.task(p2, 'Design');
    const refusal = refusalOf(h.store, (w) => w.insert('task', { project: p1, name: '  design ' }));
    expect(refusal.code).toBe('DUPLICATE');
    expect(refusal.message).toContain('Project / Name');
    h.task(p1, 'De sign'); // inner spaces count for a text
  });

  it('refuses the key of a deleted record: a deleted element keeps its number', () => {
    const h = harness();
    const id = h.project('P1');
    h.setUser('sam');
    h.store.softDelete('project', [id], { label: 'Delete' });
    const refusal = refusalOf(h.store, (w) => w.insert('project', { code: 'p1', name: 'Again' }));
    expect(refusal.code).toBe('TAKEN_BY_DELETED');
    expect(refusal.message).toBe(
      "Code 'p1' belongs to a project deleted on 2026-01-01 by sam: restore it with Restore Deleted.",
    );
    expect(refusal.params).toMatchObject({ twin: id, deletedBy: 'sam' });
  });

  it('lets a rule allow the twin of a deleted record', () => {
    const h = harness();
    const template = h.store.tx({ label: 't' }, (w) => w.insert('template', { name: 'Std' }).id);
    const gate = h.store.tx({ label: 'g' }, (w) => w.insert('gate', { template, name: 'G1' }).id);
    expect(refusalOf(h.store, (w) => w.insert('gate', { template, name: 'g1' })).code).toBe('DUPLICATE');
    h.store.softDelete('gate', [gate], { label: 'Delete' });
    const again = h.store.tx({ label: 'g' }, (w) => w.insert('gate', { template, name: 'G1' }).id);
    expect(h.store.table('gate').get(again)?.name).toBe('G1');
  });

  it('counts deleted records too under the scope "all"', () => {
    const h = harness();
    h.store.tx({ label: 't' }, (w) => w.insert('taskType', { code: 'DEV' }));
    expect(refusalOf(h.store, (w) => w.insert('taskType', { code: 'dev ' })).code).toBe('DUPLICATE');
  });

  it('does not compare records whose key is empty, nor those outside the condition', () => {
    const entities = harness().store.schema().map((def) => def.key !== 'person' ? def : {
      ...def,
      fields: [...def.fields, { key: 'badge', label: 'Badge', kind: 'code' as const }, { key: 'kind', label: 'Kind', kind: 'text' as const }],
      uniques: [
        { fields: ['badge'], scope: 'live' as const },
        { name: 'one-lead', fields: ['kind'], scope: 'live' as const, where: [{ field: 'kind', op: 'eq' as const, value: 'lead' }], message: 'Only one {label} may be {value}.' },
      ],
    });
    const h = harness({ entities });
    h.store.tx({ label: 'p' }, (w) => {
      w.insert('person', { name: 'A' });
      w.insert('person', { name: 'B' });
      w.insert('person', { name: 'C', badge: 'B-1', kind: 'member' });
      w.insert('person', { name: 'D', badge: 'B-2', kind: 'member' });
      w.insert('person', { name: 'E', kind: 'lead' });
    });
    expect(h.store.table('person').count()).toBe(5);
    expect(refusalOf(h.store, (w) => w.insert('person', { name: 'F', badge: 'b-1' })).code).toBe('DUPLICATE');
    expect(refusalOf(h.store, (w) => w.insert('person', { name: 'G', kind: 'Lead' })).message).toBe('Only one Kind may be Lead.');
  });

  it('never trips an edit on a duplicate that was already there', () => {
    const h = harness();
    const stamp = { _v: 1, name: 'x' };
    h.store.load({ project: [{ id: 'a', code: 'DUP', ...stamp }, { id: 'b', code: 'dup', ...stamp }] });
    h.store.tx({ label: 'edit' }, (w) => w.update('project', 'a', { name: 'renamed' }));
    expect(h.store.table('project').get('a')?.name).toBe('renamed');
    // Rewriting the key in another case leaves it alone too.
    h.store.tx({ label: 'case' }, (w) => w.update('project', 'a', { code: 'Dup ' }));
    // A key that really changes is checked again.
    h.store.tx({ label: 'away' }, (w) => w.update('project', 'a', { code: 'OTHER' }));
    expect(refusalOf(h.store, (w) => w.update('project', 'a', { code: 'dup' })).code).toBe('DUPLICATE');
  });

  it('finds a living record before a deleted one by key', () => {
    const h = harness();
    h.store.load({
      project: [
        { id: 'old', _v: 2, code: 'P1', name: 'Old', _deletedOn: '2026-01-01T00:00:00Z', _deletedBatch: 'b', _deletedBy: 'x' },
        { id: 'new', _v: 1, code: 'p1', name: 'New' },
      ],
    });
    expect(h.store.table('project').byKey({ code: 'P1' })?.id).toBe('new');
    expect(h.store.table('project').byKey({ code: 'P1' }, { includeDeleted: true })?.id).toBe('new');
    expect(h.store.table('project').byKey({ code: 'ZZ' })).toBeUndefined();
  });
});

describe('references', () => {
  it('refuses a reference to a record that does not exist or is deleted', () => {
    const h = harness();
    expect(refusalOf(h.store, (w) => w.insert('task', { project: 'ghost', name: 'T' }))).toMatchObject({
      code: 'REF_MISSING', field: 'project', message: 'Project: this project no longer exists.',
    });
    const id = h.project('P1');
    const task = h.task(id, 'T');
    const other = h.project('P2');
    h.store.softDelete('project', [other], { label: 'Delete' });
    expect(refusalOf(h.store, (w) => w.update('task', task, { project: other }))).toMatchObject({
      code: 'REF_DELETED', message: 'Project: this project is deleted.',
    });
    expect(refusalOf(h.store, (w) => w.update('task', task, { watchers: ['nobody'] })).code).toBe('REF_MISSING');
  });

  it('accepts references created in the same gesture, in any order', () => {
    const h = harness();
    h.store.tx({ label: 'both' }, (w) => {
      w.insert('task', { id: 't1', project: 'p1', name: 'T' });
      w.insert('project', { id: 'p1', code: 'P1', name: 'One' });
    });
    expect(h.store.table('task').get('t1')?.project).toBe('p1');
  });
});

describe('removal policy', () => {
  it('never removes physically what is soft-deleted or deactivated, unless purged', () => {
    const h = harness();
    const id = h.project('P1');
    const template = h.store.tx({ label: 't' }, (w) => w.insert('template', { name: 'Std' }).id);
    expect(refusalOf(h.store, (w) => w.remove('project', id))).toMatchObject({
      code: 'REMOVAL_POLICY', message: 'A project is never removed: it is deleted and can be restored.',
    });
    expect(refusalOf(h.store, (w) => w.remove('template', template)).message).toBe(
      'A Template is never removed: it is deactivated.',
    );
    h.store.tx({ label: 'purge' }, (w) => w.remove('project', id, { purge: true }));
    expect(h.store.table('project').get(id)).toBeUndefined();
    h.store.tx({ label: 'missing' }, (w) => w.remove('project', 'nope', { purge: true })); // nothing to do
  });

  it('refuses to remove a record that is still referenced', () => {
    const h = harness();
    const type = h.store.tx({ label: 't' }, (w) => w.insert('taskType', { code: 'DEV' }).id);
    const project = h.project('P1');
    h.task(project, 'A', { type });
    h.task(project, 'B', { type });
    expect(refusalOf(h.store, (w) => w.remove('taskType', type))).toMatchObject({
      code: 'REFERENCED', message: 'This task type is still used by 2 task record(s): it cannot be removed.',
    });
    expect(h.store.table('taskType').get(type)).toBeDefined();
    // Removing the users in the same gesture frees it.
    h.store.tx({ label: 'all' }, (w) => {
      for (const task of w.table('task').all()) w.update('task', task.id, { type: null });
      w.remove('taskType', type);
    });
    expect(h.store.table('taskType').count()).toBe(0);
  });

  it('empties or removes the referrers that follow their target', () => {
    const h = harness();
    const [ann, bob] = h.store.tx({ label: 'p' }, (w) => [w.insert('person', { name: 'Ann' }).id, w.insert('person', { name: 'Bob' }).id]);
    const project = h.project('P1');
    const task = h.task(project, 'T', { assignee: ann, watchers: [ann, bob] });
    const note = h.store.tx({ label: 'n' }, (w) => w.insert('note', { task, text: 'hello' }).id);
    h.store.tx({ label: 'remove Ann' }, (w) => w.remove('person', ann!));
    expect(h.store.table('task').get(task)).toMatchObject({ assignee: null, watchers: [bob] });
    h.store.tx({ label: 'purge task' }, (w) => w.remove('task', task, { purge: true }));
    expect(h.store.table('note').get(note)).toBeUndefined();
  });

  it('lets a rule forbid a removal', () => {
    const h = harness();
    h.store.addRule({
      name: 'keep', entity: 'person',
      onRemove: (ctx) => (ctx.rec.name === 'Ann' ? { code: 'KEPT', message: 'Ann stays.' } : undefined),
    });
    const ann = h.store.tx({ label: 'p' }, (w) => w.insert('person', { name: 'Ann' }).id);
    expect(refusalOf(h.store, (w) => w.remove('person', ann)).code).toBe('KEPT');
  });
});

describe('identifiers — R-DAT-03..05', () => {
  it('numbers a sequence from the highest id, deleted or not, and never reuses one', () => {
    const h = harness();
    const ids = h.store.tx({ label: 't' }, (w) => [
      w.insert('template', { name: 'A' }).id, w.insert('template', { name: 'B' }).id, w.insert('template', { name: 'C' }).id,
    ]);
    expect(ids).toEqual(['TPL-01', 'TPL-02', 'TPL-03']);
    h.store.tx({ label: 'purge' }, (w) => w.remove('template', 'TPL-02', { purge: true }));
    expect(h.store.tx({ label: 't' }, (w) => w.insert('template', { name: 'D' }).id)).toBe('TPL-04');
  });

  it('derives an id from the parent id, numbered within the parent', () => {
    const h = harness();
    h.store.tx({ label: 't' }, (w) => {
      w.insert('template', { name: 'A' });
      w.insert('template', { name: 'B' });
    });
    const ids = h.store.tx({ label: 'g' }, (w) => [
      w.insert('gate', { template: 'TPL-01', name: 'G1' }).id,
      w.insert('gate', { template: 'TPL-01', name: 'G2' }).id,
      w.insert('gate', { template: 'TPL-02', name: 'G1' }).id,
    ]);
    expect(ids).toEqual(['TPL-01-01', 'TPL-01-02', 'TPL-02-01']);
    h.store.softDelete('gate', ['TPL-01-02'], { label: 'Delete' });
    expect(h.store.tx({ label: 'g' }, (w) => w.insert('gate', { template: 'TPL-01', name: 'G3' }).id)).toBe('TPL-01-03');
    expect(refusalOf(h.store, (w) => w.insert('gate', { name: 'G' })).code).toBe('ID_REQUIRED');
  });

  it('asks the caller for the code of an entity keyed by a code', () => {
    const h = harness();
    expect(refusalOf(h.store, (w) => w.insert('country', { name: 'Canada' }))).toMatchObject({
      code: 'ID_REQUIRED', message: 'A Country needs a code.',
    });
    expect(h.store.tx({ label: 'c' }, (w) => w.insert('country', { id: 'CA', name: 'Canada' }).id)).toBe('CA');
  });
});
