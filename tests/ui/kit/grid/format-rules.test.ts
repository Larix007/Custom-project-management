// The conditional formats a user writes for a grid (architecture § 8 bis B and D; Tracker R-SMX-35 as data).
import { describe, expect, it } from 'vitest';
import {
  ANY_COLUMN, combineFormats, compileFormatRules, isRuleComplete, moveRule, readFormatRules, resolveBound, ruleTone, withoutRule, withRule, type FormatRule,
} from '../../../../src/ui/kit/grid/format-rules';
import type { GridColumn } from '../../../../src/ui/kit/grid/types';
import { EMPTY_VIEW, isDefaultView, sanitizeViewState } from '../../../../src/ui/kit/grid/view-state';

const late: FormatRule = { id: 'r1', columnId: 'due', op: 'lt', value: 'today', name: 'Late', background: '#ffcdce', color: '#9e0000' };
const soon: FormatRule = { id: 'r2', columnId: 'due', op: 'between', value: 'today', value2: 'today+14', name: 'Soon', background: '#ffffcc' };
const missing: FormatRule = { id: 'r3', columnId: ANY_COLUMN, op: 'equals', value: 'Missing', name: 'Missing', bold: true };

describe('conditional formats of the user', () => {
  it('R-SMX-35 the first rule satisfied gives the state: a date before today, then today to today+14, then a state word', () => {
    const test = compileFormatRules([late, soon, missing], '2026-03-10');
    expect(test('due', 'date', '2026-03-09', '2026-03-09')).toMatchObject({ tone: 'rule:late', label: 'Late', background: '#ffcdce', color: '#9e0000' });
    expect(test('due', 'date', '2026-03-10', '2026-03-10')?.tone).toBe('rule:soon');
    expect(test('due', 'date', '2026-03-24', '2026-03-24')?.tone).toBe('rule:soon');
    expect(test('due', 'date', '2026-03-25', '2026-03-25')).toBeUndefined();
    // A text operator reads what the cell shows, in any column.
    expect(test('other', 'text', 'Missing', 'Missing')).toMatchObject({ tone: 'rule:missing', bold: true });
    expect(test('due', 'date', '', null)).toBeUndefined();
  });

  it('reads "today" with an offset only when today is known, and ignores a rule without a value', () => {
    expect(resolveBound('today', '2026-03-10')).toBe('2026-03-10');
    expect(resolveBound(' Today - 7 ', '2026-03-10')).toBe('2026-03-03');
    expect(resolveBound('today+14', undefined)).toBe('today+14');
    expect(resolveBound('2026-01-01', '2026-03-10')).toBe('2026-01-01');
    const empty: FormatRule = { id: 'r9', columnId: ANY_COLUMN, op: 'contains', value: ' ', name: 'x' };
    expect(isRuleComplete(empty)).toBe(false);
    expect(compileFormatRules([empty])('a', 'text', 'anything', 'anything')).toBeUndefined();
    expect(compileFormatRules([{ id: 'b', columnId: 'a', op: 'blank', name: 'Empty' }])('a', 'text', '', null)?.tone).toBe('rule:empty');
    expect(compileFormatRules([{ id: 'n', columnId: 'a', op: 'gt', value: '10', name: '' }])('a', 'number', '12', 12)?.tone).toBe('rule:n');
    expect(ruleTone(late)).toBe('rule:late');
  });

  it('keeps the state of the hosting view and lets the colours of the user win', () => {
    const column = { id: 'due', title: 'Due', kind: 'date', value: (row: { due: string }) => row.due } as GridColumn<{ due: string }>;
    const text = (_column: GridColumn<{ due: string }>, row: { due: string }): string => row.due;
    const host = (): { tone: string; color: string } => ({ tone: 'late', color: '#111111' });
    expect(combineFormats(host, undefined, text)).toBe(host);
    const both = combineFormats(host, [late], text, '2026-03-10')!;
    expect(both({ due: '2026-03-01' }, column)).toEqual({ tone: 'late', color: '#9e0000', background: '#ffcdce', bold: undefined });
    expect(both({ due: '2026-04-01' }, column)).toEqual({ tone: 'late', color: '#111111' });
    expect(combineFormats(undefined, [late], text, '2026-03-10')!({ due: '2026-03-01' }, column)?.tone).toBe('rule:late');
  });

  it('edits the list: replace, add, remove, reorder', () => {
    expect(withRule([late], { ...late, name: 'Overdue' })).toEqual([{ ...late, name: 'Overdue' }]);
    expect(withRule([late], soon).map((rule) => rule.id)).toEqual(['r1', 'r2']);
    expect(withoutRule([late, soon], 'r1')).toEqual([soon]);
    expect(moveRule([late, soon, missing], 'r3', -1).map((rule) => rule.id)).toEqual(['r1', 'r3', 'r2']);
    expect(moveRule([late, soon], 'r1', -1).map((rule) => rule.id)).toEqual(['r1', 'r2']);
  });

  it('a saved view carries the rules and what the screen keeps with it; a rule of a column that is gone is dropped', () => {
    const raw = { ...EMPTY_VIEW, formats: [late, { ...soon, columnId: 'gone' }, missing, { id: '', op: 'x' }, late], extra: { matrix: { mode: 'Comments' } } };
    const { state } = sanitizeViewState(raw, ['due']);
    expect(state.formats).toEqual([late, missing]);
    expect(state.extra).toEqual({ matrix: { mode: 'Comments' } });
    expect(isDefaultView(state)).toBe(false);
    expect(sanitizeViewState({ ...EMPTY_VIEW, formats: [], extra: {} }, ['due']).state).toEqual(EMPTY_VIEW);
    expect(readFormatRules([{ ...late, background: 'red' }], () => true)[0]!.background).toBeUndefined();
  });
});
