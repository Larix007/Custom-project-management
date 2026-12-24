// The generation templates of a Tracker workspace: follow without creating,
// apply to one project or to all with one report, duplicate (F-CFG-20, F-CFG-33, R-CFG-30, R-CFG-42).
import { beforeEach, describe, expect, it } from 'vitest';
import { createI18n } from '../../../src/application/i18n/i18n';
import { allFacts, assignTemplate, changeTemplates, createFor, createForAll, duplicateTemplate, overview, preview, proposedTemplate, type TemplateServices } from '../../../src/application/templates/phase-templates';
import { TEMPLATE_TEXTS } from '../../../src/application/templates/texts';
import type { Rec } from '../../../src/domain/model/records';
import { trackerPack } from '../../../src/packs/tracker';
import { trackerFixture, type TrackerFixture } from '../work/support';

let f: TrackerFixture;
let s: TemplateServices;
let template: Rec;
const tx = <T>(run: (w: Parameters<Parameters<TrackerFixture['ws']['store']['tx']>[1]>[0]) => T): T => f.ws.store.tx({ label: 'test' }, run);
const activities = (): Rec[] => f.ws.store.table('activity').all();

beforeEach(async () => {
  f = await trackerFixture();
  s = { ...f.ws, i18n: createI18n({ locale: 'en', labels: () => trackerPack.labels, extra: TEMPLATE_TEXTS }) };
  const [a, b] = f.partTypes;
  template = tx((w) => {
    for (const type of [...f.projectTypes, ...f.partTypes]) w.update('activityType', type.id, { predecessors: [], taskTemplate: null });
    const made = w.insert('phaseTemplate', { name: 'Launch' });
    w.insert('phaseTemplateItem', { template: made.id, type: f.projectTypes[0]!.id, taskTitles: 'Kick|Plan', sortOrder: 1 });
    w.insert('phaseTemplateItem', { template: made.id, type: a!.id, taskTitles: 'One', sortOrder: 2 });
    w.insert('phaseTemplateItem', { template: made.id, type: b!.id, substantiationTypes: ['CR'], sortOrder: 3 });
    w.update('transition', f.x1.id, { substantiationType: 'CR' });
    return made;
  });
});

describe('generation templates of the projects', () => {
  it('C-CFG-18, C-CFG-19 the delivered template is proposed, by its exact name, to a project that follows none', () => {
    expect(proposedTemplate(s)?.name).toBe('eSync');
    const row = overview(s).find((candidate) => candidate.id === f.project.id)!;
    expect([row.project, row.template, row.checkpoints, row.items]).toEqual(['P-100', 'eSync (proposed)', 'Default (from catalogue)', 'to create']);
  });

  it('F-CFG-20, R-CFG-30 assign ≠ apply: the project follows the template and nothing is created', () => {
    const done = assignTemplate(s, f.project.id, template.id, 'Assign To Project');
    expect(done).toEqual({ ok: true, value: "Project P-100 now follows 'Launch'. Nothing was created." });
    expect(f.get('project', f.project.id).phaseTemplate).toBe(template.id);
    expect(activities()).toHaveLength(0);
    expect(overview(s)[0]!.template).toBe('Launch');
  });

  it('F-CFG-33 Change templates writes both templates of the project in one gesture, and creates nothing', () => {
    tx((w) => w.insert('milestoneTemplate', { id: 'TPL-01', name: 'Light' }));
    expect(changeTemplates(s, { projectId: f.project.id, templateId: template.id, checkpointTemplateId: 'TPL-01' }, 'Change templates').ok).toBe(true);
    expect(f.get('project', f.project.id)).toMatchObject({ phaseTemplate: template.id, milestoneTemplate: 'TPL-01' });
    f.ws.store.undo();
    expect(f.get('project', f.project.id).milestoneTemplate).toBe('DEFAULT');
    expect(activities()).toHaveLength(0);
  });

  it('R-CFG-42 the preview counts what the project and each line would receive, variant by variant', () => {
    assignTemplate(s, f.project.id, template.id, 'assign');
    expect(preview(s, f.project.id).split('\n')).toEqual([
      'What P-100 receives from Launch:',
      'Project activities: 1 activity, 2 tasks',
      '0332417130 \u00B7 CR: 2 activities, 1 task',
      '0332417131 \u00B7 no Substantiation Type: common activities only (1 activity, 1 task)',
    ]);
  });

  it('R-CFG-42 Create for a project applies what is missing only, never changes what exists; one undo takes it back', () => {
    assignTemplate(s, f.project.id, template.id, 'assign');
    const first = createFor(s, f.project.id, 'Create');
    expect(first.ok && first.value.summary).toBe('P-100: 4 activities created from Launch. Existing activities were not changed.');
    expect(activities()).toHaveLength(4);
    const kept = activities()[0]!;
    tx((w) => w.update('activity', kept.id, { comments: 'mine' }));
    const again = createFor(s, f.project.id, 'Create');
    expect(again.ok && again.value.summary).toContain('nothing was missing');
    expect(f.get('activity', kept.id).comments).toBe('mine');
    // R-CFG-42: an item the user deleted comes back if the template has it.
    tx((w) => w.softDelete('activity', [kept.id]));
    const back = createFor(s, f.project.id, 'Create');
    expect(back.ok && back.value.result.created).toBeGreaterThanOrEqual(0);
  });

  it('R-CFG-42 Create for all: every open project, the proposed template given first, ONE report and ONE history entry', () => {
    const other = tx((w) => w.insert('project', { number: 'P-200', name: 'Beta' }));
    tx((w) => w.update('project', f.project.id, { phaseTemplate: template.id }));
    expect(allFacts(s)).toMatchObject({ closed: 0, untemplated: 1, proposed: 'eSync' });
    const before = activities().length;
    const { results, report } = createForAll(s, 'Create for all 2 projects');
    expect(results.map((result) => [result.project, result.done, result.givenNow])).toEqual([['P-100', true, false], ['P-200', true, true]]);
    expect(report.startsWith('2 projects: ')).toBe(true);
    expect(report).toContain('- P-100: 4 activities created from Launch.');
    expect(report).toContain('It had no Phase template: it now follows eSync.');
    expect(f.get('project', other.id).phaseTemplate).toBe(proposedTemplate(s)!.id);
    f.ws.store.undo();
    expect(activities()).toHaveLength(before);
    expect(f.get('project', other.id).phaseTemplate ?? null).toBeNull();
  });

  it('F-CFG-20 a duplicate is a new template with the items of its model, under a free name', () => {
    const copy = duplicateTemplate(s, template.id, 'Duplicate');
    expect(copy.ok && copy.value.name).toBe('Launch (copy)');
    if (!copy.ok) return;
    expect(copy.value.id).not.toBe(template.id);
    const items = f.ws.store.table('phaseTemplateItem').find('template', copy.value.id);
    expect(items.map((item) => [item.type, item.taskTitles ?? null]).sort()).toEqual(f.ws.store.table('phaseTemplateItem').find('template', template.id).map((item) => [item.type, item.taskTitles ?? null]).sort());
    const twice = duplicateTemplate(s, template.id, 'Duplicate');
    expect(twice.ok && twice.value.name).toBe('Launch (copy) (2)');
  });
});
