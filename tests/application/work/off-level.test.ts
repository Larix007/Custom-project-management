// R-SCH-60: after Import Archive, the activities on a level their type does not have in this
// tracker are named by type, never converted, moved or deleted. Oracles of Tst_LevelChange
// (TestOffLevel, TestOffLevelNote), then the real import of an archive.
import { beforeEach, describe, expect, it } from 'vitest';
import { archiveProjects } from '../../../src/application/archive/export';
import { applyImport, planImport, readArchiveFile } from '../../../src/application/archive/import';
import { offLevelItems, offLevelNotice, offLevelWords } from '../../../src/application/work/off-level';
import type { Rec } from '../../../src/domain/model/records';
import { namedLines, offLevelGroups, offLevelNote, type OffLevelGroup } from '../../../src/domain/work/off-level';
import { contextOf } from '../../../src/application/work/context';
import { docFixture, type DocFixture } from '../documents/support';

let f: DocFixture;
let partType: Rec;
let projectType: Rec;
beforeEach(async () => {
  f = await docFixture('2026-11-23T14:05:09.000Z');
  const types = f.ws.store.table('activityType').all();
  partType = types.find((type) => type.level !== 'PROJECT')!;
  projectType = types.find((type) => type.level === 'PROJECT')!;
});

const insert = (values: Record<string, unknown>): Rec => f.ws.store.tx({ label: 'fixture' }, (w) => w.insert('activity', { project: f.project, ...values }));
/** Moves the level of a type without the question of the form: the data of another tracker, an old archive. */
const setLevel = (type: Rec, level: string): void => {
  const tables = JSON.parse(JSON.stringify(f.ws.store.exportTables())) as Record<string, Rec[]>;
  tables['activityType'] = tables['activityType']!.map((rec) => (rec.id === type.id ? { ...rec, level } : rec));
  f.ws.store.load(tables, f.ws.store.metaEntries());
};

describe('items off the level of their type (R-SCH-60, Dom_LevelChange.OffLevelGroups / OffLevelNote)', () => {
  it('R-SCH-60 every type on its level: no group; both directions give one group per type, in the order met', () => {
    insert({ transition: f.x1, type: partType.id, status: 'COMPLETED' });
    insert({ type: projectType.id });
    expect(offLevelItems(f.ws)).toEqual([]);
    expect(offLevelNotice(f.ws)).toBe('');
    insert({ transition: f.x2, type: partType.id, status: 'CANCELLED', comments: 'Own note' });
    setLevel(partType, 'PROJECT');
    setLevel(projectType, 'TRANSITION');
    const groups = offLevelItems(f.ws);
    expect(groups.map((group) => [group.name, group.from.key, group.to.key, group.lines])).toEqual([
      // Closed, Cancelled and open ones, their PN Levels.
      [partType.name, 'TRANSITION', 'PROJECT', ['0332417130', '0332417131']],
      // A project activity of a PN Level type.
      [projectType.name, 'PROJECT', 'TRANSITION', ['P100']],
    ]);
  });

  it('R-SCH-60 left out: deleted ones, a blank or unknown type, one a change of level kept with its past; that one reopened counts', () => {
    const ctx = contextOf(f.ws)!;
    setLevel(partType, 'PROJECT');
    const item = (values: Record<string, unknown>): Rec => ({ id: String(values.id ?? 'a'), _v: 1, project: f.project, transition: f.x1, type: partType.id, status: 'OPEN', ...values });
    const kept = (rec: Rec): boolean => rec.status === 'COMPLETED' && String(rec.comments ?? '').startsWith('Change of level (V-299): closed');
    const left = [
      item({ _deletedOn: '2026-11-01', _deletedBatch: 'b' }), item({ type: 'a-type-of-another-tracker' }), item({ type: null }),
      item({ status: 'COMPLETED', comments: 'Change of level (V-299): closed, converted to the project activity\nOwn note' }),
    ];
    expect(offLevelGroups(ctx, left, kept)).toEqual([]);
    expect(offLevelGroups(ctx, [...left, item({ id: 'b', transition: f.x2, status: 'OPEN', comments: 'Change of level (V-299): closed' })], kept)).toHaveLength(1);
  });

  it('R-SCH-60 the note of the report, in the words of the Tracker (TestOffLevelNote)', () => {
    const ctx = contextOf(f.ws)!;
    const [project, level] = [ctx.levels[0]!, ctx.levels[1]!];
    const words = offLevelWords(f.ws);
    expect(offLevelNote([], words)).toBe('');
    const groups: OffLevelGroup[] = [
      { typeId: 'c', name: 'CRAM/CR Approval', to: project, from: level, lines: ['100', '200'] },
      { typeId: 'p', name: 'Post-Mortem', to: level, from: project, lines: [''] },
    ];
    expect(offLevelNote(groups, words).split('\n')).toEqual([
      'WARNING: 3 activity(ies) of this project are on a level their activity type does not have in this tracker (level in the archive -> level of the type now):',
      '- CRAM/CR Approval: PN Level -> Project, 2 activity(ies) on PN Level(s) 100, 200',
      '- Post-Mortem: Project -> PN Level, 1 activity(ies) on the project row',
      'They came back as archived: none was converted, moved or deleted. The Schedule does not show them; their costs count as in the archive.',
      "To convert them: Home > Data > Activity Types > All Activity Types..., choose the type, Edit, then Save without changing it. The Change of level window lists every project with such activities and offers 'Convert the activities (recommended)'; it says why when a project cannot be converted.",
    ]);
    // The first eight lines are named, then "..." (Dom_LevelConvert.PartsText).
    expect(namedLines(['1', '2', '3', '4', '5', '6', '7', '8', '9'])).toBe('1, 2, 3, 4, 5, 6, 7, 8, ...');
    expect(namedLines(['1', '2'])).toBe('1, 2');
  });

  it('R-SCH-60 Import Archive: the activities that come back off level are listed in the report; none is converted, moved or deleted', async () => {
    const activity = insert({ transition: f.x1, type: partType.id, comments: 'As archived' });
    f.ws.store.tx({ label: 'Close' }, (w) => w.update('project', f.project, { status: 'COMPLETED' }));
    const done = await archiveProjects(f.ws, { library: f.library, bundles: f.gateway.bundles }, [f.project], 'Team-Tracker');
    expect(done.ok).toBe(true);
    if (!done.ok) return;
    // Meanwhile the type became a project step in this tracker.
    setLevel(partType, 'PROJECT');
    const source = readArchiveFile(f.ws, f.gateway.bundles, done.value.files[0]!);
    const planned = source.ok ? planImport(f.ws, source.value) : source;
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    const imported = await applyImport(f.ws, f.library, planned.value);
    expect(imported.ok ? '' : imported.refusal.message).toBe('');
    if (!imported.ok) return;
    expect(imported.value.text).toContain('WARNING: 1 activity(ies) of this project are on a level their activity type does not have in this tracker');
    expect(imported.value.text).toContain(`- ${String(partType.name)}: PN Level -> Project, 1 activity(ies) on PN Level(s) 0332417130`);
    expect(imported.value.text).toContain('none was converted, moved or deleted');
    const back = f.ws.store.table('activity').get(activity.id)!;
    expect([back.transition, back.comments, back._deletedOn ?? '']).toEqual([f.x1, 'As archived', '']);
  });
});
