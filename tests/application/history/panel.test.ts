// The history as the panel shows it: lines, counts, details, filters.
import { describe, expect, it } from 'vitest';
import {
  entryDetails, filterChoices, filterLines, historyLines, lastUserGesture, relativeTime, type PanelContext,
} from '../../../src/application/history/panel';
import { harness } from '../../support/store';

function setup() {
  const h = harness();
  const ctx: PanelContext = { entityDef: (entity) => h.store.entityDef(entity), projectEntity: 'project' };
  const p1 = h.project('P1');
  const t1 = h.task(p1, 'Design');
  h.setUser('sam');
  const p2 = h.project('P2', { budget: 1000 });
  h.store.tx({ label: 'Plan' }, (w) => {
    w.insert('task', { project: p2, name: 'Build' });
    w.insert('task', { project: p2, name: 'Test' });
    w.update('project', p2, { status: 'PLANNED' });
  });
  h.store.tx({ label: 'Delivered data', system: true }, (w) => w.insert('taskType', { code: 'DEV', label: 'Development' }));
  h.setUser('alex');
  h.store.tx({ label: 'Rename' }, (w) => w.update('task', t1, { name: 'Design review', done: true }));
  const lines = () => historyLines(h.store.exportHistory(), ctx);
  return { h, ctx, p1, p2, t1, lines };
}

describe('lines of the history panel', () => {
  it('lists the gestures, the most recent first, with who, when and how many records of each kind', () => {
    const { lines, h } = setup();
    expect(lines().map((line) => [line.label, line.by, line.state, line.later])).toEqual([
      ['Rename', 'alex', 'done', 0],
      ['Delivered data', 'sam', 'done', 1],
      ['Plan', 'sam', 'done', 2],
      ['Add P2', 'sam', 'done', 3],
      ['Add Design', 'alex', 'done', 4],
      ['Add P1', 'alex', 'done', 5],
    ]);
    const plan = lines()[2]!;
    expect(plan.records).toBe(3);
    expect(plan.counts).toEqual([{ entity: 'task', label: 'Tasks', count: 2 }, { entity: 'project', label: 'Project', count: 1 }]);
    expect(plan.at).toBe(h.store.undoStack()[3]!.at);
    expect(lines()[1]).toMatchObject({ system: true, config: false, merged: 1 });
    expect(lines().every((line) => line.id.length > 0)).toBe(true);
  });

  it('shows the undone gestures above, the next to redo just over the applied ones', () => {
    const { lines, h } = setup();
    h.store.undo();
    h.store.undoOnly(h.store.undoStack().find((gesture) => gesture.label === 'Add Design')!.id!);
    expect(lines().map((line) => [line.label, line.state])).toEqual([
      ['Rename', 'undone'], ['Add Design', 'undone'],
      ['Delivered data', 'done'], ['Plan', 'done'], ['Add P2', 'done'], ['Add P1', 'done'],
    ]);
  });

  it('marks a gesture that changed the configuration, and counts merged edits', () => {
    const h = harness({ coalesceMs: 60000 });
    const ctx: PanelContext = { entityDef: (entity) => h.store.entityDef(entity) };
    const p = h.project('P1');
    h.store.tx({ label: 'Name' }, (w) => w.update('project', p, { name: 'A' }));
    h.store.tx({ label: 'Name' }, (w) => w.update('project', p, { name: 'AB' }));
    h.store.tx({ label: 'Configure' }, (w) => w.setMeta('overrides', { a: 1 }));
    const lines = historyLines(h.store.exportHistory(), ctx);
    expect(lines.map((line) => [line.label, line.merged, line.config, line.records])).toEqual([['Configure', 1, true, 0], ['Name', 2, false, 1], ['Add P1', 1, false, 1]]);
  });
});

