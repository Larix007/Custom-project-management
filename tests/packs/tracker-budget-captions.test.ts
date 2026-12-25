// C-BUD-58: the captions and messages of the Budget audited against the
// constants of the Tracker (Bmx_*, Bud_*, Dom_Budget*, Dom_Baseline*,
// Dom_GroupAdjust): the sentences the engine said in its own words are now
// those of the Tracker, as labels of the pack.
import { describe, expect, it } from 'vitest';
import { ADJUST_TEXTS } from '../../src/application/budget-adjust/texts';
import { VERSION_TEXTS } from '../../src/application/budget-versions/texts';
import { BUDGET_TEXTS } from '../../src/application/budget/texts';
import { createI18n } from '../../src/application/i18n/i18n';
import { trackerPack } from '../../src/packs/tracker';

const en = createI18n({ locale: 'en', labels: trackerPack.labels, extra: { en: { ...BUDGET_TEXTS.en, ...ADJUST_TEXTS.en, ...VERSION_TEXTS.en }, fr: { ...BUDGET_TEXTS.fr, ...ADJUST_TEXTS.fr, ...VERSION_TEXTS.fr } } });

describe('C-BUD-58: captions and messages of the Budget, word for word', () => {
  it('Bud_Orders.CheckOrders: the title, the answer when nothing is off, the fix proposed and its note', () => {
    expect(en.t('budget.order.check.title')).toBe('Check Purchase Orders');
    expect(en.t('budget.order.check.ok')).toBe('Every purchase order matches its lines.');
    expect(en.t('budget.order.check.fix', { count: 2 })).toBe('Set the amount of 2 order(s) to the sum of their lines?');
    expect(en.t('budget.order.check.fixed', { count: 2 })).toBe('2 order(s) corrected.');
  });

  it('Bud_EntryForm.DeleteLine: the title and the question of Delete Line...', () => {
    expect(en.t('budget.pivot.deleteLine.title')).toBe('Delete Budget Line');
    expect(en.t('budget.pivot.deleteLine.question', { count: 3, line: 'ACTUAL P/N PN1 / MANAGED / TOOLING' })).toBe('Delete all direct entries on this line?\n\nACTUAL P/N PN1 / MANAGED / TOOLING');
    expect(en.t('budget.pivot.menu.deleteLine')).toBe('Delete Line...');
    expect(en.t('budget.pivot.menu.editEntry')).toBe('Edit Month...');
  });

  it('Bmx_Menu, Bmx_Filters, Bmx_Text: the entries of the menu, the window of the filters and the lines of the paste report', () => {
    expect([en.t('budget.pivot.menu.openItem'), en.t('budget.pivot.menu.listCell'), en.t('budget.pivot.menu.corrections'), en.t('budget.pivot.menu.openLine'), en.t('budget.pivot.menu.openProject'), en.t('budget.pivot.menu.entries')])
      .toEqual(['Open Activity...', 'Activities of this cell...', 'Corrections of this Month...', 'Edit PN Level...', 'Edit Project...', 'Budget Entries...']);
    expect([en.t('budget.pivot.filters.title'), en.t('budget.pivot.filters.detailed'), en.t('budget.pivot.filters.version')]).toEqual(['Budget Filters', 'Detailed Months', 'Baseline Version']);
    expect(en.t('budget.pivot.report.locked', { count: 2 })).toBe('- 2 read-only (amount held at another level, a grouping or consolidation row, or the baseline of a version on display).');
    expect(en.t('budget.pivot.report.outside', { count: 1 })).toBe('- 1 outside the entry area (total row, or a column with no month).');
    expect(en.t('budget.pivot.report.underOrder', { count: 1 })).toBe('- 1 on a PN Level whose change was refused (open purchase orders).');
  });

  it('Dom_GroupAdjust, Dom_BudgetAdjust: the windows of the adjustments', () => {
    expect(en.t('adjust.GRP_TITLE', { month: 'Mar 2027' })).toBe('Adjust a Subtotal - Mar 2027');
    expect(en.t('adjust.ADJ_T1_TITLE', { month: 'Mar 2027' })).toBe('Forecast Total - Mar 2027');
    expect(en.t('adjust.ADJ_ONE_AT_A_TIME')).toBe('type one total of the FORECAST at a time (each one asks for its reason).');
  });

  it('Bud_Baseline: a revision that cannot be applied or discarded says so before its reason, as one that cannot start', () => {
    expect(en.t('versions.VER_START_FAILED', { reason: 'x' })).toBe('Could not start the revision.\n\nx');
    expect(en.t('versions.VER_APPLY_FAILED', { reason: 'x' })).toBe('Could not apply the revision.\n\nx');
    expect(en.t('versions.VER_DISCARD_FAILED', { reason: 'x' })).toBe('Could not discard the revision.\n\nx');
    expect(en.t('versions.VER_APPLIED', { version: 2 })).toBe('Baseline v2 approved. It is now read-only: start a revision to change it again.');
  });
});
