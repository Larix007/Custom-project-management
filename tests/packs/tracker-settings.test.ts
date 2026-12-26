// The 50 settings of the Tracker one by one (inventory 02 § 3.1, schema/settings.yaml,
// Dat_Settings.bas): each key exists with its type, its default, its bounds and its
// choices, is edited by the generated settings form, and has the effect the Tracker gave it.
import { describe, expect, it } from 'vitest';
import { loadGanttSettings } from '../../src/application/gantt/settings';
import { initialMatrixState } from '../../src/application/matrix/context';
import { pivotDefaults } from '../../src/application/budget/pivot-model';
import { exportConfiguration, importConfiguration } from '../../src/application/config/config-file';
import { displayCurrency, setDefaultCurrency } from '../../src/application/budget/currencies';
import { periodStatus } from '../../src/application/budget/periods';
import { varianceContext } from '../../src/application/variance/context';
import { limitsOf, readFilters } from '../../src/application/variance/filters';
import { settingChoices } from '../../src/domain/model/preferences';
import type { PivotOptions } from '../../src/domain/budget/pivot-state';
import type { SettingDef } from '../../src/domain/model/schema';
import { isFlagged } from '../../src/domain/variance/alerts';
import { isPlainSetting } from '../../src/ui/kit/SettingsForm';
import { budgetFixture } from '../application/budget/support';
import { matrixFixture } from '../application/matrix/support';
import { varianceFixture } from '../application/variance/support';
import { pack, values } from './tracker-helpers';

const setting = (name: string): SettingDef => {
  const def = pack.settings.find((candidate) => candidate.key === `Tracker_${name}`);
  if (!def) throw new Error(`no setting Tracker_${name}`);
  return def;
};
const original = (name: string): unknown => (setting(name).options?.['tracker'] as { default: unknown }).default;
const pivot = (): PivotOptions => pack.views.find((view) => view.id === 'budget')!.options as unknown as PivotOptions;

describe('Tracker settings: the headings of their groups', () => {
  it('names every group of the settings page: no key is shown as a heading, in either language', () => {
    const groups = [...new Set(pack.settings.map((setting) => setting.group).filter((group) => group !== undefined))];
    expect(groups.length).toBeGreaterThan(5);
    expect(groups.filter((group) => pack.labels?.[`settings.group.${group}`] === undefined)).toEqual([]);
    expect(pack.labels?.['settings.group.gantt']).toBe('Gantt Chart');
  });
});

