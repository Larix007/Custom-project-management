// The pure rules of the history: what two gestures have in common, when rapid
// edits merge, how the transactions of a use case become one entry, how the
// oldest entries go into a checkpoint.
import { describe, expect, it } from 'vitest';
import { blockersOf, coalesced, compacted, compactedToWeight, COMPACT_TO, conflicts, entryWeight, footprint, mergedChanges, metaProblem } from '../../../src/domain/data/history';
import { SchemaIndex } from '../../../src/domain/data/schema-index';
import type { HistoryEntry, Rec, RecChange } from '../../../src/domain/model/records';
import { ENTITIES } from '../../support/store';

const schema = new SchemaIndex(ENTITIES);
const rec = (id: string, version: number, fields: Record<string, unknown> = {}): Rec => ({ id, _v: version, ...fields });
const update = (entity: string, id: string, before: Record<string, unknown>, after: Record<string, unknown>, version = 1): RecChange =>
  ({ entity, id, op: 'update', before: rec(id, version, before), after: rec(id, version + 1, after) });
const insert = (entity: string, id: string, fields: Record<string, unknown>): RecChange => ({ entity, id, op: 'insert', after: rec(id, 1, fields) });
const remove = (entity: string, id: string, fields: Record<string, unknown>): RecChange => ({ entity, id, op: 'remove', before: rec(id, 1, fields) });
const entry = (label: string, changes: RecChange[], extra: Partial<HistoryEntry['gesture']> = {}, meta?: HistoryEntry['meta']): HistoryEntry =>
  ({ gesture: { label, id: label, by: 'alex', at: '2026-01-01T12:00:00Z', ...extra }, changes, ...(meta ? { meta } : {}) });

describe('what a gesture wrote (footprint) and what two gestures share (conflicts)', () => {
  const rename = entry('rename', [update('project', 'p', { name: 'A' }, { name: 'B' })]);
  const budget = entry('budget', [update('project', 'p', { name: 'B', budget: 1 }, { name: 'B', budget: 2 })]);
  const both = entry('both', [update('project', 'p', { name: 'B', budget: 2 }, { name: 'C', budget: 3 })]);

  it('reads the fields changed, not the fields carried', () => {
    expect(Array.from(footprint(schema, budget).records.get('project\u0000p')!.fields)).toEqual(['budget']);
    expect(footprint(schema, rename).records.get('project\u0000p')).toMatchObject({ whole: false });
  });

  it('conflicts on a common field of the same record only, in both directions', () => {
    expect(conflicts(schema, rename, budget)).toBe(false);
    expect(conflicts(schema, rename, both)).toBe(true);
    expect(conflicts(schema, both, budget)).toBe(true);
    expect(conflicts(schema, rename, entry('other', [update('project', 'q', { name: 'A' }, { name: 'B' })]))).toBe(false);
    expect(conflicts(schema, rename, entry('task', [update('task', 'p', { name: 'A' }, { name: 'B' })]))).toBe(false);
  });

  it('takes a creation, a removal, a deletion and a restoration as the whole record', () => {
    const created = entry('create', [insert('project', 'p', { name: 'A' })]);
    const removed = entry('remove', [remove('taskType', 't', { code: 'X' })]);
    const deleted = entry('delete', [update('project', 'p', { name: 'B' }, { name: 'B', _deletedOn: '2026-01-02T00:00:00Z', _deletedBy: 'alex', _deletedBatch: 'b' })]);
    expect(footprint(schema, created).records.get('project\u0000p')!.whole).toBe(true);
    expect(footprint(schema, deleted).records.get('project\u0000p')!.whole).toBe(true);
    expect(conflicts(schema, created, budget)).toBe(true);
    expect(conflicts(schema, budget, deleted)).toBe(true);
    expect(conflicts(schema, removed, entry('code', [update('taskType', 't', { code: 'X' }, { code: 'Y' })]))).toBe(true);
  });

  it('ties a created record to the gestures that link to it', () => {
    const project = entry('project', [insert('project', 'p', { name: 'A' })]);
    const task = entry('task', [insert('task', 't', { project: 'p', name: 'T' })]);
    const elsewhere = entry('elsewhere', [insert('task', 'u', { project: 'q', name: 'U' })]);
    const watchers = entry('watch', [update('task', 'u', { watchers: [] }, { watchers: ['someone', 'pp'] })]);
    const person = entry('person', [insert('person', 'pp', { name: 'P' })]);
    expect(conflicts(schema, project, task)).toBe(true);
    expect(conflicts(schema, task, project)).toBe(true);
    expect(conflicts(schema, project, elsewhere)).toBe(false);
    // A list of references counts as a link too.
    expect(conflicts(schema, person, watchers)).toBe(true);
  });

  it('conflicts on the same metadata key', () => {
    const one = entry('one', [], {}, [{ key: 'overrides', before: undefined, after: { a: 1 } }]);
    const two = entry('two', [], {}, [{ key: 'overrides', before: { a: 1 }, after: { a: 2 } }]);
    const other = entry('other', [], {}, [{ key: 'elsewhere', before: 1, after: 2 }]);
    expect(conflicts(schema, one, two)).toBe(true);
    expect(conflicts(schema, one, other)).toBe(false);
  });

  it('lists what must go with an entry: the later conflicting ones, and those that conflict with them', () => {
    const list = [
      entry('a', [update('project', 'p', { name: 'A' }, { name: 'B' })]),
      entry('b', [update('project', 'q', { name: 'A' }, { name: 'B' })]),
      entry('c', [update('project', 'p', { name: 'B', budget: 1 }, { name: 'C', budget: 2 })]),
      entry('d', [update('project', 'p', { name: 'C', budget: 2 }, { name: 'C', budget: 3 })]),
      entry('e', [update('project', 'q', { status: 'X' }, { status: 'Y' })]),
    ];
    expect(blockersOf(schema, list, 0)).toEqual([2, 3]);
    expect(blockersOf(schema, list, 1)).toEqual([]);
    expect(blockersOf(schema, list, 3)).toEqual([]);
    expect(blockersOf(schema, list, 9)).toEqual([]);
  });
});

