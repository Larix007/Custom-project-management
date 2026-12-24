import { describe, expect, it } from 'vitest';
import type { WorkspaceOverrides } from '../../../src/core/model/pack';
import { applyOverrides, packProblems, storeEntities, updateRegistryProblem } from '../../../src/core/config';
import { demoPack } from './fixture';

describe('effective pack = delivered pack + workspace overrides (architecture § 5.1)', () => {
  it('is the delivered pack when the user changed nothing', () => {
    const pack = demoPack();
    expect(applyOverrides(pack)).toEqual(pack);
    expect(applyOverrides(pack, {})).toEqual(pack);
  });

  it('never changes the delivered pack', () => {
    const pack = demoPack();
    const before = JSON.stringify(pack);
    applyOverrides(pack, {
      labels: { x: 'y' }, entities: { project: { label: 'Dossier', customFields: [{ key: 'cf_a', label: 'A', kind: 'text' }] } },
      features: { planning: { weekStart: 7 } },
    });
    expect(JSON.stringify(pack)).toBe(before);
  });

  it('lets the user rename an entity, change, hide and add fields', () => {
    const overrides: WorkspaceOverrides = {
      entities: {
        project: {
          label: 'Dossier', labelPlural: 'Dossiers',
          fields: { name: { label: 'Title', required: false }, budget: { label: 'Envelope' } },
          hiddenFields: ['budget'],
          customFields: [{ key: 'cf_sponsor', label: 'Sponsor', kind: 'text' }, { key: 'code', label: 'Clash', kind: 'text' }],
        },
      },
    };
    const project = applyOverrides(demoPack(), overrides).entities[0]!;
    expect(project).toMatchObject({ label: 'Dossier', labelPlural: 'Dossiers', key: 'project' });
    expect(project.fields.map((f) => f.key)).toEqual(['code', 'name', 'status', 'budget', 'cf_sponsor']);
    expect(project.fields[1]).toMatchObject({ key: 'name', label: 'Title', required: false, kind: 'text' });
    expect(project.fields[3]).toMatchObject({ label: 'Envelope', options: { hidden: true } });
    expect(project.fields[4]).toMatchObject({ key: 'cf_sponsor', custom: true });
    // A custom field whose key the pack now delivers gives way to the delivered one.
    expect(project.fields.filter((f) => f.key === 'code')).toHaveLength(1);
    expect(project.fields[0]!.label).toBe('Code');
  });

  it('merges labels, list and setting properties, feature options and commands', () => {
    const effective = applyOverrides(demoPack(), {
      labels: { 'app.name': 'My tracker', 'extra.key': 'Extra' },
      lists: { SOURCE: { label: 'Origin', strict: true } },
      settings: { defaultCurrency: { default: 'CAD', label: 'Currency' } },
      features: { planning: { weekStart: 7 }, budget: { months: 12 } },
      commands: { 'project.add': { shortcut: 'Ctrl+Shift+N' }, 'project.delete': { hidden: true } },
    });
    expect(effective.labels).toEqual({ 'app.name': 'My tracker', 'demo.hello': 'Hello {name}', 'extra.key': 'Extra' });
    expect(effective.lists[1]).toMatchObject({ id: 'SOURCE', label: 'Origin', strict: true, values: [{ value: 'CR' }] });
    expect(effective.settings[0]).toMatchObject({ key: 'defaultCurrency', default: 'CAD', label: 'Currency', scope: 'workspace' });
    expect(effective.features.planning).toEqual({ weekStart: 7, workdays: [1, 2, 3, 4, 5] });
    expect(effective.features.budget).toEqual({ months: 12 });
    expect(effective.features.core).toEqual({ undoLimit: 10 });
    expect(effective.commands).toEqual([
      { id: 'project.add', shortcut: 'Ctrl+Shift+N' }, { id: 'project.delete', hidden: true },
    ]);
  });

  it('lets the user change, remove and add views', () => {
    const effective = applyOverrides(demoPack(), {
      views: {
        grid: { id: 'grid', label: 'My grid', kind: 'grid', entity: 'project' },
        mine: { id: 'ignored', label: 'Board', kind: 'board', entity: 'project' },
      },
      removedViews: ['gantt'],
    });
    expect(effective.views.map((v) => [v.id, v.label])).toEqual([['grid', 'My grid'], ['mine', 'Board']]);
  });

  it('keeps the user changes when the pack is delivered again in a newer version', () => {
    const overrides: WorkspaceOverrides = {
      labels: { 'app.name': 'My tracker' }, entities: { project: { fields: { name: { label: 'Title' } } } },
    };
    const newer = demoPack((pack) => {
      pack.version = 2;
      pack.labels['app.name'] = 'Demo tracker 2';
      pack.entities[0]!.fields[1]!.label = 'Project name';
      pack.entities[0]!.fields.push({ key: 'owner', label: 'Owner', kind: 'user' });
    });
    const effective = applyOverrides(newer, overrides);
    expect(effective.labels['app.name']).toBe('My tracker');
    expect(effective.entities[0]!.fields[1]!.label).toBe('Title');
    expect(effective.entities[0]!.fields.map((f) => f.key)).toContain('owner');
  });

  it('adds the kernel entities to those of the pack', () => {
    expect(storeEntities(demoPack()).map((def) => def.key)).toEqual(['_listValue', '_setting', 'project', 'activityType']);
  });
});

