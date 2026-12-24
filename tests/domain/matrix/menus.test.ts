// The menus of the matrix as data: the cases of Tst_Smx (TestHeaderMenuRows, TestHeaderActionEnabled) as oracles.
import { describe, expect, it } from 'vitest';
import { cellMenuRows, headerMenuRows, headerReason, openAction, type HeaderFacts } from '../../../src/domain/matrix/menus';

const header = (over: Partial<HeaderFacts>): HeaderFacts => ({ kind: 'type', isKey: false, hasStage: true, hiddenStages: [], rootSheet: false, rowKnown: false, rowHasItem: false, readOnly: false, ...over });
const ids = (facts: HeaderFacts): string => headerMenuRows(facts).map((row) => (row.group ? `|${row.action}` : row.action)).join(' ');

describe('menus of the matrix', () => {
  it('R-SMX-87, R-SMX-88 the entries of a header menu by kind of header', () => {
    expect(ids(header({ kind: 'fixed' }))).toBe('hideColumn chooseColumns |changeColor');
    expect(ids(header({ kind: 'fixed', isKey: true, hiddenStages: ['S02'] }))).toBe('chooseColumns |changeColor |showStage showAllStages');
    expect(ids(header({ kind: 'sub' }))).toBe('chooseColumns |addItem addSubItem changeStage |changeColor |hideStage');
    expect(ids(header({ kind: 'type', hiddenStages: ['S01', 'S03'] }))).toBe('chooseColumns |addItem addSubItem changeStage |changeColor |hideStage showStage showStage showAllStages');
    expect(headerMenuRows(header({ kind: 'total' }))).toEqual([]);
    expect(headerMenuRows(header({ hiddenStages: ['S01'] })).find((row) => row.action === 'showStage')).toMatchObject({ arg: 'S01', enabled: true });
  });

  it('R-SMX-88, R-SMX-89 what greys an entry: no row known, the row already has the item, no stage, read-only', () => {
    // Smx_HeaderMenu.AddTask: without a row kept there is no activity to hold the task - the same sentence as a row without it.
    expect(headerReason('addSubItem', header({}))).toBe('rowLacksItem');
    expect(headerReason('addSubItem', header({ rowKnown: true }))).toBe('rowLacksItem');
    expect(headerReason('addSubItem', header({ kind: 'sub', rowKnown: true, rowHasItem: true }))).toBeUndefined();
    // On the sheet of the lines the items are added for several lines: always; on the sheet of the roots, for a row without it.
    expect(headerReason('addItem', header({}))).toBeUndefined();
    expect(headerReason('addItem', header({ rootSheet: true }))).toBe('selectRow');
    expect(headerReason('addItem', header({ rootSheet: true, rowKnown: true, rowHasItem: true }))).toBe('rowHasItem');
    expect(headerReason('addItem', header({ rootSheet: true, rowKnown: true }))).toBeUndefined();
    expect(headerReason('changeColor', header({ hasStage: false }))).toBe('noStage');
    expect(headerReason('changeColor', header({ kind: 'fixed', hasStage: false }))).toBeUndefined();
    expect(headerReason('hideStage', header({ hasStage: false }))).toBe('noStage');
    expect(headerReason('changeColor', header({ readOnly: true }))).toBe('readOnly');
    expect(headerReason('hideStage', header({ readOnly: true }))).toBeUndefined();
    expect(headerReason('chooseColumns', header({ readOnly: true }))).toBeUndefined();
  });

  it('R-SMX-85, R-SMX-86 the entries of a cell menu: quick actions only when they can run; writes greyed in read-only', () => {
    const actions = (facts: Parameters<typeof cellMenuRows>[0]): string => cellMenuRows(facts).map((row) => `${row.action}${row.enabled ? '' : '!'}`).join(' ');
    expect(actions({ kind: 'item', hasItem: true, hasSubItem: false, readOnly: false })).toBe('openItem openLine delete massUpdate');
    expect(actions({ kind: 'item', hasItem: false, hasSubItem: false, readOnly: false })).toBe('createItem openLine delete massUpdate');
    expect(actions({ kind: 'item', hasItem: false, hasSubItem: false, readOnly: true })).toBe('openLine delete! massUpdate!');
    expect(actions({ kind: 'sub', hasItem: true, hasSubItem: false, readOnly: false })).toBe('addSubItem openItem openLine delete massUpdate');
    expect(actions({ kind: 'sub', hasItem: true, hasSubItem: true, readOnly: false })).toBe('openSubItem openItem openLine delete massUpdate');
    expect(actions({ kind: 'fixed', hasItem: false, hasSubItem: false, readOnly: false })).toBe('openLine delete massUpdate');
    expect(actions({ kind: 'total', hasItem: false, hasSubItem: false, readOnly: false })).toBe('openLine massUpdate');
    expect(cellMenuRows({ kind: 'fixed', hasItem: false, hasSubItem: false, readOnly: true }).find((row) => row.action === 'delete')).toMatchObject({ reason: 'readOnly' });
  });

  it('F-SCH-10, R-SMX-86 Close is offered on the cell of an open item only: not on a closed one, an empty cell, a sub-item cell, nor in read-only', () => {
    const actions = (facts: Parameters<typeof cellMenuRows>[0]): string => cellMenuRows(facts).map((row) => row.action).join(' ');
    const base = { hasItem: true, hasSubItem: false, readOnly: false };
    expect(actions({ ...base, kind: 'item', itemOpen: true })).toBe('openItem closeItem openLine delete massUpdate');
    expect(actions({ ...base, kind: 'item', itemOpen: false })).toBe('openItem openLine delete massUpdate');
    expect(actions({ ...base, kind: 'item', itemOpen: true, readOnly: true })).toBe('openItem openLine delete massUpdate');
    expect(actions({ ...base, kind: 'sub', itemOpen: true })).not.toContain('closeItem');
    expect(actions({ ...base, kind: 'item', hasItem: false })).not.toContain('closeItem');
  });

  it('R-SMX-90 double click: the form of what the cell holds, or the creation of what it lacks', () => {
    const facts = { hasItem: false, hasSubItem: false, readOnly: false };
    expect(openAction({ ...facts, kind: 'sub', hasItem: true, hasSubItem: true })).toBe('editSubItem');
    expect(openAction({ ...facts, kind: 'sub', hasItem: true })).toBe('addSubItem');
    expect(openAction({ ...facts, kind: 'sub', hasItem: true, readOnly: true })).toBe('readOnly');
    expect(openAction({ ...facts, kind: 'sub' })).toBe('needsItem');
    expect(openAction({ ...facts, kind: 'item', hasItem: true })).toBe('editItem');
    expect(openAction({ ...facts, kind: 'item' })).toBe('newItem');
    expect(openAction({ ...facts, kind: 'item', readOnly: true })).toBe('readOnly');
    expect(openAction({ ...facts, kind: 'total' })).toBe('totalNote');
    expect(openAction({ ...facts, kind: 'fixed' })).toBe('openLine');
  });
});
