import { describe, expect, it } from 'vitest';
import { effective, followsDefault } from '../../../src/domain/data/effective';
import { harness } from '../../support/store';

describe('empty = follows the default (architecture § 4, principle 3)', () => {
  const settings = (values: Record<string, unknown>) => ({ get: <T>(key: string) => values[key] as T });

  it('reads the stored value when there is one; 0 and false are values', () => {
    const h = harness();
    const project = h.project('P1', { currency: 'EUR', budget: 0 });
    const task = h.task(project, 'T', { currency: 'CAD', done: false });
    const rec = h.store.table('task').get(task)!;
    expect(effective(h.store, settings({}), 'task', rec, 'currency')).toBe('CAD');
    expect(effective(h.store, settings({}), 'task', rec, 'done')).toBe(false);
    expect(effective(h.store, undefined, 'project', h.store.table('project').get(project)!, 'budget')).toBe(0);
    expect(followsDefault(rec, 'currency')).toBe(false);
  });

  it('follows the chain: the referenced record, then the setting, then what empty means', () => {
    const h = harness();
    const project = h.project('P1');
    const task = h.task(project, 'T');
    const rec = () => h.store.table('task').get(task)!;
    expect(followsDefault(rec(), 'currency')).toBe(true);
    // Nothing anywhere: the project's own "empty means USD".
    expect(effective(h.store, settings({}), 'task', rec(), 'currency')).toBe('USD');
    // The setting the project follows.
    expect(effective(h.store, settings({ defaultCurrency: 'CAD' }), 'task', rec(), 'currency')).toBe('CAD');
    // The project's own value wins over the setting.
    h.store.tx({ label: 'cur' }, (w) => w.update('project', project, { currency: 'EUR' }));
    expect(effective(h.store, settings({ defaultCurrency: 'CAD' }), 'task', rec(), 'currency')).toBe('EUR');
    // The stored value stays empty: the default is followed, never copied.
    expect(rec().currency).toBeUndefined();
  });

  it('gives what empty stands for, or the emptiness itself', () => {
    const h = harness();
    const project = h.project('P1');
    const task = h.task(project, 'T');
    const rec = h.store.table('task').get(task)!;
    expect(effective(h.store, undefined, 'task', rec, 'priority')).toBe('NORMAL');
    expect(effective(h.store, undefined, 'task', rec, 'due')).toBeNull();
    expect(effective(h.store, undefined, 'task', rec, 'unknownField')).toBeNull();
    expect(effective(h.store, undefined, 'nope', rec, 'due')).toBeNull();
  });

  it('survives a reference to a record that is gone', () => {
    const h = harness();
    h.store.load({ task: [{ id: 't', _v: 1, project: 'ghost', name: 'T' }] });
    expect(effective(h.store, undefined, 'task', h.store.table('task').get('t')!, 'currency')).toBeNull();
  });
});
