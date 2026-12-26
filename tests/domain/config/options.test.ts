// The options of the features of a pack as editable values: what other lots
// left without an editor (budget thresholds, levels and formats of the
// variance tree, planning options) is changed and restored generically.
import { describe, expect, it } from 'vitest';
import { optionEntries, optionFeatures, readOption, resetOption, setOption, setOptions } from '../../../src/domain/config/options';
import type { WorkspaceOverrides } from '../../../src/domain/model/pack';
import { GENERIC_PACK } from '../../../src/packs/generic';
import { trackerPack } from '../../../src/packs/tracker';
import { openWorkspace } from '../../support/workspace';
import { MemoryAdapter } from '../../../src/infrastructure/storage/adapters';

const delivered = { budget: { thresholds: { warning: 0.9, alert: 1 }, name: 'Budget', tree: { levels: [{ key: 'stage', label: 'Stage', shown: true }, { key: 'type', label: 'Type', shown: false }] } }, empty: {} };

describe('the options of the features, flattened (F-CFG-23, GAP: options without an editor)', () => {
  it('lists every boolean, number and text of a feature with a readable way down (F-CFG-23)', () => {
    const entries = optionEntries(delivered, delivered, 'budget');
    expect(entries.map((entry) => [entry.name, entry.kind, entry.value])).toEqual([
      ['thresholds › warning', 'number', 0.9], ['thresholds › alert', 'number', 1], ['name', 'text', 'Budget'],
      ['tree › levels › Stage › key', 'text', 'stage'], ['tree › levels › Stage › label', 'text', 'Stage'], ['tree › levels › Stage › shown', 'bool', true],
      ['tree › levels › Type › key', 'text', 'type'], ['tree › levels › Type › label', 'text', 'Type'], ['tree › levels › Type › shown', 'bool', false],
    ]);
    expect(entries.every((entry) => !entry.changed)).toBe(true);
    expect(optionFeatures(delivered)).toEqual(['budget']);
  });

  it('writes one value in the overrides, keeps the rest of its key, and leaves the overrides when back to the delivered value (F-CFG-23)', () => {
    const draft: WorkspaceOverrides = {};
    expect(setOption(draft, delivered, delivered, ['budget', 'thresholds', 'warning'], 0.8)).toBeNull();
    expect(draft.features).toEqual({ budget: { thresholds: { warning: 0.8, alert: 1 } } });
    const effective = { ...delivered, budget: { ...delivered.budget, ...draft.features!.budget } };
    const changed = optionEntries(delivered, effective, 'budget').filter((entry) => entry.changed);
    expect(changed.map((entry) => [entry.name, entry.value, entry.delivered])).toEqual([['thresholds › warning', 0.8, 0.9]]);
    expect(setOption(draft, delivered, effective, ['budget', 'tree', 'levels', 1, 'shown'], true)).toBeNull();
    expect((draft.features!.budget!.tree as typeof delivered.budget.tree).levels[1]).toEqual({ key: 'type', label: 'Type', shown: true });
    expect(resetOption(draft, delivered, effective, ['budget', 'thresholds', 'warning'])).toBeNull();
    expect(Object.keys(draft.features!.budget!)).toEqual(['tree']);
    expect(setOption(draft, delivered, effective, ['budget', 'thresholds', 'warning'], 'high')?.code).toBe('CONFIG_BAD_OPTION');
    expect(setOption(draft, delivered, effective, ['budget', 'nothing'], 1)?.code).toBe('CONFIG_BAD_OPTION');
  });

  it('reads what is typed for each kind of option (F-CFG-23)', () => {
    expect([readOption('number', ' 0,85 '), readOption('number', 'abc'), readOption('number', ''), readOption('text', 'x'), readOption('bool', true), readOption('bool', 'yes')])
      .toEqual([0.85, undefined, undefined, 'x', true, undefined]);
  });

  it('offers the budget, variance and planning options of the two packs, and a changed option is read by the feature (F-CFG-23, F-CFG-24)', async () => {
    for (const pack of [trackerPack, GENERIC_PACK]) {
      const features = optionFeatures(pack.features);
      for (const feature of ['budget', 'variance', 'planning']) expect([pack.id, feature, features.includes(feature)]).toEqual([pack.id, feature, true]);
    }
    const ws = await openWorkspace({ pack: trackerPack, adapter: new MemoryAdapter(), persist: false });
    const entry = optionEntries(ws.config.delivered().features, ws.config.pack().features, 'planning').find((candidate) => candidate.kind === 'number' || candidate.kind === 'bool')!;
    const next = entry.kind === 'number' ? Number(entry.value) + 1 : !entry.value;
    const before = ws.store.undoStack().length;
    const done = ws.config.updateOverrides((draft) => setOption(draft, ws.config.delivered().features, ws.config.pack().features, entry.path, next), { label: 'Option' });
    expect(done.ok).toBe(true);
    const read = optionEntries(ws.config.delivered().features, ws.config.pack().features, 'planning').find((candidate) => candidate.name === entry.name)!;
    expect([read.value, read.changed, read.delivered]).toEqual([next, true, entry.value]);
    expect(ws.store.undoStack().length).toBe(before + 1);
    ws.store.undo();
    expect(optionEntries(ws.config.delivered().features, ws.config.pack().features, 'planning').find((candidate) => candidate.name === entry.name)!.changed).toBe(false);
  });
});

