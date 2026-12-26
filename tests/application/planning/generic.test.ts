// The same engine on the generic pack: tasks without types, linked by their predecessors, a duration
// in working days of a configurable calendar; baselines of the schedule; 5,000 items planned under 200 ms.
import { describe, expect, it } from 'vitest';
import { baselineVersions, compareBaselines, takeBaseline } from '../../../src/application/planning/baselines';
import { planningOptions } from '../../../src/application/planning/context';
import { criticalItems, itemFloats } from '../../../src/application/planning/floats';
import { ganttData } from '../../../src/application/planning/gantt';
import { updatePlanningOptions } from '../../../src/application/planning/options';
import { previewPlan, requestForItem, runPlan } from '../../../src/application/planning/plan';
import { PLANNING_TEXTS } from '../../../src/application/planning/texts';
import { createI18n } from '../../../src/application/i18n/i18n';
import { genericFixture, trackerFixture } from '../work/support';
import { fastestRun } from '../../support/timing';

type Fixture = Awaited<ReturnType<typeof genericFixture>>;
const due = (f: Fixture, id: string): unknown => f.ws.store.table('workItem').get(id)!.due;

function tasks(f: Fixture) {
  return f.ws.store.tx({ label: 'fixture' }, (w) => {
    // Friday 2027-01-15.
    const a = w.insert('workItem', { project: f.project.id, title: 'Plans', due: '2027-01-15', estimate: 2 }).id;
    const b = w.insert('workItem', { project: f.project.id, title: 'Fondations', estimate: 3, predecessors: [a] }).id;
    const c = w.insert('workItem', { project: f.project.id, title: 'Murs', predecessors: [b] }).id;
    const d = w.insert('workItem', { project: f.project.id, title: 'Toiture', estimate: 1.5, predecessors: [b, c] }).id;
    return { a, b, c, d };
  });
}

