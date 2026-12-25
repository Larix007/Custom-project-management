// The line of filters and the notice of the Budget as the Tracker words them: the closed month IN FORCE
// on the views that show ACTUAL rows (Dom_BudgetPeriod.ClosedPartText, ShowsActual; Bud_Period.FilterPartText;
// Bud_Corrections), and how the FORECAST total is typed (Bmx_View.NoticeLine, Bmx_Text.TotalHiddenHint).
import { beforeEach, describe, expect, it } from 'vitest';
import { adjustExtension, type AdjustHost } from '../../../src/application/budget-adjust/cells';
import { chooseDisplayCurrency, setRate } from '../../../src/application/budget/currencies';
import { registerCellExtension } from '../../../src/application/budget/extensions';
import { reasonPrompt } from '../../../src/application/budget/pivot-edit';
import { buildPivot, type PivotModel } from '../../../src/application/budget/pivot-model';
import { filterLines, pivotNotice } from '../../../src/application/budget/pivot-summary';
import { noticeGroups } from '../../../src/domain/budget/pivot-text';
import type { PivotOptions } from '../../../src/domain/budget/pivot-state';
import { trackerPack } from '../../../src/packs/tracker';
import { budgetFixture, genericBudget, M, type BudgetFixture } from './support';

const OPTIONS = trackerPack.views.find((view) => view.id === 'budget')!.options as PivotOptions;
const HINT = 'Type a month of the FORECAST total to set it: an ADJUSTMENT line holds the difference; a yellow month is off the total typed.';
const HIDDEN = 'The project total is hidden: tick Show the project total in Budget Filters... to show it.';
const HIDDEN_TYPED = 'The project total is hidden: tick Show the project total in Budget Filters... to show it (the FORECAST total is typed there).';
let f: BudgetFixture;
const pivot = (raw: Record<string, unknown> = {}): PivotModel => buildPivot(f.services, OPTIONS, raw, f.project.id)!;

beforeEach(async () => {
  // Today is 10 Dec 2026: without a stored month the actuals are closed through Oct 2026 (the current month - 2).
  f = await budgetFixture();
});

describe('"Actuals closed through" names the month in force - R-BUD-75, R-BUD-25 (Tst_BudgetPeriod)', () => {
  it('R-BUD-75 the line of filters names the month in force on ACTUAL, FORECAST + ACTUAL and ALL, never on FORECAST or BASELINE (ShowsActual)', () => {
    for (const layout of ['ACTUAL', 'FORECAST + ACTUAL', 'ALL']) {
      expect(pivot({ layout }).closedThrough, layout).toBe(M(2026, 10));
      expect(filterLines(f.services, pivot({ layout }))[0].endsWith('  |  Actuals closed through: Oct 2026'), layout).toBe(true);
    }
    for (const layout of ['FORECAST', 'BASELINE']) {
      expect(pivot({ layout }).closedThrough, layout).toBeNull();
      expect(filterLines(f.services, pivot({ layout })).join(' '), layout).not.toContain('Actuals closed');
    }
  });

  it('R-BUD-75 a stored month older than the floor, or one to come, is not the month named (TestSettingInForce: "the line names a real month")', () => {
    f.ws.settings.set('Tracker_ActualsClosedThrough', M(2026, 8));
    expect(filterLines(f.services, pivot({ layout: 'ACTUAL' }))[0]).toContain('Actuals closed through: Oct 2026');
    f.ws.settings.set('Tracker_ActualsClosedThrough', M(2027, 2));
    expect(filterLines(f.services, pivot({ layout: 'ACTUAL' }))[0]).toContain('Actuals closed through: Nov 2026');
    f.ws.settings.set('Tracker_ActualsClosedThrough', M(2026, 11));
    expect(filterLines(f.services, pivot({ layout: 'ALL' }))[0]).toContain('Actuals closed through: Nov 2026');
  });

  it('R-BUD-25 the window that asks the reason of a correction names the month in force, stored or not (Bud_Corrections)', () => {
    expect(reasonPrompt(f.services, [M(2026, 10)], [{ old: 9000, next: 9500 }])).toContain('(Actuals closed through: Oct 2026)');
    f.ws.settings.set('Tracker_ActualsClosedThrough', M(2027, 2));
    expect(reasonPrompt(f.services, [M(2026, 11)], [{ old: 9000, next: 9500 }])).toContain('(Actuals closed through: Nov 2026)');
  });
});