describe('rapid edits of one cell (coalescing)', () => {
  const first = entry('first', [update('project', 'p', { name: 'A' }, { name: 'AB' }, 1)], { at: '2026-01-01T12:00:00Z' });
  const next = (extra: Partial<HistoryEntry['gesture']> = {}, change = update('project', 'p', { name: 'AB' }, { name: 'ABC' }, 2)): HistoryEntry =>
    entry('next', [change], { at: '2026-01-01T12:00:01Z', ...extra });

  it('merges into the first entry: its id, its "before", the last "after", one more edit counted', () => {
    const merged = coalesced(schema, first, next(), 2000)!;
    expect(merged.gesture).toMatchObject({ id: 'first', label: 'next', at: '2026-01-01T12:00:01Z', merged: 2, records: 1 });
    expect(merged.changes).toEqual([{ entity: 'project', id: 'p', op: 'update', before: rec('p', 1, { name: 'A' }), after: rec('p', 3, { name: 'ABC' }) }]);
    const third = entry('third', [update('project', 'p', { name: 'ABC' }, { name: 'ABCD' }, 3)], { at: '2026-01-01T12:00:02Z' });
    expect(coalesced(schema, merged, third, 2000)!.gesture.merged).toBe(3);
  });

  it('keeps apart what is not the same cell edited again at once', () => {
    expect(coalesced(schema, first, next(), 0)).toBeNull();
    expect(coalesced(schema, first, next({ at: '2026-01-01T12:00:03Z' }), 2000)).toBeNull();
    expect(coalesced(schema, first, next({ at: '2026-01-01T11:59:59Z' }), 2000)).toBeNull();
    expect(coalesced(schema, first, next({ by: 'sam' }), 2000)).toBeNull();
    expect(coalesced(schema, first, next({ coalesce: false }), 2000)).toBeNull();
    // F-IMP-15: a file attached then detached at once are two gestures, both in the history.
    expect(coalesced(schema, first, next({ command: 'documents.detach' }), 2000)).toBeNull();
    expect(coalesced(schema, first, next({ system: true }), 2000)).toBeNull();
    expect(coalesced(schema, first, next({}, update('project', 'q', { name: 'AB' }, { name: 'ABC' }, 2)), 2000)).toBeNull();
    expect(coalesced(schema, first, next({}, update('project', 'p', { budget: 1 }, { budget: 2 }, 2)), 2000)).toBeNull();
    // Something else wrote the record in between: the versions do not follow.
    expect(coalesced(schema, first, next({}, update('project', 'p', { name: 'AB' }, { name: 'ABC' }, 5)), 2000)).toBeNull();
    expect(coalesced(schema, entry('create', [insert('project', 'p', { name: 'A' })]), next(), 2000)).toBeNull();
    const withMeta = entry('meta', first.changes, {}, [{ key: 'k', before: 1, after: 2 }]);
    expect(coalesced(schema, withMeta, next(), 2000)).toBeNull();
    const two = entry('two', [...first.changes, update('project', 'q', { name: 'A' }, { name: 'B' })]);
    expect(coalesced(schema, two, next(), 2000)).toBeNull();
  });
});

