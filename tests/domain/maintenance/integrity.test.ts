// Set_Verify as a pure rule: structure, keys, references, markers, and the bounded report.
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_VERIFY_BOUNDS, relationsOf, tableClasses, verify, verifyReport, type VerifyInput, type VerifyTexts,
} from '../../../src/domain/maintenance/integrity';
import type { EntityDef } from '../../../src/domain/model/schema';

const SCHEMA: EntityDef[] = [
  { key: 'project', label: 'Project', labelPlural: 'Projects', class: 'work', businessKey: ['number'], fields: [{ key: 'number', label: 'Project #', kind: 'text' }, { key: 'name', label: 'Name', kind: 'text' }] },
  {
    key: 'activity', label: 'Activity', labelPlural: 'Activities', class: 'work', derivedRows: [{ field: 'source', op: 'eq', value: 'FORECAST' }],
    fields: [
      { key: 'project', label: 'Project', kind: 'ref', ref: 'project', required: true }, { key: 'type', label: 'Type', kind: 'ref', ref: 'activityType' },
      { key: 'owners', label: 'Owners', kind: 'multiref', ref: 'role' }, { key: 'source', label: 'Source', kind: 'text' },
    ],
  },
  { key: 'activityType', label: 'Type', labelPlural: 'Types', class: 'reference', fields: [{ key: 'name', label: 'Name', kind: 'text' }] },
  { key: 'role', label: 'Role', labelPlural: 'Roles', class: 'reference', fields: [{ key: 'name', label: 'Name', kind: 'text' }] },
  { key: 'metaEntry', label: 'Meta', labelPlural: 'Meta', class: 'system', fields: [{ key: 'value', label: 'Value', kind: 'text' }] },
  { key: '_setting', label: 'Setting', labelPlural: 'Settings', fields: [{ key: 'key', label: 'Key', kind: 'text' }] },
] as EntityDef[];

const MARKERS = { storedSchema: 1, engineSchema: 1, storedPack: 'demo', packId: 'demo', pendingUpdates: 0 };
const input = (tables: VerifyInput['tables'], markers: Partial<VerifyInput['markers']> = {}): VerifyInput => ({ schema: SCHEMA, tables, markers: { ...MARKERS, ...markers } });

const TRACKER_TEXTS: VerifyTexts = {
  complete: 'Verification complete. All the expected sheets, tables and columns are in place, no key is duplicated and no reference is orphaned.',
  found: 'Verification found {count} problem(s):',
  findings: {
    unknownTable: '{table}: {count} row(s) of a table outside the schema, kept and ignored.',
    unknownFields: '{table}: column(s) outside the schema, kept and ignored: {fields}.',
    duplicateId: '{table}: {count} duplicated {key} ({examples}).',
    blankId: '{table}: {count} row(s) without {key}.',
    duplicateKey: '{table}: {count} duplicated {key} ({examples}).',
    orphans: '{table}.{field}: {count} row(s) cite a missing {parent} ({examples}).',
    noSchema: 'tb_meta has no schema_version.',
    schemaDiffers: 'Schema version {stored} in the workbook, {engine} in the add-in.',
    packDiffers: 'pack {stored} / {pack}',
    pendingUpdates: '{count} pending',
  },
  readOnly: 'The workbook is read-only: it is checked, not upgraded.',
  more: '... and {count} more',
};