describe('Tracker settings: every key is typed, scoped and edited in the application', () => {
  it('F-DAT-12, R-DAT-32 a setting is a typed key-value pair written at once: read with its default, a value equal to the default is not stored', async () => {
    const fx = await matrixFixture();
    const { settings } = fx.ws;
    expect(settings.get('Tracker_GanttScale')).toBe('WEEKS');
    expect(settings.set('Tracker_GanttScale', 'MONTHS').ok).toBe(true);
    expect(settings.get('Tracker_GanttScale')).toBe('MONTHS');
    expect(settings.isStored('Tracker_GanttScale')).toBe(true);
    expect(settings.set('Tracker_GanttScale', 'WEEKS').ok).toBe(true);
    expect(settings.isStored('Tracker_GanttScale')).toBe(false);
    // Dat_Settings.SetValue: "A setting needs a key."
    expect(settings.set('  ', 1)).toMatchObject({ ok: false, refusal: { message: 'A setting needs a key.' } });
    // Out of its bounds: refused, never stored.
    expect(settings.set('Tracker_AgendaWeeks', 27).ok).toBe(false);
    expect(settings.isStored('Tracker_AgendaWeeks')).toBe(false);
    // Unlike the Tracker, the change is a gesture of the history.
    settings.set('Tracker_BudgetDetailedMonths', 24);
    fx.ws.store.undo();
    expect(settings.get('Tracker_BudgetDetailedMonths')).toBe(12);
  });

  it('every setting is offered by the generated form, in a named group; the technical state is not a choice of the user', () => {
    const technical = pack.settings.filter((def) => !isPlainSetting(def)).map((def) => def.key);
    // C-DAT-17, C-DAT-18: derived or written once by the application.
    expect(technical).toEqual(['Tracker_PredecessorsSeeded', 'Tracker_ScheduleToday']);
    for (const def of pack.settings) {
      expect(def.group, def.key).toBeTruthy();
      expect(def.label.length, def.key).toBeGreaterThan(3);
      if (def.kind === 'list' || def.kind === 'multilist') expect(values(def.list ?? '').length, def.key).toBeGreaterThan(1);
    }
    // Display preferences belong to each user, results to the workspace (inventory 02 § 5.3).
    expect(pack.settings.filter((def) => def.scope === 'workspace' && isPlainSetting(def)).map((def) => def.key)).toEqual([
      'Tracker_DefaultCurrency', 'Tracker_ActualsClosedThrough', 'Tracker_VarianceAlertAmount', 'Tracker_VarianceAlertPercent',
    ]);
    expect(settingChoices(setting('GanttScale')) ?? null).toBeNull();
  });

  it('C-DAT-01, C-DAT-19 DeveloperMode and Perf: two yes/no switches of the user, off by default', () => {
    for (const name of ['DeveloperMode', 'Perf']) {
      expect(setting(name)).toMatchObject({ kind: 'bool', scope: 'user', default: false, group: 'developer' });
    }
  });

  it('C-DAT-02 DocumentRoot: a text "ANCHOR|relative path", absent until it is configured', () => {
    expect(setting('DocumentRoot')).toMatchObject({ kind: 'text', scope: 'user', group: 'documents' });
    expect('default' in setting('DocumentRoot')).toBe(false);
    expect(original('DocumentRoot')).toBeNull();
    expect(setting('DocumentRoot').options?.['format']).toBe('ANCHOR|relative path');
  });

  it('C-DAT-51 Tracker_FormEngine is a removed key: the pack does not declare it and nothing reads it', () => {
    expect(pack.settings.some((def) => def.key === 'Tracker_FormEngine')).toBe(false);
    expect(pack.settings).toHaveLength(50);
  });
});

