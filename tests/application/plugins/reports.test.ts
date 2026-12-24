// The two extension points a generic screen offers the features: a warning
// before a deletion (R-SCH-62) and a report after a save (R-BUD-88).
import { describe, expect, it } from 'vitest';
import { createPlugins, deletionWarningsFor, saveReportsFor } from '../../../src/application/plugins/plugins';
import type { ChangeSet } from '../../../src/domain/model/records';

const change = { kind: 'tx', gesture: { label: 'Edit' }, changes: [], entities: ['order'] } as unknown as ChangeSet;

describe('extension points of the generic record screens', () => {
  it('R-SCH-62 a feature warns before records are deleted: its sentences join the confirmation, once each, in the order plugged in', () => {
    const plugins = createPlugins();
    expect(deletionWarningsFor(plugins, 'host', 'task', ['t1'])).toEqual([]);
    plugins.deletionWarnings.register('budget', (host, entity, ids) => (entity === 'task' ? [`${String(host)}: ${ids.length} task(s) carry budget entries.`] : []));
    plugins.deletionWarnings.register('documents', () => ['Files stay on disk.', ' ']);
    plugins.deletionWarnings.register('again', () => ['Files stay on disk.']);
    expect(deletionWarningsFor(plugins, 'app', 'task', ['t1', 't2'])).toEqual(['app: 2 task(s) carry budget entries.', 'Files stay on disk.']);
    expect(deletionWarningsFor(plugins, 'app', 'project', ['p1'])).toEqual(['Files stay on disk.']);
  });

  it('R-BUD-88 a feature reports after a gesture is written; a report that fails never breaks the save', () => {
    const plugins = createPlugins();
    expect(saveReportsFor(plugins, 'app', change)).toEqual([]);
    plugins.saveReports.register('orders', (_host, written) => written.entities.map((entity) => ({ text: `3 entries cite this ${entity}.`, title: 'Purchase order' })));
    plugins.saveReports.register('broken', () => { throw new Error('boom'); });
    plugins.saveReports.register('silent', () => [{ text: '  ' }]);
    expect(saveReportsFor(plugins, 'app', change)).toEqual([{ text: '3 entries cite this order.', title: 'Purchase order' }]);
  });
});
