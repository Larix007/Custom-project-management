// The state of a pivot view and the checks of its filters: the oracles of the
// Tracker (Tst_BudgetFilters: TestViewVocabulary, TestChecks, TestChangedMonth)
// and what a stored state reads as (R-BUD-71).
import { describe, expect, it } from 'vitest';
import {
  changedMonth, defaultPeriod, depthOf, isHiddenBy, isMultiLayout, layoutShows, layoutsOf, periodOf, readPivotState, resolveLayout, shiftPeriod, toggled,
  tryChoice, tryDetailedMonths, tryVersion, versionText, writePivotState, type PivotLayout,
} from '../../../src/domain/budget/pivot-state';
import type { MonthKey } from '../../../src/domain/util/dates';

const M = (year: number, month: number): MonthKey => `${year}-${String(month).padStart(2, '0')}` as MonthKey;
const FA = 'FORECAST + ACTUAL';
const TRACKER: PivotLayout[] = [
  { key: 'BASELINE', scenarios: ['BASELINE'] }, { key: 'FORECAST', scenarios: ['FORECAST'] }, { key: 'ACTUAL', scenarios: ['ACTUAL'] },
  { key: FA, scenarios: ['FORECAST', 'ACTUAL'] }, { key: 'ALL', scenarios: ['BASELINE', 'FORECAST', 'ACTUAL'] },
];

describe('the layouts of a pivot view (Dom_BudgetTree.ViewChoices, Dom_BudgetGrid.ResolveView)', () => {
  it('C-BUD-02 FORECAST + ACTUAL before ALL; read without spaces, with an underscore, in any case (TestViewVocabulary)', () => {
    expect(TRACKER[3]!.key).toBe(FA);
    expect(TRACKER[4]!.key).toBe('ALL');
    expect(resolveLayout(TRACKER, 'forecast+actual').key).toBe(FA);
    expect(resolveLayout(TRACKER, 'Forecast_Actual').key).toBe(FA);
    expect(resolveLayout(TRACKER, 'forecast').key).toBe('FORECAST');
    expect(isMultiLayout(resolveLayout(TRACKER, FA))).toBe(true);
    expect(isMultiLayout(resolveLayout(TRACKER, 'ALL'))).toBe(true);
    expect(isMultiLayout(resolveLayout(TRACKER, 'ACTUAL'))).toBe(false);
    expect(resolveLayout(TRACKER, FA).scenarios).toHaveLength(2);
    expect(resolveLayout(TRACKER, 'ALL').scenarios).toHaveLength(3);
    expect(resolveLayout(TRACKER, 'ACTUAL').scenarios).toHaveLength(1);
    expect(layoutShows(resolveLayout(TRACKER, FA), 'BASELINE')).toBe(false);
    expect(layoutShows(resolveLayout(TRACKER, FA), 'actual')).toBe(true);
  });

  it('C-BUD-02 an unreadable layout falls back to the default of the pack, then to the first', () => {
    expect(resolveLayout(TRACKER, 'nonsense', 'FORECAST').key).toBe('FORECAST');
    expect(resolveLayout(TRACKER, '', 'gone').key).toBe('BASELINE');
    expect(resolveLayout([], 'x').scenarios).toEqual([]);
  });

  it('C-BUD-02 a pack that declares no layout gets one per scenario, then all of them together', () => {
    expect(layoutsOf({}, ['PLAN', 'FORECAST', 'ACTUAL']).map((layout) => layout.key)).toEqual(['PLAN', 'FORECAST', 'ACTUAL', 'ALL']);
    expect(layoutsOf({}, ['ACTUAL']).map((layout) => layout.key)).toEqual(['ACTUAL']);
    expect(layoutsOf({ layouts: TRACKER }, ['X'])).toBe(TRACKER);
  });
});

describe('the checks of the filters (Dom_BudgetFilters)', () => {
  it('R-BUD-72 C-BUD-08 C-BUD-34 the version: blank = the active one, a whole number from 1 to 9999 (TestChecks)', () => {
    expect(tryVersion('', 9999)).toEqual({ ok: true, value: 0 });
    expect(tryVersion(' 3 ', 9999)).toEqual({ ok: true, value: 3 });
    expect(tryVersion('0', 9999)).toEqual({ ok: false, code: 'version' });
    expect(tryVersion('2.5', 9999).ok).toBe(false);
    expect(tryVersion('10000', 9999).ok).toBe(false);
    expect(tryVersion('v2', 9999).ok).toBe(false);
    expect(versionText(0)).toBe('');
    expect(versionText(4)).toBe('4');
  });

  it('R-BUD-72 C-BUD-05 the detailed months: blank = 12; 60 accepted and 61 refused under the ceiling of the Tracker window (TestChecks)', () => {
    expect(tryDetailedMonths('', 12, 60)).toEqual({ ok: true, value: 12 });
    expect(tryDetailedMonths('60', 12, 60)).toEqual({ ok: true, value: 60 });
    expect(tryDetailedMonths('61', 12, 60)).toEqual({ ok: false, code: 'detailed' });
    expect(tryDetailedMonths('0', 12, 60).ok).toBe(false);
    expect(tryDetailedMonths('abc', 12, 60).ok).toBe(false);
  });

  it('C-BUD-05 without a ceiling of the pack, any number of detailed months is taken (§ 8 bis A: no technical cap)', () => {
    expect(tryDetailedMonths('61')).toEqual({ ok: true, value: 61 });
    expect(tryDetailedMonths('240')).toEqual({ ok: true, value: 240 });
    expect(tryVersion('10000')).toEqual({ ok: true, value: 10000 });
  });

  it('R-BUD-72 C-BUD-01 the project chosen by its label "NUMBER - Name"; blank = none; unknown refused (TestChecks)', () => {
    expect(tryChoice('P-10 - Pump', ['P-1', 'P-10'])).toEqual({ ok: true, value: 'P-10' });
    expect(tryChoice('', ['P-1'])).toEqual({ ok: true, value: '' });
    expect(tryChoice('Other', ['P-1'])).toEqual({ ok: false, code: 'project' });
    expect(tryChoice('SEK', ['USD', 'EUR'], 'currency')).toEqual({ ok: false, code: 'currency' });
  });

  it('R-BUD-72 From / To: only another month than the one shown is written (TestChangedMonth)', () => {
    expect(changedMonth('2026-01', M(2026, 1))).toBeNull();
    expect(changedMonth('2026-01-20', M(2026, 1))).toBeNull();
    expect(changedMonth('', M(2026, 1))).toBeNull();
    expect(changedMonth('not a date', M(2026, 1))).toBeNull();
    expect(changedMonth('2026-03-15', M(2026, 1))).toBe(M(2026, 3));
  });
});