describe('the transactions of one use case as one entry', () => {
  it('keeps the first "before" and the last "after" of each record and of each metadata key', () => {
    const merged = mergedChanges([
      entry('1', [insert('project', 'p', { name: 'A' }), update('project', 'q', { name: 'Q' }, { name: 'Q1' })], {}, [{ key: 'k', before: 1, after: 2 }]),
      entry('2', [update('project', 'p', { name: 'A' }, { name: 'B' }), remove('project', 'q', { name: 'Q1' })], {}, [{ key: 'k', before: 2, after: 3 }]),
    ]);
    expect(merged.changes).toEqual([
      { entity: 'project', id: 'p', op: 'insert', before: undefined, after: rec('p', 2, { name: 'B' }) },
      { entity: 'project', id: 'q', op: 'remove', before: rec('q', 1, { name: 'Q' }), after: undefined },
    ]);
    expect(merged.meta).toEqual([{ key: 'k', before: 1, after: 3 }]);
  });

  it('drops what the use case created then removed, and metadata put back as it was', () => {
    const merged = mergedChanges([
      entry('1', [insert('taskType', 't', { code: 'X' })], {}, [{ key: 'k', before: { a: 1 }, after: { a: 2 } }]),
      entry('2', [remove('taskType', 't', { code: 'X' })], {}, [{ key: 'k', before: { a: 2 }, after: { a: 1 } }]),
    ]);
    expect(merged).toEqual({ changes: [], meta: [] });
  });
});

describe('the cap of the history (compaction into a checkpoint)', () => {
  const list = [
    entry('a', [], { at: '2026-01-01T10:00:00Z', records: 2 }),
    entry('b', [], { at: '2026-01-02T10:00:00Z', records: 1, merged: 3 }),
    entry('c', [insert('project', 'p', {})], { at: '2026-01-03T10:00:00Z' }),
    entry('d', [], { at: '2026-01-04T10:00:00Z', records: 5 }),
  ];

  it('keeps everything under the cap', () => {
    expect(compacted(list, undefined, Infinity)).toEqual({ entries: list, checkpoint: undefined });
    expect(compacted(list, undefined, 4).checkpoint).toBeUndefined();
  });

  it('folds the oldest into the checkpoint: gestures (merged edits counted), records, from when to when', () => {
    const once = compacted(list, undefined, 2);
    expect(once.entries.map((kept) => kept.gesture.label)).toEqual(['c', 'd']);
    expect(once.checkpoint).toEqual({ gestures: 4, records: 3, from: '2026-01-01T10:00:00Z', to: '2026-01-02T10:00:00Z' });
    const twice = compacted(once.entries, once.checkpoint, 1);
    expect(twice.entries.map((kept) => kept.gesture.label)).toEqual(['d']);
    expect(twice.checkpoint).toEqual({ gestures: 5, records: 4, from: '2026-01-01T10:00:00Z', to: '2026-01-03T10:00:00Z' });
    expect(compacted(list, undefined, 0)).toMatchObject({ entries: [], checkpoint: { gestures: 6, records: 9 } });
  });
});

