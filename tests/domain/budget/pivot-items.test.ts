// The filter of a pivot view by work item: the oracles of the Tracker
// (Tst_BudgetFilters: TestStatusChoice, TestTypeList, TestActivityFilter,
// TestTypeRows, TestActivityTexts, TestChosenTypes, TestTypesSettingChanged,
// TestWriteGuard, TestKeptActivityOfKey).
import { describe, expect, it } from 'vitest';
import {
  chosenTypes, filteredEntries, firstKept, hidesWrite, isItemFiltered, itemKept, keptItems, statusClass, statusKept, typeChoices, typeLabel, typeList, typesCaption,
  typesChanged, type ItemFact,
} from '../../../src/domain/budget/pivot-items';

describe('the filter by status of the work items (Dom_BudgetFilters)', () => {
  it('C-BUD-13 C-BUD-41 the classes of the statuses: open, in progress, blocked and blank are active (TestStatusChoice)', () => {
    expect(statusClass({ done: false, cancelled: false })).toBe('active');
    expect(statusClass({ done: true, cancelled: false })).toBe('done');
    expect(statusClass({ done: false, cancelled: true })).toBe('cancelled');
    expect(statusKept('all', 'cancelled')).toBe(true);
    expect(statusKept('active', 'active')).toBe(true);
    expect(statusKept('active', 'done')).toBe(false);
    expect(statusKept('cancelled', 'cancelled')).toBe(true);
    expect(statusKept('done', 'active')).toBe(false);
  });
});

describe('the filter by type of the work items (Dom_BudgetFilters)', () => {
  it('C-BUD-12 the list of codes: normalized, each once, the unknown ones dropped (TestTypeList)', () => {
    expect(typeList('design| Test |DESIGN'.split('|')).join('|')).toBe('DESIGN|TEST');
    expect(typeList('GONE|test'.split('|'), ['DESIGN', 'TEST']).join('|')).toBe('TEST');
    expect(typeList(['GONE'], ['DESIGN', 'TEST'])).toEqual([]);
    expect(typeList([''], ['DESIGN', 'TEST'])).toEqual([]);
    expect(typeList('design|TEST'.split('|'))).toEqual(['DESIGN', 'TEST']);
    expect(isItemFiltered([], 'all')).toBe(false);
    expect(isItemFiltered(['DESIGN'], 'all')).toBe(true);
    expect(isItemFiltered([], 'done')).toBe(true);
  });

  it('R-BUD-72 every type of the catalogue ticked is no filter, as none ticked (TestChosenTypes)', () => {
    const catalogue = ['DESIGN', 'TEST', 'AUDIT'];
    expect(chosenTypes('design|TEST'.split('|'), catalogue).join('|')).toBe('DESIGN|TEST');
    expect(chosenTypes('TEST|audit|DESIGN'.split('|'), catalogue)).toEqual([]);
    expect(chosenTypes([''], catalogue)).toEqual([]);
    expect(chosenTypes(['test'])).toEqual(['TEST']);
    expect(chosenTypes(['TEST'], [])).toEqual(['TEST']);
  });

  it('R-BUD-72 the same codes, order and spelling aside, change nothing (TestTypesSettingChanged)', () => {
    expect(typesChanged([], ['TOOL'])).toBe(true);
    expect(typesChanged([], [])).toBe(false);
    expect(typesChanged(['PAINT', 'TOOL'], ['tool', ' paint'])).toBe(false);
    expect(typesChanged(['PAINT'], ['TOOL', 'PAINT'])).toBe(true);
    expect(typesChanged(['PAINT', 'TOOL'], ['PAINT'])).toBe(true);
    expect(typesChanged(['DESIGN'], ['TEST'])).toBe(true);
  });

  it('R-BUD-72 the types of the window: by sort order, then by name; "Name (code)"; an inactive type said (TestTypeRows)', () => {
    const rows = typeChoices([
      { code: 'TST', name: 'Test', order: 2, active: true }, { code: 'dsg', name: 'Design', order: 1, active: true },
      { code: 'AUD', name: 'Audit', order: 2, active: false }, { code: 'X', name: '', order: '', active: true },
    ]);
    expect(rows[0]).toEqual({ code: 'DSG', label: 'Design (dsg)' });
    expect(rows[1]).toEqual({ code: 'AUD', label: 'Audit (AUD) - inactive' });
    expect(rows[2]!.code).toBe('TST');
    expect(rows[3]!.label).toBe('X');
    expect(typeChoices([])).toEqual([]);
    expect(typeLabel('DESIGN', 'Design', true)).toBe('Design');
  });

  it('R-BUD-75 C-BUD-33 the types of the line of filters: "all", the names, "4 of 12" beyond three (TestActivityTexts)', () => {
    expect(typesCaption([], 12)).toBe('all');
    expect(typesCaption(['Design', 'Test'], 12)).toBe('Design, Test');
    expect(typesCaption(['Design', 'Test', 'Audit', 'Build'], 12)).toBe('4 of 12');
  });
});