describe('Tracker settings: the Schedule', () => {
  it('C-DAT-03, C-DAT-20 fixed columns: codes joined by "|", empty = the delivered columns; a view starts from them', async () => {
    const fx = await matrixFixture();
    expect(setting('ScheduleFixedColumns')).toMatchObject({ kind: 'text', default: '', scope: 'user' });
    expect(setting('ProjectScheduleFixedColumns')).toMatchObject({ kind: 'text', default: '', scope: 'user' });
    expect(initialMatrixState(fx.context('line'))).toBeUndefined();
    fx.ws.settings.set('Tracker_ScheduleFixedColumns', 'PN|PART|PDESC');
    fx.ws.settings.set('Tracker_ProjectScheduleFixedColumns', 'PN|PNAME');
    expect(initialMatrixState(fx.context('line'))).toEqual({ layout: ['PN', 'PART', 'PDESC'] });
    expect(initialMatrixState(fx.context('project'))).toEqual({ layout: ['PN', 'PNAME'] });
  });

  it('C-DAT-04, C-DAT-05, C-DAT-06, C-DAT-07, C-DAT-08 family colours: #305496 (RGB 48,84,150 = 9851952) by default, one per family, Computed for the rest', async () => {
    const fx = await matrixFixture();
    for (const family of ['Project', 'Part', 'Transition', 'Supplier', 'Computed']) {
      expect(setting(`ScheduleColor_${family}`)).toMatchObject({ kind: 'color', default: '#305496', scope: 'user' });
      expect(original(`ScheduleColor_${family}`)).toBe(9851952);
    }
    // RGB(48, 84, 150) as the long Excel stores: red + 256 green + 65536 blue.
    expect(48 + 84 * 256 + 150 * 65536).toBe(9851952);
    const colour = (key: string): string | undefined => fx.context('line').options.families.find((family) => family.key === key)?.color;
    expect(colour('PROJECT')).toBe('#305496');
    fx.ws.settings.set('Tracker_ScheduleColor_Project', '#112233');
    fx.ws.settings.set('Tracker_ScheduleColor_Supplier', '#445566');
    fx.ws.settings.set('Tracker_ScheduleColor_Computed', '#778899');
    expect(colour('PROJECT')).toBe('#112233');
    expect(colour('PART')).toBe('#305496');
    // One Supplier colour for the current and the future supplier columns.
    expect([colour('ACTUAL_SUPPLIER'), colour('FUTURE_SUPPLIER')]).toEqual(['#445566', '#445566']);
    expect(colour('DERIVED')).toBe('#778899');
    // A colour equal to the default is not stored: the family follows the workspace again.
    fx.ws.settings.set('Tracker_ScheduleColor_Project', '#305496');
    expect(fx.ws.settings.isStored('Tracker_ScheduleColor_Project')).toBe(false);
    expect(colour('PROJECT')).toBe('#305496');
  });

  it('C-DAT-09, C-DAT-10, C-DAT-11, C-DAT-23, C-DAT-24 the modes: Comments > Lead Time > Forecast Cost > Next Deadline; Next Deadline never with Tasks', async () => {
    const fx = await matrixFixture();
    for (const name of ['ScheduleDeadlineMode', 'ScheduleCommentsMode', 'ScheduleTasksMode', 'ScheduleLeadTimeMode', 'ScheduleForecastCostMode']) {
      expect(setting(name)).toMatchObject({ kind: 'bool', default: false, scope: 'user', group: 'schedule' });
    }
    const on = (name: string, value = true) => fx.ws.settings.set(`Tracker_Schedule${name}`, value);
    const served = (): unknown => initialMatrixState(fx.context('line'));
    on('DeadlineMode');
    expect(served()).toEqual({ mode: 'deadline' });
    on('ForecastCostMode');
    expect(served()).toEqual({ mode: 'cost' });
    on('LeadTimeMode');
    expect(served()).toEqual({ mode: 'lead' });
    on('CommentsMode');
    expect(served()).toEqual({ mode: 'comments' });
    on('TasksMode');
    expect(served()).toEqual({ mode: 'comments', subItems: true });
    // Lead Time combines with the task columns; Next Deadline alone gives way to the dates when they are shown.
    on('CommentsMode', false);
    expect(served()).toEqual({ mode: 'lead', subItems: true });
    on('LeadTimeMode', false);
    on('ForecastCostMode', false);
    expect(served()).toEqual({ mode: 'dates', subItems: true });
  });

  it('C-DAT-21, C-DAT-22 hidden stages: Stage ids separated by ";", one list per sheet', async () => {
    const fx = await matrixFixture();
    expect(setting('ScheduleHiddenStages')).toMatchObject({ kind: 'text', default: '' });
    expect(setting('ScheduleHiddenStages').options).toMatchObject({ separator: ';', entity: 'stage' });
    expect(setting('ProjectScheduleHiddenStages').options).toMatchObject({ separator: ';', entity: 'stage' });
    fx.ws.settings.set('Tracker_ScheduleHiddenStages', 'S04; S05');
    fx.ws.settings.set('Tracker_ProjectScheduleHiddenStages', 'S01');
    expect(initialMatrixState(fx.context('line'))).toEqual({ hiddenStages: ['S04', 'S05'] });
    expect(initialMatrixState(fx.context('project'))).toEqual({ hiddenStages: ['S01'] });
  });

  it('C-DAT-25, C-DAT-26 the named view last applied: a View ID (VW-NN) of the sheet; empty or unknown = Standard', async () => {
    const fx = await matrixFixture();
    expect(setting('ScheduleView')).toMatchObject({ kind: 'text', default: '' });
    expect(setting('ProjectScheduleView').options).toMatchObject({ entity: 'scheduleView' });
    const viewId = fx.ws.store.tx({ label: 'view' }, (w) => w.insert('scheduleView', {
      sheet: 'PART', name: 'Costs', fixedColumns: 'PN|PART', mode: 'Comments + Tasks', hiddenStages: ['S01'],
    }).id);
    expect(viewId).toBe('VW-01');
    fx.ws.settings.set('Tracker_ScheduleView', 'VW-99');
    expect(initialMatrixState(fx.context('line'))).toBeUndefined();
    fx.ws.settings.set('Tracker_ScheduleView', viewId);
    expect(initialMatrixState(fx.context('line'))).toEqual({ layout: ['PN', 'PART'], hiddenStages: ['S01'], mode: 'Comments + Tasks' });
    // A view of the other sheet is not this sheet's.
    fx.ws.settings.set('Tracker_ProjectScheduleView', viewId);
    expect(initialMatrixState(fx.context('project'))).toBeUndefined();
  });
});

