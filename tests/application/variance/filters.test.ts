// The filters of the report, the events beside its months, and the same
// engine on the generic pack. Oracles: Var_Filters.bas (ChooseFilters,
// StoreAll), tests/Tst_VarianceAlert.bas (TestTexts, TestEventsOfMonth),
// tests/Tst_EarnedValue.bas (the status month as typed).
import { beforeEach, describe, expect, it } from 'vitest';
import { refusalText } from '../../../src/application/i18n/i18n';
import { varianceContext } from '../../../src/application/variance/context';
import { commentPreset, commentProblem, eventsOf, monthEvents, monthNote } from '../../../src/application/variance/events';
import { checkFilters, FILTERS_COMMAND, limitsOf, readFilters, saveFilters, typedFilters } from '../../../src/application/variance/filters';
import { planningOptions } from '../../../src/application/planning/context';
import { hasVersions } from '../../../src/application/variance/reader';
import { progressFields, updateVarianceOptions } from '../../../src/application/variance/options';
import { varianceReport } from '../../../src/application/variance/report';
import { cellText } from '../../../src/domain/variance/report';
import { readVarianceOptions } from '../../../src/domain/variance/options';
import { genericBudget } from '../budget/support';
import { varianceFixture, type VarianceFixture } from './support';

let f: VarianceFixture;
beforeEach(async () => { f = await varianceFixture(); });
const ctx = () => varianceContext(f.services)!;

describe('the filters (F-VAR-03, R-VAR-43)', () => {
  it('C-VAR-02..04 the filters read from the settings the pack names; nothing chosen: the active version, no total, the last full month', () => {
    expect(readFilters(ctx())).toEqual({ version: 0, showTotal: false, statusMonth: null });
    expect(typedFilters(readFilters(ctx()))).toEqual({ version: '', showTotal: false, statusMonth: '' });
  });

  it('F-VAR-03, R-VAR-43 several filters changed in the window are ONE gesture of the history; only what differs is written', () => {
    const before = typedFilters(readFilters(ctx()));
    const checked = checkFilters(ctx(), { version: '2', showTotal: true, statusMonth: '2026/9' }, before);
    expect(checked.ok && checked.value).toEqual({ version: 2, showTotal: true, statusMonth: '2026-09' });
    const depth = f.ws.store.undoStack().length;
    expect(saveFilters(ctx(), { version: 2, showTotal: true, statusMonth: '2026-09' })).toEqual({ ok: true, value: 3 });
    expect(f.ws.store.undoStack().length).toBe(depth + 1);
    expect(f.ws.store.undoStack().at(-1)).toMatchObject({ label: 'Variance Filters', command: FILTERS_COMMAND });
    expect(readFilters(ctx())).toEqual({ version: 2, showTotal: true, statusMonth: '2026-09' });
    // R-VAR-43: the baseline version is the one of the Budget: the same setting.
    expect(f.ws.settings.get('Tracker_BudgetBaselineVersion')).toBe(2);
    // Nothing changed: nothing written, no gesture.
    expect(saveFilters(ctx(), readFilters(ctx()))).toEqual({ ok: true, value: 0 });
    expect(f.ws.store.undoStack().length).toBe(depth + 1);
    // One undo brings the three back.
    f.ws.store.undo();
    expect(readFilters(ctx())).toEqual({ version: 0, showTotal: false, statusMonth: null });
  });

  it('R-VAR-01, R-VAR-43 the version is empty or a whole number from 1 to 9999; a field left as it was is not checked again', () => {
    const before = { version: '', showTotal: false, statusMonth: '' };
    for (const version of ['0', 'v2', '1.5', '-1', '10000']) {
      const refused = checkFilters(ctx(), { ...before, version }, before);
      expect(refused.ok ? '' : refused.refusal.code, version).toBe('VAR_VERSION');
    }
    expect(checkFilters(ctx(), { ...before, version: ' 12 ' }, before)).toMatchObject({ ok: true, value: { version: 12 } });
    expect(checkFilters(ctx(), { ...before, version: '9999' }, before)).toMatchObject({ ok: true, value: { version: 9999 } });
    const refused = checkFilters(ctx(), { ...before, version: 'v2' }, before);
    expect(refused.ok ? '' : refused.refusal.message).toBe('Baseline Version: leave it empty for the active version, or type a version number from 1 to 9999.');
    // What was already shown when the window opened is kept as it is.
    expect(checkFilters(ctx(), { version: 'v2', showTotal: true, statusMonth: 'soon' }, { version: 'v2', showTotal: false, statusMonth: 'soon' })).toMatchObject({ ok: true, value: { showTotal: true } });
  });

  it('R-VAR-26, C-VAR-41 the status month reads as yyyy-mm, yyyy/m or any date; anything else is refused with the words of the original', () => {
    const before = { version: '', showTotal: false, statusMonth: '' };
    const month = (typed: string) => checkFilters(ctx(), { ...before, statusMonth: typed }, before);
    expect(month('2026-11')).toMatchObject({ ok: true, value: { statusMonth: '2026-11' } });
    expect(month('2026/3')).toMatchObject({ ok: true, value: { statusMonth: '2026-03' } });
    expect(month('2026-11-17')).toMatchObject({ ok: true, value: { statusMonth: '2026-11' } });
    const refused = month('2026-13');
    expect(refused.ok ? '' : refused.refusal.message).toBe('Status Month: type a month as yyyy-mm (2026-11), or leave it empty for the last full month.');
    expect(month('1899-12').ok).toBe(false);
    expect(month('soon').ok).toBe(false);
  });

  it('R-VAR-41, C-VAR-05, C-VAR-06 the thresholds as delivered: 30,000.00 or 10 %; a setting at 0 is off', () => {
    expect(limitsOf(ctx())).toEqual({ amount: 3000000, percent: 100000000000n });
    expect(f.ws.settings.set('Tracker_VarianceAlertAmount', 0).ok).toBe(true);
    expect(limitsOf(ctx()).amount).toBe(0);
    // The thresholds are never negative: the setting refuses it.
    expect(f.ws.settings.set('Tracker_VarianceAlertPercent', -5).ok).toBe(false);
  });
});