interface Entry { item: string; amount: number }
const itemOf = (entry: Entry): string => entry.item;

describe('the entries a filter by work item keeps (Dom_BudgetFilters.FilteredEntries)', () => {
  // a1: DESIGN, open; a2: TEST, cancelled. An entry without item, one of a PN Level, an adjustment, one of an item gone.
  const facts = new Map<string, ItemFact>([['a1', { type: 'design', status: 'active' }], ['a2', { type: 'TEST', status: 'cancelled' }]]);
  const entries: Entry[] = [
    { item: 'a1', amount: 10000 }, { item: 'a1', amount: 9000 }, { item: 'a2', amount: 4000 }, { item: '', amount: 700 }, { item: '', amount: 500 }, { item: '', amount: 300 }, { item: 'gone', amount: 100 },
  ];
  const kept = (types: string[], status: 'all' | 'active' | 'done' | 'cancelled'): readonly Entry[] => filteredEntries(entries, itemOf, keptItems(facts, types, status));

  it('R-BUD-73 no filter: the same entries; DESIGN: the entries of the item kept (TestActivityFilter)', () => {
    expect(kept([], 'all')).toBe(entries);
    expect(kept(['DESIGN'], 'all').map((entry) => entry.amount)).toEqual([10000, 9000]);
  });

  it('R-BUD-73 Cancelled: the cancelled item only; two types, Active: the open one; no completed item (TestActivityFilter)', () => {
    expect(kept([], 'cancelled').map((entry) => entry.amount)).toEqual([4000]);
    expect(kept(['DESIGN', 'TEST'], 'active')).toHaveLength(2);
    expect(kept(['DESIGN', 'TEST'], 'done')).toHaveLength(0);
  });

  it('R-BUD-73 under a filter, no entry without an item, nor of an item gone (TestActivityFilter)', () => {
    expect(kept([], 'active')).toHaveLength(2);
    expect(itemKept({ type: 'design', status: 'active' }, null, 'all')).toBe(true);
  });
});

describe('what can be written under a filter by work item (Dom_BudgetFilters.HidesWrite, FirstKeptFact)', () => {
  it('R-BUD-73 an amount on an item shown passes; on an item the filter hides, or above the items, it is refused (TestWriteGuard)', () => {
    const facts = new Map<string, ItemFact>([['a1', { type: 'DESIGN', status: 'active' }], ['a2', { type: 'DESIGN', status: 'cancelled' }]]);
    const guard = keptItems(facts, [], 'active');
    expect(hidesWrite(guard, 'a1')).toBe(false);
    expect(hidesWrite(guard, 'a2')).toBe(true);
    expect(hidesWrite(guard, '')).toBe(true);
    expect(hidesWrite(null, 'a2')).toBe(false);
    expect(hidesWrite(new Set(), 'a1')).toBe(true);
  });

  it('R-BUD-73 the line of a key shared by two items is that of the item the filter keeps (TestKeptActivityOfKey)', () => {
    const sameKey: ItemFact[] = [{ type: 'DESIGN', status: 'cancelled' }, { type: 'DESIGN', status: 'active' }];
    expect(firstKept(sameKey, [], 'active')).toBe(2);
    expect(firstKept(sameKey, [], 'cancelled')).toBe(1);
    expect(firstKept(sameKey, [], 'all')).toBe(1);
    expect(firstKept(sameKey, [], 'done')).toBe(0);
    expect(firstKept(null, null, 'active')).toBe(0);
  });
});