describe('the period and the state kept (Bmx_View.LoadState)', () => {
  it('R-BUD-71 C-BUD-04 the default period: January of the current year to December two years later', () => {
    expect(defaultPeriod(M(2026, 12))).toEqual({ from: M(2026, 1), to: M(2028, 12) });
    expect(defaultPeriod(M(2026, 5), 0)).toEqual({ from: M(2026, 1), to: M(2026, 12) });
    expect(periodOf({ from: null, to: null }, M(2026, 12))).toEqual({ from: M(2026, 1), to: M(2028, 12) });
    expect(periodOf({ from: M(2027, 3), to: null }, M(2026, 12))).toEqual({ from: M(2027, 3), to: M(2028, 12) });
  });

  it('R-BUD-71 a period upside down is read the right way round; the arrows slide both bounds', () => {
    expect(periodOf({ from: M(2028, 1), to: M(2026, 6) }, M(2026, 12))).toEqual({ from: M(2026, 6), to: M(2028, 1) });
    expect(shiftPeriod({ from: M(2026, 11), to: M(2027, 2) }, 3)).toEqual({ from: M(2027, 2), to: M(2027, 5) });
    expect(shiftPeriod({ from: M(2026, 1), to: M(2026, 12) }, -12)).toEqual({ from: M(2025, 1), to: M(2025, 12) });
  });

  const facts = { layouts: TRACKER, defaultLayout: 'FORECAST', levels: 4, filters: ['type'] };

  it('R-BUD-71 nothing stored: the defaults of the pack; whatever is stored never breaks the view', () => {
    expect(readPivotState(undefined, facts).layout).toBe('FORECAST');
    expect(readPivotState(undefined, facts, { layout: 'ALL', total: true, detailed: 6 })).toMatchObject({ layout: 'ALL', total: true, detailed: 6 });
    const read = readPivotState({ layout: 'GONE', depth: 9, from: 'x', to: 42, status: 'weird', filter: { type: ['CAPITAL', '', 3], other: ['A'] }, types: 'no', collapsed: ['a', 'a', 'b'], versions: { p1: '3', p2: 4 } }, facts);
    expect(read).toMatchObject({ layout: 'FORECAST', depth: 0, from: null, to: null, status: 'all', filter: { type: ['CAPITAL'] }, types: [], collapsed: ['a', 'b'], versions: { p1: '3' } });
  });

  it('R-BUD-71 only what differs from the defaults is kept, and it reads back the same', () => {
    const defaults = { layout: 'FORECAST', total: true };
    const state = { ...readPivotState(undefined, facts, defaults), layout: FA, from: M(2026, 3), filter: { type: ['CAPITAL'] }, versions: { p1: '2' } };
    const kept = writePivotState(state, defaults);
    expect(kept).toEqual({ layout: FA, from: M(2026, 3), filter: { type: ['CAPITAL'] }, versions: { p1: '2' } });
    expect(readPivotState(kept, facts, defaults)).toEqual(state);
    expect(writePivotState(readPivotState(undefined, facts, defaults), defaults)).toEqual({});
  });

  it('F-BUD-10 C-BUD-06 the depth shown: every level when none is chosen; a depth beyond the tree is every level', () => {
    expect(depthOf({ depth: 0 }, 4)).toBe(4);
    expect(depthOf({ depth: 2 }, 4)).toBe(2);
    expect(depthOf({ depth: 7 }, 4)).toBe(4);
  });

  it('F-BUD-10 a group folded hides what is under it; folding again shows it', () => {
    expect(isHiddenBy(new Set(['a']), ['a', 'b'])).toBe(true);
    expect(isHiddenBy(new Set(['c']), ['a', 'b'])).toBe(false);
    expect(toggled(['a'], 'b')).toEqual(['a', 'b']);
    expect(toggled(['a', 'b'], 'a')).toEqual(['b']);
  });
});