describe('the events beside the months (F-VAR-11..13, R-VAR-42)', () => {
  const event = (date: string, month: string | null, description: string) => f.insert('projectEvent', { project: f.project.id, eventDate: date, budgetMonth: month, description });

  it('F-VAR-12, R-VAR-42 a month shows how many events name it, and what they say: the oldest first, one line each', () => {
    event('2026-12-02', '2026-11', 'Mould repaired\ntwo weeks');
    event('2026-11-20', '2026-11', 'Supplier late');
    event('2026-11-21', null, 'No month');
    const events = monthEvents(ctx(), f.project.id);
    expect([...events.keys()]).toEqual(['2026-11']);
    expect(events.get('2026-11')).toEqual({ count: 2, note: '2026-11-20 - Supplier late\n2026-12-02 - Mould repaired / two weeks' });
    f.entry('ACTUAL', 'MANAGED', 'OTHER', '2026-11', 7000);
    const monthly = varianceReport(f.services, f.project.id)!.report.sections.find((section) => section.id === 'monthly')!;
    const row = monthly.rows.find((candidate) => candidate.label === 'Nov 2026')!;
    expect(row.cells.events).toMatchObject({ value: '2 events', hint: '2026-11-20 - Supplier late\n2026-12-02 - Mould repaired / two weeks' });
    expect(row.targets).toEqual([{ kind: 'month', id: '2026-11' }]);
    // F-VAR-13: the journal of the project, whole or for one month.
    expect(eventsOf(ctx(), f.project.id).map((rec) => rec.description)).toEqual(['Supplier late', 'No month', 'Mould repaired\ntwo weeks']);
    expect(eventsOf(ctx(), f.project.id, '2026-11')).toHaveLength(2);
    expect(eventsOf(ctx(), f.project.id, '2026-10')).toEqual([]);
  });

  it('R-VAR-42 one event reads "1 event"', () => {
    event('2026-11-20', '2026-11', 'Supplier late');
    f.entry('ACTUAL', 'MANAGED', 'OTHER', '2026-11', 7000);
    const monthly = varianceReport(f.services, f.project.id)!.report.sections.find((section) => section.id === 'monthly')!;
    expect(cellText(monthly.columns.find((column) => column.id === 'events')!, monthly.rows.find((row) => row.label === 'Nov 2026')!.cells.events)).toBe('1 event');
  });

  it('C-VAR-46 the note of a month is cut at its length', () => {
    const events = [event('2026-11-20', '2026-11', 'Supplier late'), event('2026-12-02', '2026-11', 'Mould repaired')];
    expect(monthNote(events, 'eventDate', 'description', 20)).toHaveLength(20);
    expect(monthNote(events, 'eventDate', 'description', 20).endsWith('...')).toBe(true);
    expect(monthNote(events, 'eventDate', 'description', 2000)).toBe('2026-11-20 - Supplier late\n2026-12-02 - Mould repaired');
  });

  it('F-VAR-11, R-VAR-42, C-VAR-45 a comment of a variance is an event of the project begun by "Variance of Nov 2026: "; it adds no amount', () => {
    const preset = commentPreset(ctx(), f.project.id, '2026-11', 'Nov 2026')!;
    expect(preset).toEqual({
      entity: 'projectEvent', hidden: ['project'],
      values: { project: f.project.id, eventDate: '2026-12-10', budgetMonth: '2026-11', description: 'Variance of Nov 2026: ' },
    });
    const before = f.entries().length;
    f.insert(preset.entity, { ...preset.values, description: 'Variance of Nov 2026: late tooling invoice' });
    expect(f.entries()).toHaveLength(before);
    expect(monthEvents(ctx(), f.project.id).get('2026-11')?.count).toBe(1);
  });
});

