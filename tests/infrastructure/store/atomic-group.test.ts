// The group of several transactions that is whole or nothing (architecture § 5.2, F-DAT-18): what it wrote before it
// failed is taken back, nothing enters the history, and the gestures around it are left as they were.
import { describe, expect, it } from 'vitest';
import { harness } from '../../support/store';

describe('atomic group of gestures (R-APP-27)', () => {
  it('R-APP-27 takes back what it wrote when it throws or returns a refusal; without `atomic` it stays, in one entry', () => {
    const { store } = harness();
    const add = (name: string): void => { store.tx({ label: name }, (w) => { w.insert('project', { code: name, name }); }); };
    const names = (): unknown[] => store.table('project').all().map((rec) => rec.name);
    add('Kept');
    const refused = store.group({ label: 'Halfway' }, () => { add('A'); add('B'); return { ok: false }; }, { atomic: true });
    expect([refused, names(), store.exportHistory().undo.length]).toEqual([{ ok: false }, ['Kept'], 1]);
    expect(() => store.group({ label: 'Halfway' }, () => { add('A'); throw new Error('Broken'); }, { atomic: true })).toThrow('Broken');
    expect(names()).toEqual(['Kept']);
    // Inside another group: only its own part is taken back.
    store.group({ label: 'Outer' }, () => { add('C'); store.group({ label: 'Inner' }, () => { add('D'); return { ok: false }; }, { atomic: true }); });
    expect([names(), store.exportHistory().undo.map((entry) => entry.gesture.label)]).toEqual([['Kept', 'C'], ['Kept', 'Outer']]);
    store.group({ label: 'Not atomic' }, () => { add('E'); return { ok: false }; });
    expect([names(), store.exportHistory().undo.length]).toEqual([['Kept', 'C', 'E'], 3]);
  });
});