describe('the planning of the generic pack', () => {
  it('R-PLN-01 R-PLN-06 dates the tasks from their predecessors in working days: a week-end is not worked', async () => {
    const f = await genericFixture();
    const { a, b, c, d } = tasks(f);
    expect(planningOptions(f.ws)).toMatchObject({ calendar: { mode: 'working', week: [1, 2, 3, 4, 5] }, fields: { leadTime: 'estimate', predecessors: 'predecessors' }, emptyLeadTime: 1 });
    const done = runPlan(f.ws, requestForItem(f.ws, a, 'line', 'selected')!);
    expect(done).toMatchObject({ ok: true, value: { written: 3 } });
    // Friday + 3 working days = Wednesday; one day when no load is estimated; 1.5 day counts 2.
    expect([due(f, b), due(f, c), due(f, d)]).toEqual(['2027-01-20', '2027-01-21', '2027-01-25']);
    expect(done.ok && done.value.preview.rows.map((row) => row.type)).toEqual(['Fondations', 'Murs', 'Toiture']);
    // One level only: the question counts the dates, it tells no level apart.
    expect(done.ok && done.value.preview.question).toBe('3 date(s) will be replaced. Continue?');
    expect(f.ws.store.undo().ok).toBe(true);
    expect(due(f, b) ?? null).toBeNull();
  });

  it('C-PLN-13, C-SCH-12, C-SCH-13 the calendar is configuration: a holiday or another week typed in the application changes the dates', async () => {
    const f = await genericFixture();
    const { a, b, c } = tasks(f);
    f.ws.config.updateOverrides((draft) => {
      draft.features = { ...draft.features, planning: { calendar: { mode: 'working', week: [1, 2, 3, 4, 5], holidays: ['2027-01-18'] } } };
    });
    expect(runPlan(f.ws, requestForItem(f.ws, a, 'line', 'selected')!).ok).toBe(true);
    expect([due(f, b), due(f, c)]).toEqual(['2027-01-21', '2027-01-22']);
    f.ws.config.updateOverrides((draft) => { draft.features = { ...draft.features, planning: { calendar: { mode: 'calendar', week: [], holidays: [] } } }; });
    expect(runPlan(f.ws, requestForItem(f.ws, a, 'line', 'selected')!).ok).toBe(true);
    expect([due(f, b), due(f, c)]).toEqual(['2027-01-18', '2027-01-19']);
  });

  it('C-PLN-11 C-PLN-14 C-PLN-15 the options are edited in the application: one gesture, refused whole when a value cannot be used', async () => {
    const f = await genericFixture();
    const { a, b } = tasks(f);
    expect(updatePlanningOptions(f.ws, { calendar: { mode: 'working', week: [], holidays: [] } })).toMatchObject({ ok: false, refusal: { code: 'PLAN_OPT_WEEK' } });
    expect(updatePlanningOptions(f.ws, { calendar: { mode: 'working', week: [1], holidays: ['18/01/2027'] } })).toMatchObject({ ok: false, refusal: { code: 'PLAN_OPT_HOLIDAY' } });
    expect(updatePlanningOptions(f.ws, { modes: [] })).toMatchObject({ ok: false, refusal: { code: 'PLAN_OPT_MODES' } });
    expect(updatePlanningOptions(f.ws, { maxPasses: 0 })).toMatchObject({ ok: false, refusal: { code: 'PLAN_OPT_NUMBER' } });
    const before = f.ws.store.undoStack().length;
    const saved = updatePlanningOptions(f.ws, {
      calendar: { mode: 'working', week: [6, 1, 2, 3, 4], holidays: ['2027-01-19'] }, modes: ['selected', 'first'], maxPasses: 20, criticalFloat: 2, emptyLeadTime: 2, nearDays: 7,
      baselineRequired: ['name', 'reason'],
    });
    expect(saved).toMatchObject({ ok: true, value: {
      calendar: { mode: 'working', week: [1, 2, 3, 4, 6], holidays: ['2027-01-19'] }, modes: ['selected', 'first'], maxPasses: 20, criticalFloat: 2, emptyLeadTime: 2,
      gantt: { nearDays: 7 }, baselines: { required: ['name', 'reason'], entity: 'scheduleBaseline' },
    } });
    expect(f.ws.store.undoStack().length).toBe(before + 1);
    // Friday is no longer worked, Saturday is, Tuesday the 19th is off: Fri 15 + 3 days = Sat 16, Mon 18, Wed 20.
    expect(runPlan(f.ws, requestForItem(f.ws, a, 'line', 'selected')!).ok).toBe(true);
    expect(due(f, b)).toBe('2027-01-20');
    expect(takeBaseline(f.ws, { projectIds: [f.project.id], name: 'Lancement' })).toMatchObject({ ok: false, refusal: { code: 'PLAN_BL_NEEDS' } });
    expect(updatePlanningOptions(f.ws, { emptyLeadTime: null }).ok && planningOptions(f.ws).emptyLeadTime).toBeUndefined();
  });

  it('R-PLN-07 refuses a loop of predecessors and names it, in the language of the interface', async () => {
    const f = await genericFixture();
    const { a, b } = tasks(f);
    // Only data written before the rule on the links (R-IMP-24) can hold a loop: no surface writes one any more.
    f.ws.store.tx({ label: 'edit', asStored: true }, (w) => w.update('workItem', a, { predecessors: [b] }));
    const french = { ...f.ws, i18n: createI18n({ locale: 'fr', labels: () => f.ws.config.pack().labels, extra: PLANNING_TEXTS }) };
    const refused = previewPlan(french, requestForItem(f.ws, a, 'line', 'selected')!);
    expect(refused).toMatchObject({ ok: false, refusal: { code: 'PLAN_ITEM_LOOP' } });
    expect(!refused.ok && refused.refusal.message).toMatch(/^Les prédécesseurs des éléments forment une boucle : Plans -> Fondations -> Plans\. Retirez un de ces liens, puis recalculez\.$/);
  });

  it('R-PLN-24 F-PLN-08 gives floats, the critical path and the bars of the Gantt without any type', async () => {
    const f = await genericFixture();
    const { a, b, c, d } = tasks(f);
    expect(runPlan(f.ws, requestForItem(f.ws, a, 'line', 'selected')!).ok).toBe(true);
    const side = f.ws.store.tx({ label: 'fixture' }, (w) => w.insert('workItem', { project: f.project.id, title: 'Clôture', due: '2027-01-19', estimate: 1, predecessors: [a] }).id);
    // A task nothing follows may slip until the end of the project: four working days here.
    expect(itemFloats(f.ws, f.project.id).get(side)).toBe(4);
    expect([...criticalItems(f.ws, f.project.id)].sort()).toEqual([a, b, c, d].sort());
    const data = ganttData(f.ws, { projectId: f.project.id, links: true });
    expect(data.bars.find((bar) => bar.itemId === b)).toMatchObject({ kind: 'bar', start: '2027-01-15', end: '2027-01-20', label: 'Fondations', critical: true });
    expect(data.links).toContainEqual(expect.objectContaining({ from: a, to: b }));
  });

  it('F-PLN-10 F-PLN-14 takes a baseline of a project and compares it with the current dates; only its name is required', async () => {
    const f = await genericFixture();
    const { a, b } = tasks(f);
    const taken = takeBaseline(f.ws, { projectIds: [f.project.id], name: 'Lancement' });
    expect(taken).toMatchObject({ ok: true, value: { taken: [{ version: 1, lines: 4 }] } });
    expect(takeBaseline(f.ws, { projectIds: [f.project.id], name: '' })).toMatchObject({ ok: false, refusal: { code: 'PLAN_BL_NEEDS' } });
    f.ws.store.tx({ label: 'edit' }, (w) => w.update('workItem', a, { due: '2027-01-22' }));
    const versions = baselineVersions(f.ws, f.project.id);
    expect(versions).toMatchObject([{ version: 1, name: 'Lancement', intact: true, lineCount: 4 }]);
    const compared = compareBaselines(f.ws, f.project.id, versions[0]!.id);
    expect(compared.ok && compared.value.rows.find((row) => row.label === 'Plans')).toMatchObject({ dateA: '2027-01-15', dateB: '2027-01-22', gap: 7 });
    expect(compared.ok && compared.value.summary).toMatchObject({ late: 1, slip: 7, added: 0, removed: 0 });
    expect(b).toBeTruthy();
  });
});