describe('checks of a pack', () => {
  it('finds nothing wrong with a sound pack', () => {
    expect(packProblems(demoPack())).toEqual([]);
  });

  it('names what is wrong', () => {
    const broken = demoPack((pack) => {
      pack.entities.push({ ...pack.entities[0]! });
      pack.entities.push({
        key: '_mine', label: 'X', labelPlural: 'X', removal: 'hard', undo: true, businessKey: ['ghost'],
        parent: { entity: 'nowhere', field: 'missing' },
        fields: [
          { key: 'a', label: 'A', kind: 'list', list: 'NOPE' }, { key: 'a', label: 'A2', kind: 'text' },
          { key: 'b', label: 'B', kind: 'ref', ref: 'nobody' }, { key: 'c', label: 'C', kind: 'wrong' as never },
        ],
      });
      pack.lists.push({ id: 'status', label: 'Again', values: [] });
      pack.seeds.unknown = [];
      pack.updates = [{ number: 2, description: 'x', ops: [] }];
    });
    expect(packProblems(broken)).toEqual([
      "Entity 'project' is declared twice.",
      "Entity '_mine': keys starting with '_' belong to the engine.",
      "Field '_mine.a': unknown list 'NOPE'.",
      "Field '_mine.a' is declared twice.",
      "Field '_mine.b': unknown entity 'nobody'.",
      "Field '_mine.c': unknown kind 'wrong'.",
      "Entity '_mine': unknown parent entity 'nowhere'.",
      "Entity '_mine': the parent field 'missing' does not exist.",
      "Entity '_mine': the key field 'ghost' does not exist.",
      "List 'status' is declared twice.",
      "Seeds: unknown entity 'unknown'.",
      'Updates: update 1 is numbered 2.',
    ]);
  });

  it('wants the updates numbered 1, 2, 3 without a gap, in order — R-APP-57', () => {
    const numbered = (...numbers: number[]) => ({ updates: numbers.map((number) => ({ number, description: '', ops: [] })) });
    expect(updateRegistryProblem(numbered())).toBe('');
    expect(updateRegistryProblem(numbered(1, 2, 3))).toBe('');
    expect(updateRegistryProblem(numbered(1, 3))).toBe('update 2 is numbered 3');
    expect(updateRegistryProblem(numbered(2, 1))).toBe('update 1 is numbered 2');
    expect(updateRegistryProblem(numbered(0, 1))).toBe('update 1 is numbered 0');
    expect(updateRegistryProblem(numbered(1, 1))).toBe('update 2 is numbered 1');
  });
});