describe('several options in one gesture of the grid (architecture § 8 bis B, F-CFG-23)', () => {
  it('two leaves of the same top-level key are both kept: the second is written over what the first left', () => {
    const draft: WorkspaceOverrides = {};
    const answers = setOptions(draft, delivered, delivered, [
      { path: ['budget', 'thresholds', 'warning'], value: 0.8 }, { path: ['budget', 'thresholds', 'alert'], value: 1.2 }, { path: ['budget', 'name'], value: 'Costs' },
    ]);
    expect(answers).toEqual([null, null, null]);
    expect(draft.features).toEqual({ budget: { thresholds: { warning: 0.8, alert: 1.2 }, name: 'Costs' } });
    // One by one from the same reading, the first leaf would be lost: the reason of the batch.
    const alone: WorkspaceOverrides = {};
    setOption(alone, delivered, delivered, ['budget', 'thresholds', 'warning'], 0.8);
    setOption(alone, delivered, delivered, ['budget', 'thresholds', 'alert'], 1.2);
    expect(alone.features).toEqual({ budget: { thresholds: { warning: 0.9, alert: 1.2 } } });
  });

  it('a value that does not suit its option is refused alone; the others are written', () => {
    const draft: WorkspaceOverrides = {};
    const answers = setOptions(draft, delivered, delivered, [
      { path: ['budget', 'thresholds', 'warning'], value: 'high' }, { path: ['budget', 'thresholds', 'alert'], value: 2 }, { path: ['budget', 'nowhere'], value: 1 },
    ]);
    expect(answers.map((answer) => answer?.code ?? null)).toEqual(['CONFIG_BAD_OPTION', null, 'CONFIG_BAD_OPTION']);
    expect(draft.features).toEqual({ budget: { thresholds: { warning: 0.9, alert: 2 } } });
  });

  it('a block that brings every value back to what the pack delivers leaves nothing in the overrides', () => {
    const draft: WorkspaceOverrides = { features: { budget: { thresholds: { warning: 0.5, alert: 3 } } } };
    const effective = { ...delivered, budget: { ...delivered.budget, thresholds: { warning: 0.5, alert: 3 } } };
    expect(setOptions(draft, delivered, effective, [{ path: ['budget', 'thresholds', 'warning'], value: 0.9 }, { path: ['budget', 'thresholds', 'alert'], value: 1 }])).toEqual([null, null]);
    expect(draft.features).toBeUndefined();
  });
});
