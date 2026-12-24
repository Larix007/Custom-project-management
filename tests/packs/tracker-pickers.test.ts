// The lists of choices of the reference fields of the Tracker (Bud_Context, Bud_Orders,
// Bud_EntryForm): labels and filters come from the pack, the engine names no entity.
import { describe, expect, it } from 'vitest';
import { emptyRefLabel, pickerLabel, rankOf, refOptions, refTitle, UNKNOWN_RANK } from '../../src/domain/records/refs';
import { trackerFixture } from '../application/work/support';
import { workspaceLayout, withLayout } from '../../src/domain/config/form-layout';
import { formGroups } from '../../src/ui/kit/form/model';
import { field } from './tracker-helpers';

describe('the lists of choices of the Tracker', () => {
  it('R-BUD-98 a project and a supplier read "NUMBER - Name"', async () => {
    const f = await trackerFixture();
    const store = f.ws.store;
    const supplier = store.tx({ label: 'supplier' }, (w) => w.insert('supplier', { number: 'S-200', name: 'Acme' }).id);
    expect(pickerLabel(store, store.entityDef('project')!, f.project)).toBe('P-100 - Alpha');
    expect(pickerLabel(store, store.entityDef('supplier')!, store.table('supplier').get(supplier)!)).toBe('S-200 - Acme');
    const order = field('purchaseOrder', 'supplier');
    expect(refOptions(store, order).map((option) => option.label)).toContain('S-200 - Acme');
    // The number and the name are both typed to find it.
    expect(refOptions(store, order).find((option) => option.id === supplier)!.keys).toEqual(expect.arrayContaining(['S-200']));
  });

  it('R-BUD-98, C-BUD-55 only the active suppliers are offered; the one held stays named, marked "(inactive)"', async () => {
    const f = await trackerFixture();
    const store = f.ws.store;
    const ids = store.tx({ label: 'suppliers' }, (w) => ({
      active: w.insert('supplier', { number: 'S-1', name: 'Active one', status: 'Active' }).id,
      blank: w.insert('supplier', { number: 'S-2', name: 'No status' }).id,
      inactive: w.insert('supplier', { number: 'S-3', name: 'Old one', status: 'Inactive' }).id,
    }));
    const order = field('purchaseOrder', 'supplier');
    const offered = refOptions(store, order).map((option) => option.id);
    // C-BUD-55: "Active" or blank is active.
    expect(offered).toEqual(expect.arrayContaining([ids.active, ids.blank]));
    expect(offered).not.toContain(ids.inactive);
    expect(refTitle(store, 'supplier', ids.inactive, '(inactive)')).toBe('S-3 - Old one (inactive)');
    expect(refTitle(store, 'supplier', ids.active, '(inactive)')).toBe('S-1 - Active one');
    expect(refTitle(store, 'supplier', 'gone', '(inactive)')).toBe('gone');
  });

  it('R-BUD-98, C-BUD-56 a stage reads "NN - Stage Name", NN its rank by Sort Order; without stage "(no stage)"; an unknown one ranks 9999', async () => {
    const f = await trackerFixture();
    const store = f.ws.store;
    const def = store.entityDef('stage')!;
    const stages = store.table('stage').all().sort((a, b) => Number(a.sortOrder) - Number(b.sortOrder));
    expect(stages.length).toBeGreaterThan(2);
    expect(pickerLabel(store, def, stages[0]!)).toBe(`01 - ${String(stages[0]!.name)}`);
    expect(pickerLabel(store, def, stages[2]!)).toBe(`03 - ${String(stages[2]!.name)}`);
    const stageOfType = field('activityType', 'stage');
    expect(refOptions(store, stageOfType).map((option) => option.label).slice(0, 2)).toEqual([`01 - ${String(stages[0]!.name)}`, `02 - ${String(stages[1]!.name)}`]);
    expect(emptyRefLabel(stageOfType)).toBe('(no stage)');
    expect(emptyRefLabel(field('purchaseOrder', 'supplier'))).toBeUndefined();
    expect(rankOf(store, def, 'unknown')).toBe(UNKNOWN_RANK);
    expect(UNKNOWN_RANK).toBe(9999);
    // A stage moved first takes the rank 01: the rank follows the Sort Order, not the id.
    store.tx({ label: 'move' }, (w) => { w.update('stage', stages[2]!.id, { sortOrder: Number(stages[0]!.sortOrder) - 1 }); });
    expect(pickerLabel(store, def, store.table('stage').get(stages[2]!.id)!)).toBe(`01 - ${String(stages[2]!.name)}`);
  });
});