describe('detail of a gesture', () => {
  it('gives each record with its fields before and after, computed and system fields aside', () => {
    const { lines, ctx } = setup();
    const rename = entryDetails(lines()[0]!.entry, ctx);
    expect(rename).toHaveLength(1);
    expect(rename[0]).toMatchObject({ entity: 'task', entityLabel: 'Task', title: 'Design review', op: 'update' });
    expect(rename[0]!.fields.map((field) => [field.label, field.before, field.after])).toEqual([['Name', 'Design', 'Design review'], ['Done', false, true]]);
    expect(rename[0]!.fields[0]!.field?.kind).toBe('text');

    const plan = entryDetails(lines()[2]!.entry, ctx);
    expect(plan.map((detail) => [detail.op, detail.title])).toEqual([['insert', 'Build'], ['insert', 'Test'], ['update', 'Project P2']]);
    // A creation shows what was entered; empty fields and stamps are left out.
    expect(plan[0]!.fields.map((field) => field.key)).toEqual(['project', 'name', 'done']);
    expect(plan[2]!.fields.map((field) => [field.key, field.before, field.after])).toEqual([['status', 'ACTIVE', 'PLANNED']]);
  });

  it('tells a deletion and a restoration from an edit, and a removal from both', () => {
    const { h, ctx, p1, lines } = setup();
    h.store.softDelete('project', [p1], { label: 'Delete P1' });
    const deleted = entryDetails(lines()[0]!.entry, ctx);
    expect(deleted.map((detail) => [detail.entity, detail.op, detail.fields.length])).toEqual([['project', 'delete', 0], ['task', 'delete', 0]]);
    h.store.restore({ entity: 'project', id: p1 });
    expect(entryDetails(lines()[0]!.entry, ctx).map((detail) => detail.op)).toEqual(['restore', 'restore']);
    const type = h.store.table('taskType').all()[0]!;
    h.store.tx({ label: 'Remove type' }, (w) => w.remove('taskType', type.id));
    const removed = entryDetails(lines()[0]!.entry, ctx)[0]!;
    expect(removed).toMatchObject({ op: 'remove', title: type.id });
    expect(removed.fields.map((field) => [field.key, field.before])).toEqual([['code', 'DEV'], ['label', 'Development']]);
  });

  it('names a record of an entity the schema no longer has by its id', () => {
    const { lines } = setup();
    const bare: PanelContext = { entityDef: () => undefined };
    const detail = entryDetails(lines()[0]!.entry, bare)[0]!;
    expect(detail).toMatchObject({ entityLabel: 'task', title: detail.id });
    expect(historyLines({ undo: [lines()[0]!.entry], redo: [] }, bare)[0]!.counts).toEqual([{ entity: 'task', label: 'task', count: 1 }]);
  });
});

describe('filters of the history panel', () => {
  it('filters by kind of record, by user, by project and by text, all at once', () => {
    const { lines, ctx, p1, p2 } = setup();
    const kept = (filter: Parameters<typeof filterLines>[1]) => filterLines(lines(), filter, ctx).map((line) => line.label);
    expect(kept({})).toHaveLength(6);
    expect(kept({ entity: 'task' })).toEqual(['Rename', 'Plan', 'Add Design']);
    expect(kept({ user: 'sam' })).toEqual(['Delivered data', 'Plan', 'Add P2']);
    // A project: the gestures that wrote it or a record it contains.
    expect(kept({ project: p1 })).toEqual(['Rename', 'Add Design', 'Add P1']);
    expect(kept({ project: p2 })).toEqual(['Plan', 'Add P2']);
    expect(kept({ project: p2, entity: 'task' })).toEqual(['Plan']);
    expect(kept({ user: 'alex', project: p2 })).toEqual([]);
    // Text: the label, the user, the kind and the titles of the records, accents and case aside.
    expect(kept({ text: 'PLAN' })).toEqual(['Plan']);
    expect(kept({ text: 'design' })).toEqual(['Rename', 'Add Design']);
    expect(kept({ text: 'build' })).toEqual(['Plan']);
    expect(kept({ text: 'sam add' })).toEqual(['Add P2']);
    expect(kept({ text: 'task type' })).toEqual(['Delivered data']);
    expect(kept({ text: '   ' })).toHaveLength(6);
  });

  it('offers the kinds of records and the users met in the history', () => {
    const { lines, ctx } = setup();
    expect(filterChoices(lines(), ctx)).toEqual({
      entities: [{ key: 'project', label: 'Projects' }, { key: 'taskType', label: 'Task types' }, { key: 'task', label: 'Tasks' }],
      users: ['alex', 'sam'],
    });
  });
});

describe('small rules of the panel', () => {
  it('finds the last gesture of the user under the entries of the application', () => {
    expect(lastUserGesture([{ label: 'a' }, { label: 'b', system: true }])).toEqual({ label: 'a' });
    expect(lastUserGesture([{ label: 'b', system: true }])).toBeUndefined();
    expect(lastUserGesture([])).toBeUndefined();
  });

  it('says how long ago: now, minutes, hours, days, then the date', () => {
    const now = '2026-03-10T12:00:00Z';
    expect(relativeTime('2026-03-10T11:59:30Z', now)).toEqual({ unit: 'now', count: 0 });
    expect(relativeTime('2026-03-10T12:00:05Z', now)).toEqual({ unit: 'now', count: 0 });
    expect(relativeTime('2026-03-10T11:55:00Z', now)).toEqual({ unit: 'minute', count: 5 });
    expect(relativeTime('2026-03-10T09:00:00Z', now)).toEqual({ unit: 'hour', count: 3 });
    expect(relativeTime('2026-03-08T11:00:00Z', now)).toEqual({ unit: 'day', count: 2 });
    expect(relativeTime('2026-02-01T12:00:00Z', now).unit).toBe('date');
    expect(relativeTime('', now).unit).toBe('date');
  });
});