describe('Tracker settings: the Gantt', () => {
  it('C-DAT-12, C-DAT-13, C-DAT-14, C-DAT-15, C-DAT-16 scope, scale, closed activities, levels and critical path with their fallbacks', async () => {
    const fx = await matrixFixture();
    expect(setting('GanttScope')).toMatchObject({ kind: 'text', scope: 'user' });
    expect('default' in setting('GanttScope')).toBe(false);
    expect(setting('GanttScope').options?.['all']).toBe('*ALL*');
    expect(values('GANTT_SCALE')).toEqual(['WEEKS', 'MONTHS', 'QUARTERS', 'YEARS']);
    expect(setting('GanttScale')).toMatchObject({ kind: 'list', default: 'WEEKS', list: 'GANTT_SCALE' });
    expect(setting('GanttShowClosed')).toMatchObject({ kind: 'bool', default: false });
    expect(values('GANTT_LEVEL')).toEqual(['PROJECT', 'PART', 'ACTIVITY', 'STAGES', 'GATES', 'TASKS']);
    expect(setting('GanttLevels')).toMatchObject({ kind: 'multilist', default: ['PROJECT', 'PART', 'ACTIVITY'] });
    expect(original('GanttLevels')).toBe('PROJECT|PART|ACTIVITY');
    expect(values('GANTT_CRITICAL_PATH')).toEqual(['SHOWN', 'HIDDEN']);
    expect(setting('GanttCriticalPath')).toMatchObject({ kind: 'list', default: 'SHOWN' });

    const delivered = loadGanttSettings(fx.ws);
    expect(delivered).toMatchObject({ scale: 'week', showClosed: false, critical: true });
    expect(delivered.levels).toMatchObject({ root: true, line: true, item: true, stages: false, markers: false, subItems: false });
    fx.ws.settings.set('Tracker_GanttScale', 'QUARTERS');
    fx.ws.settings.set('Tracker_GanttShowClosed', true);
    fx.ws.settings.set('Tracker_GanttLevels', ['PROJECT', 'ACTIVITY', 'TASKS']);
    fx.ws.settings.set('Tracker_GanttCriticalPath', 'HIDDEN');
    fx.ws.settings.set('Tracker_GanttScope', '*ALL*');
    const chosen = loadGanttSettings(fx.ws);
    expect(chosen).toMatchObject({ scale: 'quarter', showClosed: true, critical: false, all: true });
    expect(chosen.levels).toMatchObject({ root: true, line: false, item: true, subItems: true });
  });

  it('C-DAT-27 GanttBaseline: pairs "project number=Baseline ID" joined by ";", none by default', () => {
    expect(setting('GanttBaseline')).toMatchObject({ kind: 'text', default: '', scope: 'user', group: 'gantt' });
    expect(setting('GanttBaseline').options).toMatchObject({ format: 'pairs', separator: ';' });
    expect((pack.features['planning'] as { gantt: { baselineSetting: string } }).gantt.baselineSetting).toBe('Tracker_GanttBaseline');
  });
});