describe('the notice says how the FORECAST total is typed - R-BUD-75, F-BUD-06 (Bmx_View.NoticeLine, Tst_BudgetFilters.TestTotalHiddenHint)', () => {
  const host: AdjustHost = { ask: () => undefined, edit: () => undefined, inform: () => undefined, note: () => undefined };

  it('R-BUD-75 the rule: the hint where the total is typed and shown; hidden, the typing is promised only where it would work', () => {
    const facts = { hasProject: true, currency: 'USD', shows: { computed: true, snapshot: false, typed: false }, multi: false, version: '', itemFiltered: false, status: 'all' as const, noRate: '' };
    const keys = (more: { totalHidden: boolean; totalTyped?: boolean }) => noticeGroups({ ...facts, ...more }).flat().map((part) => part.key).filter((key) => key.includes('total'));
    expect(keys({ totalHidden: false, totalTyped: true })).toEqual(['budget.pivot.notice.totalTyped']);
    expect(keys({ totalHidden: true, totalTyped: true })).toEqual(['budget.pivot.notice.totalHiddenTyped']);
    expect(keys({ totalHidden: true, totalTyped: false })).toEqual(['budget.pivot.notice.totalHidden']);
    expect(keys({ totalHidden: false })).toEqual([]);
  });

  it('F-BUD-06 on FORECAST, FORECAST + ACTUAL and ALL with the total shown: the hint of the Tracker; hidden: "(the FORECAST total is typed there)"', () => {
    registerCellExtension(f.ws.store, adjustExtension(host));
    for (const layout of ['FORECAST', 'FORECAST + ACTUAL', 'ALL']) {
      const shown = pivotNotice(f.services, pivot({ layout, total: true }));
      expect(shown, layout).toContain(HINT);
      expect(shown, layout).not.toContain('The project total is hidden');
      const hidden = pivotNotice(f.services, pivot({ layout, total: false }));
      expect(hidden, layout).toContain(HIDDEN_TYPED);
      expect(hidden, layout).not.toContain(HINT);
    }
  });

  it('R-BUD-75 nothing is promised where the total takes no typing: ACTUAL or BASELINE, a filter by activity, a converted Budget', () => {
    registerCellExtension(f.ws.store, adjustExtension(host));
    for (const raw of [{ layout: 'ACTUAL' }, { layout: 'BASELINE' }, { layout: 'FORECAST', status: 'active' }]) {
      expect(pivotNotice(f.services, pivot({ ...raw, total: true })), JSON.stringify(raw)).not.toContain(HINT);
      const hidden = pivotNotice(f.services, pivot({ ...raw, total: false }));
      expect(hidden, JSON.stringify(raw)).toContain(HIDDEN);
      expect(hidden, JSON.stringify(raw)).not.toContain('typed there');
    }
    setRate(f.services, 'CAD', '0.8');
    expect(chooseDisplayCurrency(f.services, f.project.id, 'CAD').ok).toBe(true);
    expect(pivotNotice(f.services, pivot({ layout: 'FORECAST', total: true }))).not.toContain(HINT);
    expect(pivotNotice(f.services, pivot({ layout: 'FORECAST', total: false }))).not.toContain('typed there');
  });

  it('without the feature that types totals, the notice stays the plain one', () => {
    expect(pivotNotice(f.services, pivot({ layout: 'FORECAST', total: true }))).not.toContain(HINT);
    expect(pivotNotice(f.services, pivot({ layout: 'FORECAST', total: false }))).toContain(HIDDEN);
  });
});

describe('the Budget of a pack in French speaks French - I18N (architecture: engine texts in fr and en)', () => {
  it('the layouts carry the names of the scenarios, the months their French names: buttons, headers, period, closed month', async () => {
    const g = await genericBudget();
    const view = g.ws.config.pack().views.find((held) => held.kind === 'pivot')!;
    const project = g.ws.store.tx({ label: 'fixture' }, (w) => w.insert('project', { name: 'Atlas', code: 'ATLAS' }).id);
    const model = buildPivot(g.services, view.options as PivotOptions, {}, project)!;
    // The keys stay the stored codes; what is shown is the name of the scenario in its list.
    expect(model.layouts.map((layout) => [layout.key, layout.label])).toEqual([['PLAN', 'Plan'], ['FORECAST', 'Prévision'], ['ACTUAL', 'Réel'], ['ALL', g.ws.i18n.t('budget.pivot.layout.all')]]);
    expect(model.headers.filter((header) => /\d{4}$/.test(header)).slice(0, 3)).toEqual(['janv. 2026', 'févr. 2026', 'mars 2026']);
    expect(model.headers.join(' ')).not.toMatch(/\b(Jan|Feb|Apr|Aug|Dec) 20\d\d/);
    const lines = filterLines(g.services, model);
    expect(lines[0]).toContain('Réel');
    expect(lines[0]).not.toContain('ACTUAL');
    expect(lines[0]).toContain('oct. 2026');
    expect(lines[1]).toContain('janv. 2026');
    expect(lines[1]).toContain('déc. 2027');
    expect(lines.join(' ')).not.toMatch(/\b(Jan|Dec|Oct) 20\d\d/);
  });
});
