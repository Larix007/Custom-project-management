// Store.probe (F-CFG-21: the working copy of a "pick many" window is checked by it): the rules of a write are
// asked without writing - the refusal of the save, word for word, and nothing left behind.
import { describe, expect, it } from 'vitest';
import type { ChangeSet } from '../../../src/domain/model/records';
import { harness } from '../../support/store';

describe('probe: would this write be accepted?', () => {
  it('F-CFG-21 answers null for a write the rules accept and takes it back: no record, no history entry, no event', () => {
    const h = harness();
    const seen: ChangeSet[] = [];
    h.store.subscribe((change) => seen.push(change));
    expect(h.store.probe((w) => { w.insert('project', { code: 'P1', name: 'One' }); w.insert('project', { code: 'P2', name: 'Two' }); })).toBeNull();
    expect(h.store.table('project').all()).toEqual([]);
    expect(h.store.undoStack()).toEqual([]);
    expect(seen).toEqual([]);
    // The store is as usable as before: the same write, for real, goes through.
    expect(h.store.tryTx({ label: 'Add' }, (w) => w.insert('project', { code: 'P1', name: 'One' })).ok).toBe(true);
    expect(h.store.table('project').all()).toHaveLength(1);
  });

  it('F-CFG-21 answers the refusal of the save - a constraint, a rule added to the store, a refusal of the writer - and takes everything back', () => {
    const h = harness();
    const id = h.project('P1');
    const depth = h.store.undoStack().length;
    // Unique code: the second record of the probe meets the first, as two picks of a working copy would.
    const twice = h.store.probe((w) => { w.insert('project', { code: 'P2', name: 'Two' }); w.insert('project', { code: 'P2', name: 'Again' }); });
    const saved = h.store.tryTx({ label: 'Add' }, (w) => { w.insert('project', { code: 'P2', name: 'Two' }); w.insert('project', { code: 'P2', name: 'Again' }); });
    expect(twice).not.toBeNull();
    expect(!saved.ok && [saved.refusal.code, saved.refusal.message, saved.refusal.field]).toEqual([twice!.code, twice!.message, twice!.field]);
    // A rule of the store, run when the transaction finishes, is asked too.
    const off = h.store.addRule({ name: 'no-zed', onWrite: (write) => (write.entity === 'project' && write.after.name === 'Zed' ? { code: 'NO_ZED', message: 'No Zed.' } : undefined) });
    expect(h.store.probe((w) => w.update('project', id, { name: 'Zed' }))?.code).toBe('NO_ZED');
    off();
    expect(h.store.probe((w) => w.update('project', id, { name: 'Zed' }))).toBeNull();
    expect(h.store.probe((w) => w.refuse('MINE', 'Mine.'))?.code).toBe('MINE');
    expect(h.store.table('project').all().map((rec) => [rec.code, rec.name, rec._v])).toEqual([['P1', 'Project P1', 1]]);
    expect(h.store.undoStack().length).toBe(depth);
  });

  it('F-CFG-21 a read-only store answers its refusal; an error that is not a refusal is thrown, the write taken back', () => {
    const h = harness();
    expect(() => h.store.probe(() => { throw new Error('boom'); })).toThrow('boom');
    expect(h.store.tryTx({ label: 'Add' }, (w) => w.insert('project', { code: 'P1', name: 'One' })).ok).toBe(true);
    h.store.setReadOnly('Opened read-only');
    expect(h.store.probe((w) => w.insert('project', { code: 'P2', name: 'Two' }))?.code).toBe('READ_ONLY');
  });
});