describe('Tracker settings: currencies, Budget and Variance', () => {
  it('C-DAT-28 DefaultCurrency: USD, shared by the workspace; C-DAT-29 BudgetCurrency: the display currency of each project', async () => {
    const fx = await budgetFixture();
    expect(setting('DefaultCurrency')).toMatchObject({ kind: 'text', default: 'USD', scope: 'workspace', group: 'currencies' });
    expect(setting('BudgetCurrency')).toMatchObject({ kind: 'text', default: '', scope: 'user', forgetOnReset: true });
    expect(setting('BudgetCurrency').options).toMatchObject({ format: 'pairs', separator: ';' });
    // A project absent from the pairs is shown in its own Budget Currency, and typed.
    expect(displayCurrency(fx.services, fx.project.id)).toMatchObject({ project: 'USD', shown: 'USD', converted: false });
    fx.ws.store.tx({ label: 'rate' }, (w) => w.update('currency', 'CAD', { rate: '0.74' }));
    fx.ws.settings.set('Tracker_BudgetCurrency', 'P-100=CAD');
    // Another currency: amounts converted, the grid read-only.
    expect(displayCurrency(fx.services, fx.project.id)).toMatchObject({ project: 'USD', shown: 'CAD', converted: true });
  });

  it('C-DAT-settings, R-DAT-32 an enumerated setting takes one of its values only: a value of its list (in the spellings the list tolerates), a record it names', async () => {
    const fx = await budgetFixture();
    const { settings } = fx.ws;
    const listed = pack.settings.filter((def) => def.kind === 'list' || def.kind === 'multilist');
    expect(listed.length).toBeGreaterThan(5);
    const named = pack.settings.filter((def) => typeof def.options?.entity === 'string');
    expect(named.map((def) => def.key).sort()).toEqual([
      'Tracker_BudgetActivityTypes', 'Tracker_DefaultCurrency', 'Tracker_ProjectScheduleHiddenStages', 'Tracker_ProjectScheduleView', 'Tracker_ScheduleHiddenStages', 'Tracker_ScheduleView',
    ]);
    for (const def of [...listed, ...named]) {
      const before = settings.get(def.key);
      const refused = settings.set(def.key, def.kind === 'multilist' ? ['BANANA'] : 'BANANA');
      expect(refused.ok, def.key).toBe(false);
      expect(settings.get(def.key), def.key).toEqual(before);
    }
    expect(settings.set('Tracker_BudgetView', 'FORECAST_ACTUAL').ok).toBe(true);
    expect(settings.set('Tracker_GanttLevels', ['PROJECT', 'BANANA']).ok).toBe(false);
    expect(settings.set('Tracker_ScheduleHiddenStages', ' s01 ;S02').ok).toBe(true);
    expect(settings.get('Tracker_ScheduleHiddenStages')).toBe('S01;S02');
  });

  it('C-DAT-28, R-DAT-57 (Set_Currencies.MakeDefault) the default currency changes by Set as Default only: typed anywhere, a currency without its rebased rate is refused and nothing moves', async () => {
    const fx = await budgetFixture();
    const { settings, store } = fx.ws;
    expect(setting('DefaultCurrency').options).toMatchObject({ entity: 'currency', command: 'budget.currencies' });
    // Unknown, or known without a rate, or with a rate that was not recomputed: refused with where it is changed.
    expect(settings.set('Tracker_DefaultCurrency', 'CAD')).toMatchObject({ ok: false, refusal: { code: 'BUD_CUR_DEFAULT_BY_COMMAND' } });
    store.tx({ label: 'rate' }, (w) => w.update('currency', 'CAD', { rate: '0.74' }));
    const refused = settings.set('Tracker_DefaultCurrency', 'CAD');
    expect(refused.ok ? '' : refused.refusal.message).toContain('Set as Default');
    expect(settings.get('Tracker_DefaultCurrency')).toBe('USD');
    // The command rebases the rates and writes the setting, in one gesture.
    const before = store.undoStack().length;
    expect(setDefaultCurrency(fx.services, 'CAD').ok).toBe(true);
    expect(settings.get('Tracker_DefaultCurrency')).toBe('CAD');
    expect(store.table('currency').get('CAD')!.rate).toBe('1');
    expect(store.undoStack().length).toBe(before + 1);
    // A configuration file that names another default currency leaves it, and says why.
    const file = { store, config: fx.ws.config, lists: fx.ws.lists, settings, clock: fx.ws.clock };
    const text = exportConfiguration(file, 'x').text.replace('"Tracker_DefaultCurrency":"CAD"', '"Tracker_DefaultCurrency":"USD"').replace('"Tracker_DefaultCurrency": "CAD"', '"Tracker_DefaultCurrency": "USD"');
    const loaded = importConfiguration(file, text);
    expect(loaded.ok && loaded.value.refusedSettings.map((left) => left.label)).toEqual(['Default currency']);
    // "Restore the default" is a change of default currency like another.
    expect(settings.reset('Tracker_DefaultCurrency').ok).toBe(false);
    expect(settings.get('Tracker_DefaultCurrency')).toBe('CAD');
  });

  it('C-DAT-30 BudgetProject: the project number the Budget and the Variance were left on; none by default', () => {
    expect(setting('BudgetProject')).toMatchObject({ kind: 'text', default: '', scope: 'user', forgetOnReset: true });
    expect((pack.features['variance'] as { filters: { projectSetting: string } }).filters.projectSetting).toBe('Tracker_BudgetProject');
  });

  it('C-DAT-31, C-DAT-33, C-DAT-34, C-DAT-35, C-DAT-36, C-DAT-37, C-DAT-38, C-DAT-39, C-DAT-40, C-DAT-41, C-DAT-42 the filters of the Budget open as the settings say', async () => {
    const fx = await budgetFixture();
    expect(values('BUDGET_VIEW')).toEqual(['BASELINE', 'FORECAST', 'ACTUAL', 'FORECAST + ACTUAL', 'ALL']);
    expect(setting('BudgetView')).toMatchObject({ kind: 'list', default: 'FORECAST' });
    expect(setting('BudgetFrom').kind).toBe('month');
    expect(setting('BudgetTo').kind).toBe('month');
    expect('default' in setting('BudgetFrom') || 'default' in setting('BudgetTo')).toBe(false);
    expect(setting('BudgetTypeFilter')).toMatchObject({ kind: 'list', default: 'ALL' });
    expect(values('BUDGET_TYPE_FILTER')).toEqual(['ALL', 'MANAGED', 'CAPITAL']);
    expect(setting('BudgetDetailedMonths')).toMatchObject({ kind: 'integer', default: 12, min: 1, max: 120 });
    expect(values('BUDGET_LEVEL')).toEqual(['PN_LEVEL', 'BUDGET_TYPE', 'CATEGORY', 'ACTIVITY']);
    expect(setting('BudgetLevel')).toMatchObject({ kind: 'list', default: 'ACTIVITY' });
    expect(values('BUDGET_PAST_MONTHS')).toEqual(['By Month', 'By Year']);
    expect(setting('BudgetPastMonths').default).toBe('By Month');
    expect(setting('BudgetProjectTotal')).toMatchObject({ kind: 'bool', default: false });
    expect(setting('BudgetGroupTotals')).toMatchObject({ kind: 'bool', default: false });
    expect(setting('BudgetActivityTypes')).toMatchObject({ kind: 'text', default: '' });
    expect(setting('BudgetActivityTypes').options).toMatchObject({ separator: '|', entity: 'activityType' });
    expect(values('ACTIVITY_STATUS_FILTER')).toEqual(['All', 'Active', 'Completed', 'Cancelled']);
    expect(setting('BudgetActivityStatus').default).toBe('All');

    // Delivered: nothing is forced but the defaults themselves (FORECAST, every level, 12 detailed months).
    expect(pivotDefaults(fx.ctx(), pivot())).toEqual({ layout: 'FORECAST', detailed: 12, depth: 4 });
    const set = (name: string, value: unknown) => expect(fx.ws.settings.set(`Tracker_Budget${name}`, value), name).toMatchObject({ ok: true });
    set('View', 'FORECAST + ACTUAL');
    set('From', '2026-03');
    set('To', '2027-06');
    set('TypeFilter', 'CAPITAL');
    set('DetailedMonths', 6);
    set('Level', 'BUDGET_TYPE');
    set('PastMonths', 'By Year');
    set('ProjectTotal', true);
    set('GroupTotals', true);
    set('ActivityTypes', 'DEV_PPAP|DEV_NRE');
    set('ActivityStatus', 'Completed');
    expect(pivotDefaults(fx.ctx(), pivot())).toEqual({
      layout: 'FORECAST + ACTUAL', from: '2026-03', to: '2027-06', detailed: 6, depth: 2, pastByYear: true, total: true, groups: true,
      filter: { type: ['CAPITAL'] }, status: 'done', types: ['DEV_PPAP', 'DEV_NRE'],
    });
    // Out of 1 to 120: refused at the entry (the Tracker read 12).
    expect(fx.ws.settings.set('Tracker_BudgetDetailedMonths', 121).ok).toBe(false);
    expect(fx.ws.settings.set('Tracker_BudgetDetailedMonths', 0).ok).toBe(false);
  });

  it('C-DAT-32 BudgetBaselineVersion: a number, absent = the active version; shared by the Budget and the Variance', async () => {
    const fx = await varianceFixture();
    expect(setting('BudgetBaselineVersion')).toMatchObject({ kind: 'integer', min: 0, scope: 'user', forgetOnReset: true });
    expect('default' in setting('BudgetBaselineVersion')).toBe(false);
    expect(readFilters(varianceContext(fx.services)!).version).toBe(0);
    fx.ws.settings.set('Tracker_BudgetBaselineVersion', 3);
    expect(readFilters(varianceContext(fx.services)!).version).toBe(3);
  });

  it('C-DAT-43, C-DAT-44 VarianceProjectTotal off by default; VarianceStatusMonth a month, absent = the last complete month', async () => {
    const fx = await varianceFixture();
    expect(setting('VarianceProjectTotal')).toMatchObject({ kind: 'bool', default: false, group: 'variance' });
    expect(setting('VarianceStatusMonth')).toMatchObject({ kind: 'month', forgetOnReset: true });
    expect(readFilters(varianceContext(fx.services)!)).toMatchObject({ showTotal: false, statusMonth: null });
    fx.ws.settings.set('Tracker_VarianceProjectTotal', true);
    fx.ws.settings.set('Tracker_VarianceStatusMonth', '2026-09');
    expect(readFilters(varianceContext(fx.services)!)).toMatchObject({ showTotal: true, statusMonth: '2026-09' });
  });

  it('C-DAT-48 ActualsClosedThrough: absent = closed through the month before last; the later of the setting and that month is in force', async () => {
    const fx = await budgetFixture('2026-12-10');
    expect(setting('ActualsClosedThrough')).toMatchObject({ kind: 'month', scope: 'workspace', group: 'budget' });
    expect('default' in setting('ActualsClosedThrough')).toBe(false);
    expect(periodStatus(fx.services)).toMatchObject({ current: '2026-12', closedThrough: '2026-10', toClose: '2026-11', toReopen: null });
    // The help of the field says what the application computes (settings.yaml, V-269).
    expect(setting('ActualsClosedThrough').help).toMatch(/empty = closed through the month before last/);
    fx.ws.settings.set('Tracker_ActualsClosedThrough', '2026-11');
    expect(periodStatus(fx.services)).toMatchObject({ closedThrough: '2026-11', toClose: null, toReopen: '2026-11' });
    // A stored month older than the floor does not reopen anything.
    fx.ws.settings.set('Tracker_ActualsClosedThrough', '2026-03');
    expect(periodStatus(fx.services)?.closedThrough).toBe('2026-10');
  });

  it('C-DAT-49, C-DAT-50 alert thresholds: 30000 and 10 %, strictly above; 0 turns a criterion off; a forecast of 0 is judged on the amount alone', async () => {
    const fx = await varianceFixture();
    expect(setting('VarianceAlertAmount')).toMatchObject({ kind: 'money', default: 3000000, min: 0, scope: 'workspace' });
    expect(original('VarianceAlertAmount')).toBe(30000);
    expect(setting('VarianceAlertPercent')).toMatchObject({ kind: 'percent', default: 10, min: 0, scope: 'workspace' });
    const limits = limitsOf(varianceContext(fx.services)!);
    // |forecast - actual| = 30,000.00 exactly (3 %): not above the amount; 10 % exactly: not above the percent.
    expect(isFlagged(100000000, 97000000, limits)).toBe(false);
    expect(isFlagged(100000001, 96999900, limits)).toBe(true);
    expect(isFlagged(100000, 89900, limits)).toBe(true);
    expect(isFlagged(100000, 90000, limits)).toBe(false);
    // A forecast of 0: the amount alone decides.
    expect(isFlagged(0, 3000000, limits)).toBe(false);
    expect(isFlagged(0, 3000001, limits)).toBe(true);
    // A negative value is refused at the entry (the Tracker read the default instead).
    expect(fx.ws.settings.set('Tracker_VarianceAlertAmount', -1).ok).toBe(false);
    fx.ws.settings.set('Tracker_VarianceAlertPercent', 50);
    expect(isFlagged(100000, 60000, limitsOf(varianceContext(fx.services)!))).toBe(false);
  });
});