describe('the size of the history: the record changes it keeps', () => {
  const one = (label: string, records: number): HistoryEntry => entry(label, Array.from({ length: records }, (_unused, index) => insert('task', `${label}${index}`, { name: label })), { at: `2026-01-0${label.charCodeAt(0) - 96}T10:00:00Z` });
  const list = [one('a', 4), one('b', 3), one('c', 2), one('d', 1)];

  it('weighs an entry by the record changes and the configuration values it keeps, 1 at least', () => {
    expect(list.map(entryWeight)).toEqual([4, 3, 2, 1]);
    expect(entryWeight(entry('config', [], {}, [{ key: 'overrides', before: 1, after: 2 }]))).toBe(1);
    expect(entryWeight(entry('empty', []))).toBe(1);
  });

  it('keeps everything while the size is respected, and when no size is set', () => {
    expect(compactedToWeight(list, undefined, 10)).toEqual({ entries: list, checkpoint: undefined });
    for (const none of [0, Infinity, Number.NaN]) expect(compactedToWeight(list, undefined, none).entries).toHaveLength(4);
  });

  it('folds the oldest gestures down to four fifths of the size once it is passed: a compaction is not paid at every gesture', () => {
    expect(COMPACT_TO).toBe(0.8);
    // 10 changes for a size of 9: folded until 7.2 at most are left, that is the 4 changes of "a".
    const sized = compactedToWeight(list, undefined, 9);
    expect(sized.entries.map((kept) => kept.gesture.label)).toEqual(['b', 'c', 'd']);
    expect(sized.checkpoint).toEqual({ gestures: 1, records: 4, from: '2026-01-01T10:00:00Z', to: '2026-01-01T10:00:00Z' });
    // The next gestures enter without folding anything until the size is passed again.
    expect(compactedToWeight([...sized.entries, one('e', 3)], sized.checkpoint, 9).entries).toHaveLength(4);
    const again = compactedToWeight([...sized.entries, one('e', 4)], sized.checkpoint, 9);
    expect(again.entries.map((kept) => kept.gesture.label)).toEqual(['c', 'd', 'e']);
    expect(again.checkpoint).toMatchObject({ gestures: 2, records: 7, from: '2026-01-01T10:00:00Z', to: '2026-01-02T10:00:00Z' });
  });

  it('always keeps the most recent gesture, whatever it weighs: it can be undone', () => {
    const big = compactedToWeight([one('a', 2), one('b', 50)], undefined, 5);
    expect(big.entries.map((kept) => kept.gesture.label)).toEqual(['b']);
    expect(compactedToWeight([one('b', 50)], undefined, 5).entries).toHaveLength(1);
  });
});

describe('journaled metadata under an undo', () => {
  const change = entry('config', [], {}, [{ key: 'overrides', before: { a: 1 }, after: { a: 2 } }]);

  it('must be as the gesture left it', () => {
    expect(metaProblem({ overrides: { a: 2 } }, change, 'undo')).toBe('');
    expect(metaProblem({ overrides: { a: 1 } }, change, 'redo')).toBe('');
    expect(metaProblem({ overrides: { a: 3 } }, change, 'undo')).toBe('the configuration has changed since');
    expect(metaProblem({}, change, 'redo')).toBe('the configuration has changed since');
    expect(metaProblem({ anything: 1 }, entry('none', []), 'undo')).toBe('');
  });
});