describe('verification of a workspace (Set_Verify)', () => {
  it('C-APP-56 C-APP-57 the relations checked are the reference fields of the schema; the bounds are 5 examples, 25 problems, 10 notes', () => {
    expect(relationsOf(SCHEMA).map((r) => `${r.child}|${r.field}|${r.parent}`)).toEqual(['activity|project|project', 'activity|type|activityType', 'activity|owners|role']);
    expect(DEFAULT_VERIFY_BOUNDS).toEqual({ examples: 5, problems: 25, notes: 10 });
  });

  it('C-APP-51 C-APP-52 C-APP-53 every table is classified exactly once (Tst_Setup): work, reference or system', () => {
    const classes = tableClasses(SCHEMA);
    expect(classes).toEqual({ work: ['project', 'activity'], reference: ['activityType', 'role'], system: ['metaEntry', '_setting'] });
    const all = [...classes.work, ...classes.reference, ...classes.system];
    expect(all.sort()).toEqual(SCHEMA.map((def) => def.key).sort());
  });

  it('F-APP-19 R-APP-44 a sound workspace: "Verification complete…", nothing to repair', () => {
    const result = verify(input({
      project: [{ id: 'p1', number: 'P-1' }], activityType: [{ id: 't1' }], role: [{ id: 'r1' }],
      activity: [{ id: 'a1', project: 'p1', type: 't1', owners: ['r1'] }],
    }));
    expect(result).toEqual({ problems: [], notes: [], repairs: [] });
    expect(verifyReport(result, [], TRACKER_TEXTS)).toBe(TRACKER_TEXTS.complete);
  });

  it('R-APP-45 the keys: duplicated ids (case aside), rows without id, duplicated business keys among the rows not deleted', () => {
    const result = verify(input({
      project: [{ id: 'p1', number: 'P-1' }, { id: 'P1', number: 'P-2' }, { id: '', number: 'P-3' }, { id: 'p4', number: 'p-2' }, { id: 'p5', number: 'P-1', _deletedOn: '2026-01-01' }],
    }));
    expect(result.problems.map((p) => p.code)).toEqual(['duplicateId', 'blankId', 'duplicateKey']);
    expect(verifyReport(result, [], TRACKER_TEXTS)).toBe(
      'Verification found 3 problem(s):\n- project: 1 duplicated id (P1).\n- project: 1 row(s) without id.\n- project: 1 duplicated Project # (p-2).',
    );
  });

  it('R-APP-46 the references: a row that cites a missing parent is a problem; deleted rows and computed rows cite nothing', () => {
    const result = verify(input({
      project: [{ id: 'p1', number: 'P-1' }], activityType: [{ id: 't1' }], role: [{ id: 'r1' }],
      activity: [
        { id: 'a1', project: 'p1', type: 'gone', owners: ['r1', 'r9'] },
        { id: 'a2', project: 'nope', type: 't1' },
        { id: 'a3', project: 'nope', type: 'gone', _deletedOn: '2026-01-01' },
        { id: 'a4', project: 'nope', source: 'FORECAST' },
      ],
    }));
    expect(verifyReport(result, [], TRACKER_TEXTS)).toBe(
      'Verification found 3 problem(s):\n- activity.project: 1 row(s) cite a missing project (nope).\n- activity.type: 1 row(s) cite a missing activityType (gone).\n- activity.owners: 1 row(s) cite a missing role (r9).',
    );
    // A required reference cannot be emptied: it is reported, not repaired.
    expect(result.repairs).toEqual([
      { kind: 'clearReference', entity: 'activity', id: 'a1', field: 'type', missing: ['gone'] },
      { kind: 'dropFromList', entity: 'activity', id: 'a1', field: 'owners', missing: ['r9'] },
    ]);
  });

  it('R-APP-47 the markers: no schema version, another one than the application, updates not received', () => {
    expect(verifyReport(verify(input({}, { storedSchema: '' })), [], TRACKER_TEXTS)).toBe('Verification found 1 problem(s):\n- tb_meta has no schema_version.');
    expect(verify(input({}, { storedSchema: '' })).repairs).toEqual([{ kind: 'writeSchemaMarker' }]);
    expect(verifyReport(verify(input({}, { storedSchema: 22, engineSchema: 23 })), [], TRACKER_TEXTS)).toBe(
      'Verification found 1 problem(s):\n- Schema version 22 in the workbook, 23 in the add-in.',
    );
    expect(verify(input({}, { pendingUpdates: 2, storedPack: 'other' })).problems.map((p) => p.code)).toEqual(['packDiffers', 'pendingUpdates']);
  });

  it('R-APP-44 R-APP-43 what is outside the schema is a note, kept and ignored; a read-only workspace says it is checked, not upgraded', () => {
    const result = verify(input({ project: [{ id: 'p1', number: 'P-1', legacy: 1, _version: 3 }], ghost: [{ id: 'g1' }] }));
    expect(result.problems).toEqual([]);
    expect(verifyReport(result, [TRACKER_TEXTS.readOnly], TRACKER_TEXTS)).toBe(
      `${TRACKER_TEXTS.complete}\n\nThe workbook is read-only: it is checked, not upgraded.\nghost: 1 row(s) of a table outside the schema, kept and ignored.\nproject: column(s) outside the schema, kept and ignored: legacy.`,
    );
  });

  it('F-APP-19 C-APP-57 the report is bounded: 25 problems and 10 notes, then "... and N more"; 5 examples per problem', () => {
    const many = Array.from({ length: 8 }, (_, index) => ({ id: `a${index}`, project: 'p1', type: `gone${index}` }));
    const orphans = verify(input({ project: [{ id: 'p1', number: 'P-1' }], activity: many }));
    expect(orphans.problems[0]!.params).toMatchObject({ count: 8, examples: 'gone0, gone1, gone2, gone3, gone4' });
    const problems = Array.from({ length: 30 }, (_, index) => ({ code: 'blankId' as const, params: { table: `t${index}`, count: 1, key: 'id' } }));
    const notes = Array.from({ length: 12 }, (_, index) => ({ code: 'unknownTable' as const, params: { table: `n${index}`, count: 1 } }));
    const report = verifyReport({ problems, notes, repairs: [] }, [], TRACKER_TEXTS);
    expect(report.split('\n').filter((line) => line.startsWith('- '))).toHaveLength(26);
    expect(report).toContain('\n- ... and 5 more\n\n');
    expect(report.endsWith('\n... and 2 more')).toBe(true);
  });
});
