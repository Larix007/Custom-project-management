import { describe, expect, it } from 'vitest';
import { META } from '../../../src/domain/model/kernel';
import { applySnapshot, buildSnapshot } from '../../../src/application/workspace/snapshot';
import { compatibility, ENGINE_SCHEMA, MIN_ENGINE_SCHEMA, SNAPSHOT_EXTENSION, snapshotFileName } from '../../../src/domain/workspace/format';
import { parseSnapshot, serializeSnapshot } from '../../../src/infrastructure/storage/snapshot-codec';
import { harness } from '../../support/store';

describe('compatibility verdict — R-DAT-13', () => {
  it('checks in order: too old, newer, migrate, current', () => {
    expect(compatibility(5, 5, 5)).toBe('CURRENT');
    expect(compatibility(4, 3, 5)).toBe('MIGRATE');
    expect(compatibility(1, 1, 5)).toBe('MIGRATE');
    expect(compatibility(6, 5, 5)).toBe('NEWER');
    expect(compatibility(6, 6, 5)).toBe('TOO_OLD');
    // The minimum wins over everything else, whatever the stored version.
    expect(compatibility(5, 6, 5)).toBe('TOO_OLD');
    expect(compatibility(3, 9, 5)).toBe('TOO_OLD');
    expect(compatibility(9, 5, 5)).toBe('NEWER');
  });

  it('compares with the schema of this engine by default', () => {
    expect(compatibility(ENGINE_SCHEMA, MIN_ENGINE_SCHEMA)).toBe('CURRENT');
    expect(compatibility(ENGINE_SCHEMA + 1, MIN_ENGINE_SCHEMA)).toBe('NEWER');
    expect(compatibility(ENGINE_SCHEMA + 1, ENGINE_SCHEMA + 1)).toBe('TOO_OLD');
    expect(MIN_ENGINE_SCHEMA).toBeLessThanOrEqual(ENGINE_SCHEMA);
  });
});

describe('snapshot of a workspace', () => {
  const clock = () => '2026-11-07T10:00:00Z';

  it('holds every table, deleted records included, and the metadata apart from its header', () => {
    const h = harness();
    const project = h.project('P1');
    h.task(project, 'A');
    const gone = h.task(project, 'B');
    h.store.softDelete('task', [gone], { label: 'Delete' });
    h.store.setMeta(META.pack, { id: 'demo', version: 3 });
    h.store.setMeta(META.overrides, { labels: { 'app.name': 'Mine' } });
    h.store.setMeta(META.packUpdateDone, 2);
    const snapshot = buildSnapshot(h.store, clock);
    expect(snapshot).toMatchObject({
      format: 'jalons', schemaVersion: ENGINE_SCHEMA, minEngineSchema: MIN_ENGINE_SCHEMA,
      pack: { id: 'demo', version: 3 }, overrides: { labels: { 'app.name': 'Mine' } },
      meta: { packUpdateDone: 2 }, savedOn: '2026-11-07T10:00:00Z',
    });
    expect(Object.keys(snapshot.meta)).toEqual(['packUpdateDone']);
    expect(snapshot.tables.task).toHaveLength(2);
    expect(snapshot.tables.task!.find((t) => t.id === gone)?._deletedOn).toBeDefined();
    expect(snapshot.tables.note).toEqual([]);
  });

  it('round-trips through the text of a file and back into a store', () => {
    const h = harness();
    const project = h.project('P1', { budget: 0, start: '2026-11-07' });
    h.task(project, 'Tâche « été »', { tags: ['a', 'b'], estimate: 1.5 });
    h.store.setMeta(META.packUpdateDone, 4);
    const text = serializeSnapshot(buildSnapshot(h.store, clock));
    const parsed = parseSnapshot(text);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const other = harness();
    applySnapshot(other.store, parsed.value);
    expect(other.store.exportTables()).toEqual(h.store.exportTables());
    expect(other.store.getMeta(META.packUpdateDone)).toBe(4);
    expect(other.store.getMeta(META.schemaVersion)).toBe(ENGINE_SCHEMA);
    expect(other.store.getMeta(META.minEngineSchema)).toBe(MIN_ENGINE_SCHEMA);
    expect(other.store.table('project').get(project)?.budget).toBe(0);
    // The history comes back with the data (architecture § 8 bis A).
    expect(other.store.undoStack().map((g) => g.label)).toEqual(['Add P1', 'Add Tâche « été »']);
    expect(other.store.undo().ok).toBe(true);
    expect(other.store.table('task').count()).toBe(0);
    expect(other.store.redo().ok).toBe(true);
    expect(other.store.exportTables().task![0]).toMatchObject({ name: 'Tâche « été »', tags: ['a', 'b'], estimate: 1.5 });
  });

  it('writes the same file again when nothing changed', () => {
    const h = harness();
    h.task(h.project('P1'), 'A');
    const text = serializeSnapshot(buildSnapshot(h.store, clock));
    const parsed = parseSnapshot(text);
    const other = harness();
    if (parsed.ok) applySnapshot(other.store, parsed.value);
    expect(serializeSnapshot(buildSnapshot(other.store, clock))).toBe(text);
  });

  it('reads a file without history, or with an unreadable one, as a workspace without history', () => {
    const h = harness();
    h.project('P1');
    const snapshot = JSON.parse(serializeSnapshot(buildSnapshot(h.store, clock)));
    for (const history of [undefined, 'nope', { undo: 'x', redo: [] }]) {
      const parsed = parseSnapshot(JSON.stringify({ ...snapshot, history }));
      expect(parsed.ok && parsed.value.history).toBeUndefined();
      const other = harness();
      if (parsed.ok) applySnapshot(other.store, parsed.value);
      expect(other.store.undoStack()).toEqual([]);
      expect(other.store.table('project').count()).toBe(1);
    }
  });

  it('keeps the stored version of a workspace written by another schema', () => {
    const h = harness();
    h.store.setMeta(META.schemaVersion, 7);
    h.store.setMeta(META.minEngineSchema, 5);
    expect(buildSnapshot(h.store, clock)).toMatchObject({ schemaVersion: 7, minEngineSchema: 5 });
  });
});