describe('the comment of a variance left as it was begun', () => {
  it('V-134, R-SCH-74, C-VAR-45 EventProblem with a prefill: the first words alone describe nothing, spaces aside; completed or replaced, they do', () => {
    const { values } = commentPreset(ctx(), f.project.id, '2026-11', 'Nov 2026')!;
    const problem = (description: string, opening: Record<string, unknown> = values) => {
      const refusal = commentProblem(ctx(), opening, description, () => 'Nov 2026');
      return refusal ? refusalText(f.services.i18n, refusal) : '';
    };
    expect(problem('Variance of Nov 2026: ')).toBe('Describe the event.');
    expect(problem('  Variance of Nov 2026:\r\n')).toBe('Describe the event.');
    expect(problem('Variance of Nov 2026: supplier late')).toBe('');
    expect(problem('Supplier late')).toBe('');
    // No prefill: any description, even one typed before the window opened.
    expect(problem('Variance of Nov 2026:', { ...values, description: '' })).toBe('');
    expect(problem('Supplier late', { ...values, description: 'Supplier late' })).toBe('');
  });
});

describe('the same engine on another pack', () => {
  it('C-VAR-15..19 the generic pack: the plan in force against the forecast and the actuals by category and task, its own thresholds, no order', async () => {
    const g = await genericBudget();
    const revisions = planningOptions(g.services).revisions;
    const versioned = hasVersions(varianceContext(g.services)!);
    const made = g.ws.store.tx({ label: 'fixture' }, (w) => {
      const project = w.insert('project', { name: 'Site web', code: 'WEB' });
      const task = w.insert('workItem', { project: project.id, title: 'Étude', start: '2026-10-01', due: '2026-11-30', cost: 90000, budgetCategory: 'SERVICES' });
      // When the pack keeps versions of its plan, the row names the one in force.
      const version = versioned ? { version: w.insert(revisions!.entity, { project: project.id, version: 1, status: 'CURRENT' }).id } : {};
      w.insert('budgetEntry', { project: project.id, scenario: 'PLAN', category: 'SERVICES', task: task.id, month: '2026-10', amount: 80000, ...version });
      w.insert('budgetEntry', { project: project.id, scenario: 'ACTUAL', category: 'SERVICES', month: '2026-10', amount: 30000 });
      w.insert('budgetEntry', { project: project.id, scenario: 'ACTUAL', category: 'TRAVEL', month: '2026-11', amount: 4000 });
      return { project: project.id, task: task.id };
    });
    const result = varianceReport(g.services, made.project)!;
    const french = { group: ' ', decimal: ',' };
    const table = (id: string): string[] => {
      const part = result.report.sections.find((section) => section.id === id)!;
      return part.rows.map((row) => `${'  '.repeat(row.depth)}${row.label} | ${part.columns.map((column) => cellText(column, row.cells[column.id], french)).join(' | ')}`);
    };
    // C-VAR-30: without purchase orders, the commitments keep only how the plan changed since its first version — when the pack keeps versions.
    expect(result.report.sections.map((part) => part.id)).toEqual(['lines', 'indicators', ...(versioned ? ['commitments'] : []), 'earned', 'monthly']);
    expect(table('lines')).toEqual([
      'TOTAL DU PROJET | 800,00 | 900,00 | 340,00 | -100,00 | 560,00',
      'Services | 800,00 | 900,00 | 300,00 | -100,00 | 600,00',
      '  Non ventilé par élément de travail | 0,00 | 0,00 | 300,00 | - | -300,00',
      '  Étude | 800,00 | 900,00 | 0,00 | -100,00 | 900,00',
      'Déplacements | 0,00 | 0,00 | 40,00 | - | -40,00',
    ]);
    // The levels after the project are the categories; the thresholds are the settings of this pack.
    expect(result.report.sections[1]!.rows.map((row) => row.label)).toEqual(['Projet', 'Services', 'Déplacements']);
    expect(result.data.limits).toEqual({ amount: 500000, percent: 100000000000n });
    const commitments = result.report.sections.find((part) => part.id === 'commitments');
    if (versioned) expect(commitments!.rows.map((row) => row.key)).toEqual(['original', 'changes']);
    else expect(commitments).toBeUndefined();
    expect(result.report.sections.at(-1)!.columns.map((column) => column.id)).toEqual(['bac', 'forecast', 'actual', 'gap']);
    expect(result.report.info[0]).toBe('Projet Site web');
  });

  it('a pack without options has no report; what the pack leaves out takes the defaults of the engine', () => {
    expect(readVarianceOptions(undefined)).toBeUndefined();
    const options = readVarianceOptions({})!;
    expect(options.sections).toEqual(['lines', 'indicators', 'commitments', 'earned', 'orders', 'monthly']);
    expect(options.alerts).toMatchObject({ amount: 0, percent: 0 });
    expect(options.progressField).toBeUndefined();
    expect(readVarianceOptions({ sections: ['monthly', 'nope'], columns: { monthly: ['gap', 'nope'] }, measures: { 'lines.vac': { format: 'amount', bad: 'never' } } }))
      .toMatchObject({ sections: ['monthly'], columns: { monthly: ['gap'] }, measures: { 'lines.vac': { format: 'amount', bad: 'never' } } });
  });
});

