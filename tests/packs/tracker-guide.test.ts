// The Getting Started guide of the Tracker as data of the generic guide
// engine: port of Tst_Guide.TestFirstStep, TestNext, TestBack, TestFooter,
// TestStages, TestSource and TestLists, with the same expected values.
import { describe, expect, it } from 'vitest';
import {
  answersOf, backCaption, backStep, closeCaption, EMPTY_FACTS, firstStep, nextCaption, nextStep, NO_STEP, progressOf, sentences, stageOf, stepOf,
  type GuideFacts, type GuideOptions,
} from '../../src/domain/guide/model';
import { guideFeature, guideLabels, WATS_REPORT_URL } from '../../src/packs/tracker/features/guide';
import { trackerPack } from '../../src/packs/tracker';

const guide = trackerPack.features.guide as GuideOptions;
const CAPTIONS = { nextTo: guideLabels['guide.nextTo']!, back: guideLabels['guide.back']!, close: guideLabels['guide.close']! };
const facts = (source: string, extra: Partial<GuideFacts> = {}): GuideFacts => ({ ...EMPTY_FACTS, answers: { source }, ...extra });
const next = (step: string, source: string): string => nextStep(guide, step, facts(source));
const back = (step: string, source: string, welcomeShown: boolean): string => backStep(guide, step, facts(source, { visited: welcomeShown ? ['welcome'] : [] }));
const caption = (step: string, source: string, imported: boolean): string => nextCaption(guide, step, facts(source, { flags: imported ? ['imported'] : [] }), CAPTIONS);