describe('reading a file — a file that is not a workspace is refused, never half read', () => {
  const valid = { format: 'jalons', schemaVersion: 1, minEngineSchema: 1, tables: {} };
  const code = (data: unknown) => {
    const result = parseSnapshot(typeof data === 'string' ? data : JSON.stringify(data));
    return result.ok ? 'ok' : result.refusal.code;
  };

  it('accepts the smallest valid file and fills what is missing', () => {
    const result = parseSnapshot(JSON.stringify({ format: 'jalons', schemaVersion: 2, tables: { a: [{ id: 'x' }] } }));
    expect(result.ok && result.value).toEqual({
      format: 'jalons', schemaVersion: 2, minEngineSchema: 2, pack: { id: '', version: 0 }, meta: {}, overrides: {},
      tables: { a: [{ id: 'x', _v: 1 }] }, savedOn: '',
    });
    expect(code(valid)).toBe('ok');
  });

  it('names what is wrong with the others', () => {
    expect(code('not json at all')).toBe('FILE_NOT_JSON');
    expect(code('')).toBe('FILE_NOT_JSON');
    expect(code([1, 2])).toBe('FILE_NOT_JALONS');
    expect(code({ ...valid, format: 'other' })).toBe('FILE_NOT_JALONS');
    expect(code({ tables: {} })).toBe('FILE_NOT_JALONS');
    expect(code({ ...valid, schemaVersion: '1' })).toBe('FILE_NO_VERSION');
    expect(code({ ...valid, schemaVersion: 0 })).toBe('FILE_NO_VERSION');
    expect(code({ ...valid, schemaVersion: 1.5 })).toBe('FILE_NO_VERSION');
    expect(code({ ...valid, tables: [] })).toBe('FILE_NO_DATA');
    expect(code({ format: 'jalons', schemaVersion: 1 })).toBe('FILE_NO_DATA');
    expect(code({ ...valid, tables: { task: 'x' } })).toBe('FILE_BAD_TABLE');
    expect(code({ ...valid, tables: { task: [{ name: 'no id' }] } })).toBe('FILE_BAD_RECORD');
    expect(code({ ...valid, tables: { task: [{ id: '' }] } })).toBe('FILE_BAD_RECORD');
    expect(code({ ...valid, tables: { task: [null] } })).toBe('FILE_BAD_RECORD');
    const refused = parseSnapshot('{');
    expect(refused.ok ? '' : refused.refusal.message).toBe('This file is not a Jalons workspace: it cannot be read.');
  });

  it('names the exported file once with its extension', () => {
    expect(SNAPSHOT_EXTENSION).toBe('.jalons.json');
    expect(snapshotFileName('Tracker')).toBe('Tracker.jalons.json');
    expect(snapshotFileName('Tracker.jalons.json')).toBe('Tracker.jalons.json');
    expect(snapshotFileName('Tracker.JSON')).toBe('Tracker.jalons.json');
    expect(snapshotFileName('  a/b:c  ')).toBe('a-b-c.jalons.json');
    expect(snapshotFileName('   ')).toBe('workspace.jalons.json');
  });
});
