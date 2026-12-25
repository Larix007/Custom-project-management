// HISTORY-PANEL-UNDOES-SEED-WITHOUT-WARNING: what the history panel asks about before it undoes it.
import { describe, expect, it } from 'vitest';
import { createI18n } from '../../../src/application/i18n/i18n';
import { MemoryAdapter } from '../../../src/infrastructure/storage/adapters';
import { GENERIC_PACK } from '../../../src/packs/generic';
import { systemEntriesTaken } from '../../../src/ui/shell/history-model';
import { SHELL_TEXTS } from '../../../src/ui/shell/texts';
import { openWorkspace } from '../../support/workspace';

describe('the entries the application wrote itself', () => {
  const stack = [
    { id: 'seed', label: 'Delivered data', system: true, records: 56 },
    { id: 'a', label: 'New Project', records: 1 },
    { id: 'update', label: 'Configuration update', system: true, records: 3 },
    { id: 'b', label: 'Edit Project', records: 1 },
  ];

  it('HISTORY-PANEL-UNDOES-SEED-WITHOUT-WARNING "undo only this" on a system entry, and a step that passes one, are asked about; a gesture of the user is not', () => {
    expect(systemEntriesTaken(stack, 'seed', 'only').map((gesture) => gesture.id)).toEqual(['seed']);
    expect(systemEntriesTaken(stack, 'a', 'only')).toEqual([]);
    expect(systemEntriesTaken(stack, 'b', 'only')).toEqual([]);
    // "Undo down to here" takes the entry and everything after it; "come back to this point" keeps the entry.
    expect(systemEntriesTaken(stack, 'a', 'downTo').map((gesture) => gesture.id)).toEqual(['update']);
    expect(systemEntriesTaken(stack, 'seed', 'downTo').map((gesture) => gesture.id)).toEqual(['seed', 'update']);
    expect(systemEntriesTaken(stack, 'seed', 'above').map((gesture) => gesture.id)).toEqual(['update']);
    expect(systemEntriesTaken(stack, 'update', 'above')).toEqual([]);
    expect(systemEntriesTaken(stack, 'gone', 'downTo')).toEqual([]);
  });

  it('HISTORY-PANEL-UNDOES-SEED-WITHOUT-WARNING the delivered data of a new workspace is such an entry, with the number of records it wrote; the question exists in both languages', async () => {
    const ws = await openWorkspace({ pack: GENERIC_PACK, adapter: new MemoryAdapter(), persist: false, clock: () => '2027-01-15T10:00:00.000Z', user: () => 'Ana' });
    const seeds = ws.store.undoStack().filter((gesture) => gesture.system === true);
    expect(seeds.length).toBeGreaterThan(0);
    const taken = systemEntriesTaken(ws.store.undoStack(), seeds[0]!.id!, 'only');
    expect(taken).toHaveLength(1);
    expect(taken[0]!.records ?? 0).toBeGreaterThan(0);
    for (const locale of ['en', 'fr'] as const) {
      const i18n = createI18n({ locale, extra: SHELL_TEXTS });
      for (const key of ['history.systemTitle', 'history.systemYes']) expect(i18n.t(key)).not.toBe(key);
      const question = i18n.t('history.systemUndo', { list: '• Delivered data', count: 56 });
      expect(question).toContain('• Delivered data');
      expect(question).toContain('56');
    }
  });
});