describe('the form of a project of the Tracker', () => {
  it('groups its fields in the three pages of frm_project: General, Finance, Comments & References', async () => {
    const f = await trackerFixture();
    const def = f.ws.config.pack().entities.find((entity) => entity.key === 'project')!;
    // What the record drawer does: the layout of the workspace, then the groups of the form.
    const arranged = withLayout(def, workspaceLayout(def));
    const groups = formGroups(arranged.def, 'edit', { hidden: arranged.hidden });
    expect(groups.map((group) => group.key)).toEqual(['General', 'Finance', 'Comments & References']);
    const shown = groups.flatMap((group) => group.fields.map(({ field }) => field.key));
    // Every column of tb_projects a user writes is on a page: 38 columns less the id and the marks of deletion.
    expect(shown).toHaveLength(34);
    expect(groups[0]!.fields.slice(0, 3).map(({ field }) => field.label)).toEqual(['Project Number', 'Project Name', 'Related project']);
    expect(groups[1]!.fields.map(({ field }) => field.key)).toEqual(expect.arrayContaining(['ioNumber', 'budgetCurrency', 'departmentNumber']));
    expect(groups[2]!.fields.map(({ field }) => field.key)).toEqual(['comments', 'eceComments']);
  });
});

describe('purchase orders: one form for the order and its lines', () => {
  it('F-BUD-39, F-BUD-40, F-BUD-41 the pack shows the lines under the form of their order (a record with a child grid); deleting the order takes its lines', async () => {
    const { entity } = await import('./tracker-helpers');
    const f = await trackerFixture();
    const store = f.ws.store;
    // F-BUD-40: the layout is data of the pack: the child list named is a list of the entity (its parent link), shown under the form.
    expect(entity('purchaseOrder').options?.detailList).toBe('poLine');
    const links = entity('poLine').parent;
    expect((Array.isArray(links) ? links : [links]).some((link) => link?.entity === 'purchaseOrder' && link.field === 'purchaseOrder')).toBe(true);
    // F-BUD-39: the list of the orders reads the project and the supplier by their numbers.
    const made = store.tx({ label: 'New Purchase Order' }, (w) => {
      const supplier = w.insert('supplier', { number: 'S-200', name: 'Acme' });
      const order = w.insert('purchaseOrder', { number: 'PO-1', project: f.project.id, supplier: supplier.id });
      return { order: order.id, first: w.insert('poLine', { purchaseOrder: order.id, transition: f.x1.id, amount: 10000 }).id };
    });
    store.tx({ label: 'New PO Line' }, (w) => { w.insert('poLine', { purchaseOrder: made.order, transition: f.x2.id, amount: 2500 }); });
    expect(store.table('poLine').find('purchaseOrder', made.order)).toHaveLength(2);
    expect(store.table('purchaseOrder').get(made.order)!.amount).toBe(12500);
    // F-BUD-41: deleting the order removes its lines with it, in one gesture that one undo brings back.
    store.tx({ label: 'Delete Purchase Order' }, (w) => { w.remove('purchaseOrder', made.order); });
    expect(store.table('purchaseOrder').get(made.order)).toBeUndefined();
    expect(store.table('poLine').find('purchaseOrder', made.order)).toHaveLength(0);
    store.undo();
    expect(store.table('poLine').find('purchaseOrder', made.order)).toHaveLength(2);
  });
});