describe('the Getting Started guide of the Tracker: steps and order (R-CFG-36, F-CFG-25)', () => {
  it('is the guide the pack delivers, under its menu name (F-CFG-25)', () => {
    expect(guide).toBe(guideFeature);
    expect(guide.title).toBe('Getting Started');
    expect(guide.steps.map((step) => step.name)).toEqual(['Welcome', 'Source', 'WATS report', 'Projects', 'Parts', 'PN Levels', 'Suppliers', 'Templates', 'ECE', 'Dates', 'Ready']);
    expect(guide.startQuestion).toBe('Start the Getting Started guide? It walks you through your first project, step by step.');
  });

  it('opens on Welcome without project, on Source with one (R-CFG-36, F-CFG-26)', () => {
    expect(firstStep(guide, { ...EMPTY_FACTS, metrics: { projects: 0 } })).toBe('welcome');
    expect(firstStep(guide, { ...EMPTY_FACTS, metrics: { projects: 1 } })).toBe('source');
  });

  it('walks forward as Dom_Guide.NextStep does (R-CFG-36, F-CFG-27, F-CFG-28)', () => {
    expect(next('welcome', 'MANUAL')).toBe('source');
    expect(next('source', 'WATS')).toBe('wats');
    expect(next('source', 'MANUAL')).toBe('projects');
    expect(next('source', 'UNSURE')).toBe('projects');
    expect(next('wats', 'WATS')).toBe('projects');
    expect(next('projects', 'WATS')).toBe('parts');
    expect(next('parts', 'MANUAL')).toBe('levels');
    expect(next('levels', 'MANUAL')).toBe('suppliers');
    expect(next('suppliers', 'MANUAL')).toBe('templates');
    expect(next('templates', 'WATS')).toBe('ece');
    expect(next('ece', 'WATS')).toBe('dates');
    expect(next('dates', 'WATS')).toBe('ready');
    expect(next('ready', 'MANUAL')).toBe(NO_STEP);
  });

  it('walks back as Dom_Guide.BackStep does, and starts again at Source (R-CFG-36)', () => {
    expect(back('welcome', 'MANUAL', true)).toBe(NO_STEP);
    expect(back('source', 'MANUAL', true)).toBe('welcome');
    expect(back('source', 'MANUAL', false)).toBe(NO_STEP);
    expect(back('wats', 'WATS', true)).toBe('source');
    expect(back('projects', 'WATS', true)).toBe('wats');
    expect(back('projects', 'UNSURE', true)).toBe('source');
    expect(back('parts', 'MANUAL', false)).toBe('projects');
    expect(back('levels', 'MANUAL', false)).toBe('parts');
    expect(back('templates', 'WATS', false)).toBe('suppliers');
    expect(back('suppliers', 'WATS', false)).toBe('levels');
    expect(back('ready', 'MANUAL', false)).toBe('dates');
    expect(back('dates', 'MANUAL', false)).toBe('ece');
    expect(guide.again).toEqual({ step: 'source', label: 'Add another project' });
  });

  it('captions its footer as the Tracker does (F-CFG-25, R-CFG-36)', () => {
    expect(caption('welcome', 'MANUAL', false)).toBe('Start >');
    expect(caption('source', 'WATS', false)).toBe('Next >');
    expect(caption('wats', 'WATS', false)).toBe('Skip, enter by hand >');
    expect(caption('wats', 'WATS', true)).toBe('Next: Projects >');
    expect(caption('projects', 'MANUAL', false)).toBe('Next: Parts >');
    expect(caption('parts', 'MANUAL', false)).toBe('Next: PN Levels >');
    expect(caption('levels', 'MANUAL', false)).toBe('Next: Suppliers >');
    expect(caption('suppliers', 'MANUAL', false)).toBe('Next: Templates >');
    expect(caption('templates', 'MANUAL', false)).toBe('Next: ECE >');
    expect(caption('dates', 'MANUAL', false)).toBe('Next: Ready >');
    expect(caption('ready', 'MANUAL', false)).toBe('');
    expect(backCaption(guide, 'welcome', facts('MANUAL', { visited: ['welcome'] }), CAPTIONS)).toBe('');
    expect(backCaption(guide, 'source', facts('MANUAL'), CAPTIONS)).toBe('');
    expect(backCaption(guide, 'ready', facts('MANUAL'), CAPTIONS)).toBe('< Back');
    expect(closeCaption(guide, 'welcome', CAPTIONS)).toBe('Not now');
    expect(closeCaption(guide, 'parts', CAPTIONS)).toBe('Close guide');
    expect(closeCaption(guide, 'ready', CAPTIONS)).toBe('Close');
  });

  it('shows nine stages, the three opening pages under Start (C-CFG-43)', () => {
    expect(guide.stages.map((stage) => stage.label)).toEqual(['Start', 'Projects', 'Parts', 'PN Levels', 'Suppliers', 'Templates', 'ECE', 'Dates', 'Ready']);
    expect(['welcome', 'source', 'wats', 'projects', 'parts', 'levels', 'suppliers', 'templates', 'ece', 'dates', 'ready'].map((step) => stageOf(guide, step)))
      .toEqual([0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('asks where the project comes from: three choices, each with its caption and detail, by hand when none is kept (F-CFG-27, R-CFG-36)', () => {
    const ask = stepOf(guide, 'source')!.ask!;
    expect(ask.choices.map((choice) => choice.value)).toEqual(['WATS', 'MANUAL', 'UNSURE']);
    for (const choice of ask.choices) expect(choice.label.length > 0 && (choice.detail ?? '').length > 0).toBe(true);
    expect(ask.choices[1]!.label).toBe("No, I'll enter my project by hand");
    expect(answersOf(guide, {})).toEqual({ source: 'MANUAL' });
    expect(answersOf(guide, { source: 'UNSURE' })).toEqual({ source: 'UNSURE' });
  });

  it('names the WATS report, its address and the columns it must hold (F-CFG-28, C-CFG-41, C-CFG-42)', () => {
    const wats = stepOf(guide, 'wats')!;
    expect(WATS_REPORT_URL).toBe('https://webcon.pwc.ca/db/1/app/1050/report/392');
    expect(wats.items![0]).toBe(`1. Open the WATS report: ${WATS_REPORT_URL}`);
    expect(wats.help).toContain('Instance number, Project Name, Part Number, Description, and the current and future supplier (name and code)');
    expect(wats.actions![0]).toMatchObject({ label: 'Import from WATS...', flag: 'imported' });
  });

  it('lists the projects and the parts with their columns, Add captions and empty texts (F-CFG-29, F-CFG-30)', () => {
    const projects = stepOf(guide, 'projects')!;
    const parts = stepOf(guide, 'parts')!;
    expect(projects.title).toBe('Step 1 \u2014 Projects');
    expect(projects.list!.columns!.at(-1)).toBe('milestoneTemplate');
    expect(projects.actions![0]!.label).toBe('Add project...');
    expect(projects.required).toEqual(['Project Number', 'Project Name']);
    expect(parts.actions!.map((action) => action.label)).toEqual(['Add part...', 'Paste a list...']);
    expect(parts.list!.empty).toBe('No part yet: click Add part... or Paste a list...');
    expect(parts.required).toEqual(['Part Number', 'Part Description']);
  });

  it('keeps the optional steps optional and every step with its page (F-CFG-31, F-CFG-32, F-CFG-34, F-CFG-35)', () => {
    expect(guide.steps.filter((step) => step.optional).map((step) => step.id)).toEqual(['suppliers', 'ece', 'dates']);
    expect(stepOf(guide, 'levels')!.title).toBe('Step 3 \u2014 PN Levels');
    expect(stepOf(guide, 'suppliers')!.title).toBe('Step 4 \u2014 Suppliers (optional)');
    expect(stepOf(guide, 'suppliers')!.actions!.map((action) => action.label)).toEqual(['Set suppliers...', 'New supplier...']);
    expect(stepOf(guide, 'ece')!.title).toBe('Step 6 \u2014 ECE estimate (optional)');
    expect(stepOf(guide, 'ece')!.actions![0]!.selectFirst).toBe('Select a project in the list first, then Import ECE...');
    expect(stepOf(guide, 'dates')!.title).toBe('Step 7 \u2014 Dates and lead times');
    expect(stepOf(guide, 'dates')!.text).toContain('the Schedule shows Missing until you date it.');
  });
});

describe('the Ready page: what the tracker holds and what is left (F-CFG-36, R-CFG-44)', () => {
  const ready = stepOf(guide, 'ready')!;
  const metrics = { projects: 2, levels: 5, activities: 40, dated: 12, missing: 28, untypedServed: 1, untypedWaiting: 0, noSupplierLevels: 3, bareProjects: 1, noEceProjects: 2, undatedProjects: 1 };

  it('sums the tracker up, with and without activities (R-CFG-44)', () => {
    // Dom_GuideDates.ReadySummary, then ReadyText under it (Set_GuideDates.AddReadyStep).
    const text = 'Everything is in the Schedule. From here you work there: update a status, enter a date, add a comment.';
    expect(sentences(ready.summary, { ...EMPTY_FACTS, metrics })).toEqual(['Your tracker holds 2 project(s), 5 PN Level(s) and 40 activity(ies): 12 dated, 28 Missing.', text]);
    expect(sentences(ready.summary, { ...EMPTY_FACTS, metrics: { ...metrics, activities: 0 } })).toEqual(['Your tracker holds 2 project(s), 5 PN Level(s) and no activity yet.', text]);
  });

  it('numbers what is left, in the order of the Tracker, and says nothing when nothing is left (R-CFG-44, F-CFG-36)', () => {
    const left = sentences(ready.remaining, { ...EMPTY_FACTS, metrics }, true);
    expect(left).toHaveLength(5);
    expect(left[0]).toBe('1. 1 PN Level(s) have no Substantiation Type: they received the common activities only. Set it at the PN Levels step (Set type...), then at the Templates step select the project and Create for it again (or Create for all).');
    expect(left[1]).toBe('2. 3 PN Level(s) have no supplier yet (optional): Suppliers step, Set suppliers..., or later Suppliers... on the PN Level Schedule (right-click a PN Level).');
    expect(left[2]).toBe('3. 1 project(s) have no activity yet: at the Templates step, select one, then Create for it, or Create for all (every open project at once).');
    expect(left[3]).toBe('4. 2 project(s) have no ECE estimate yet (optional): ECE step, Import ECE..., or later Import > From Excel > ECE Estimate.');
    expect(left[4]).toContain('5. 1 project(s) have no date yet (optional): their Schedule shows Missing. Dates step, Set a start date...');
    const clean = Object.fromEntries(Object.keys(metrics).map((key) => [key, ['projects', 'levels', 'activities', 'dated'].includes(key) ? 1 : 0]));
    expect(sentences(ready.remaining, { ...EMPTY_FACTS, metrics: clean }, true)).toEqual([]);
    expect(ready.remainingHeading).toBe('What is left:');
    expect(ready.actions![0]).toMatchObject({ label: 'Open Project Schedule', closes: true, note: 'Closes the guide and shows your projects.' });
    // Dom_Guide.OpenLevelScheduleCaption and Note: the second Schedule, a control of the menu of the pack.
    expect(ready.actions![1]).toMatchObject({ label: 'Open PN Level Schedule', closes: true, note: 'Closes the guide and shows your PN Levels.', command: 'menu.Smx_OpenPartSchedule' });
    const controls = (trackerPack.features.shell as { surface: { tabs: { groups: { controls: { id: string; view?: string }[] }[] }[] } }).surface.tabs.flatMap((tab) => tab.groups.flatMap((group) => group.controls));
    expect(controls.find((control) => control.id === 'Smx_OpenPartSchedule')?.view).toBe('pnSchedule');
  });

  it('computes the progress from the data: done, to do, set aside (R-CFG-36, F-CFG-39)', () => {
    const progress = progressOf(guide, { ...EMPTY_FACTS, metrics: { ...metrics, parts: 0 } }, ['ece']);
    const state = Object.fromEntries(progress.steps.map((step) => [step.id, step.state]));
    expect(state).toMatchObject({ projects: 'done', parts: 'todo', levels: 'done', suppliers: 'todo', ece: 'skipped' });
    expect(progress.current).toBe('parts');
    expect(progress.complete).toBe(false);
    expect(progress.total).toBe(progress.steps.length);
  });
});