describe('performance', () => {
  // The ceiling is the requirement; `fastestRun` keeps the load of the machine out of the measure.
  const CEILING_MS = 200;
  const best = (run: () => void): number => fastestRun(run, { ceiling: CEILING_MS });

  it('plans 5,000 linked tasks of the generic pack under 200 ms', async () => {
    const f = await genericFixture();
    f.ws.store.tx({ label: 'fixture' }, (w) => {
      // 50 projects of 100 tasks: chains of 10 that join every tenth task.
      for (let p = 0; p < 50; p++) {
        const project = p === 0 ? f.project.id : w.insert('project', { code: `C${p}`, name: `Chantier ${p}` }).id;
        const ids: string[] = [];
        for (let i = 0; i < 100; i++) {
          const predecessors = i === 0 ? [] : i % 10 === 0 ? [ids[i - 1]!, ids[i - 10]!] : [ids[i - 1]!];
          ids.push(w.insert('workItem', { project, title: `T${p}-${i}`, estimate: 1 + (i % 4), predecessors, ...(i === 0 ? { due: '2027-01-15' } : {}) }).id);
        }
      }
    });
    let rows = 0;
    const elapsed = best(() => { const preview = previewPlan(f.ws, { scope: 'all', mode: 'first' }); rows = preview.ok ? preview.value.rows.length : -1; });
    expect(rows).toBe(50 * 99);
    expect(elapsed).toBeLessThan(CEILING_MS);
  }, 60_000);

  it('plans 5,000 activities of the Tracker (two levels, every project) under 200 ms', async () => {
    const f = await trackerFixture();
    const types = [...f.projectTypes.slice(0, 10), ...f.partTypes.slice(0, 10)];
    f.ws.store.tx({ label: 'fixture' }, (w) => {
      // 50 projects, each with 10 steps and 9 PN Levels of 10 activities: 100 activities per project.
      for (let p = 0; p < 50; p++) {
        const project = w.insert('project', { number: `P-${500 + p}`, name: `Project ${p}` }).id;
        f.projectTypes.slice(0, 10).forEach((type, i) => w.insert('activity', { project, type: type.id, ...(i === 0 ? { forecastedCompletionDate: '2027-02-01' } : {}) }));
        for (let l = 0; l < 9; l++) {
          const part = w.insert('part', { number: `PN-${p}-${l}`, description: 'Part' }).id;
          const transition = w.insert('transition', { project, part }).id;
          for (const type of f.partTypes.slice(0, 10)) w.insert('activity', { project, transition, type: type.id });
        }
      }
    });
    expect(types).toHaveLength(20);
    expect(f.ws.store.table('activity').count()).toBe(5000);
    let rows = 0;
    const elapsed = best(() => { const preview = previewPlan(f.ws, { scope: 'all', mode: 'first' }); rows = preview.ok ? preview.value.rows.length : -1; });
    expect(rows).toBeGreaterThan(4000);
    expect(elapsed).toBeLessThan(CEILING_MS);
  }, 60_000);
});