describe('the options of the report, edited in the application', () => {
  it('R-VAR-45 the sections shown, their order and their columns are saved as ONE gesture, read at once and undone at once', () => {
    const before = f.ws.store.undoStack().length;
    const saved = updateVarianceOptions(f.services, { sections: ['monthly', 'lines'], columns: { lines: ['bac', 'ac'] }, charts: ['bars'] }, 'Options of the report');
    expect(saved.ok && saved.value.sections).toEqual(['monthly', 'lines']);
    expect(f.ws.store.undoStack().length).toBe(before + 1);
    const result = varianceReport(f.services, f.project.id)!;
    expect(result.report.sections.map((part) => part.id)).toEqual(['monthly', 'lines']);
    expect(result.report.sections[1]!.columns.map((column) => column.title)).toEqual(['Budget (BAC)', 'Actual (AC)']);
    expect(varianceContext(f.services)!.options.charts).toEqual(['bars']);
    // The other options of the pack are kept: the override replaces one option at a time.
    expect(varianceContext(f.services)!.options.filters.versionSetting).toBe('Tracker_BudgetBaselineVersion');
    f.ws.store.undo();
    expect(varianceContext(f.services)!.options.sections).toEqual(['lines', 'indicators', 'commitments', 'earned', 'orders', 'monthly']);
  });

  it('a report keeps at least one section and a section at least one column; nothing unknown is stored', () => {
    const refused = (patch: Parameters<typeof updateVarianceOptions>[1]): string => {
      const result = updateVarianceOptions(f.services, patch, 'Options');
      return result.ok ? '' : result.refusal.message;
    };
    expect(refused({ sections: [] })).toBe('The report keeps at least one section.');
    expect(refused({ sections: ['lines', 'nope'] })).toBe('The report keeps at least one section.');
    expect(refused({ columns: { lines: [] } })).toBe('Budget Variance: a section keeps at least one column.');
    expect(refused({ commitmentRows: ['nope'] })).toBe('This option of the report is not known.');
    expect(refused({ progressField: 'title' })).toBe('The progress is read from a number of the work item: "title" is not one.');
    expect(f.ws.config.overrides().features?.variance).toBeUndefined();
  });

  it('C-VAR-35 the progress of the earned value: estimated from time as delivered, or read from a number of the work item chosen in the application', () => {
    const ctx = varianceContext(f.services)!;
    expect(ctx.options.progressField).toBeUndefined();
    const field = progressFields(ctx)[0]!;
    expect(field).toBeDefined();
    const saved = updateVarianceOptions(f.services, { progressField: field.key }, 'Options');
    expect(saved.ok && saved.value.progressField).toBe(field.key);
    // Back to the estimate from time.
    const back = updateVarianceOptions(f.services, { progressField: null }, 'Options');
    expect(back.ok && back.value.progressField).toBeUndefined();
  });
});
