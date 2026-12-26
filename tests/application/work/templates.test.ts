// Applying a Phase Template through the store of a Tracker workspace (R-SCH-63..73, R-SCH-132..135).
import { beforeEach, describe, expect, it } from 'vitest';
import { RefusalError, type Rec } from '../../../src/domain/model/records';
import { refusalText } from '../../../src/application/i18n/i18n';
import { takeLineReports, type LineNote } from '../../../src/application/work/line-reports';
import { applicationText, applyChoices, applyTemplate } from '../../../src/application/work/templates';
import { trackerFixture, type TrackerFixture } from './support';

let f: TrackerFixture;
let template: Rec;
const tx = <T>(run: (w: Parameters<Parameters<TrackerFixture['ws']['store']['tx']>[1]>[0]) => T): T => f.ws.store.tx({ label: 'test' }, run);
const refusal = (run: () => unknown): { code: string; message: string } => {
  try { run(); } catch (error) { if (error instanceof RefusalError) return error.refusal; throw error; }
  throw new Error('expected a refusal');
};
const activities = (): Rec[] => f.ws.store.table('activity').all();
const tasksOf = (activity: Rec): string[] => f.ws.store.table('task').find('activity', activity.id).map((task) => String(task.title));

beforeEach(async () => {
  f = await trackerFixture();
  const [a, b, c] = f.partTypes;
  tx((w) => {
    for (const type of [...f.projectTypes, ...f.partTypes]) w.update('activityType', type.id, { predecessors: [], taskTemplate: null, defaultLeadTime: 10 });
    w.update('activityType', a!.id, { taskTemplate: 'Type task' });
    w.update('transition', f.x1.id, { substantiationType: 'CR' });
  });
  template = tx((w) => {
    const made = w.insert('phaseTemplate', { name: 'Launch' });
    w.insert('phaseTemplateItem', { template: made.id, type: f.projectTypes[0]!.id, taskTitles: 'Kick|Plan', sortOrder: 1 });
    w.insert('phaseTemplateItem', { template: made.id, type: a!.id, sortOrder: 2 });
    w.insert('phaseTemplateItem', { template: made.id, type: b!.id, taskTitles: 'Order', leadTime: 25, predecessors: [a!.id], sortOrder: 3 });
    w.insert('phaseTemplateItem', { template: made.id, type: c!.id, substantiationTypes: ['CR'], sortOrder: 4 });
    w.update('project', f.project.id, { phaseTemplate: made.id });
    return made;
  });
});

describe('applying a template (F-SCH-38, R-SCH-70, R-SCH-132, R-SCH-133)', () => {
  it('R-SCH-132, R-SCH-133 creates what is missing on the project and on each open line, with the checklist, lead time and own predecessors of the elements', () => {
    const [a, b, c] = f.partTypes;
    const result = applyTemplate(f.services, { projectId: f.project.id });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // The project step, A and B on both PN Levels, C on the CR one only.
    expect(result.value.created).toBe(6);
    expect(result.value.subItems).toBe(4);
    const kickoff = activities().find((rec) => rec.type === f.projectTypes[0]!.id && !rec.transition)!;
    expect(tasksOf(kickoff)).toEqual(['Kick', 'Plan']);
    const onX1 = activities().filter((rec) => rec.transition === f.x1.id);
    expect(onX1.map((rec) => rec.type).sort()).toEqual([a!.id, b!.id, c!.id].sort());
    expect(activities().filter((rec) => rec.transition === f.x2.id).map((rec) => rec.type).sort()).toEqual([a!.id, b!.id].sort());
    const second = onX1.find((rec) => rec.type === b!.id)!;
    expect([second.leadTime, second.predecessors, tasksOf(second)]).toEqual([25, [a!.id], ['Order']]);
    // R-SCH-133: the checklist of the element in place of that of the type, even when it is empty.
    expect(tasksOf(onX1.find((rec) => rec.type === a!.id)!)).toEqual([]);
    // R-SCH-72, V-166: the PN Level without Substantiation Type is told what waits, in the words of the workbook (Dom_Phases.UntypedPartNote).
    expect(result.value.notes).toEqual([
      'P-100 / 0332417131: no Substantiation Type, so 1 activity of the template reserved to Substantiation Types (CR) waits for one. Give the PN Level its Substantiation Type, then Apply To Project again.',
    ]);
    const text = applicationText(f.services, result.value);
    expect(text.startsWith("Phase Template 'Launch' applied to project P-100.\n\n6 activities created, with 4 task(s).\nExisting activities are left as they are.\n\nCreated:\n- P-100 - ")).toBe(true);
    expect(f.ws.store.undoStack().at(-1)?.label).toBe('Apply Launch');
    // R-SCH-70: applying again creates nothing and touches nothing.
    const again = applyTemplate(f.services, { projectId: f.project.id });
    expect(again.ok && again.value.created).toBe(0);
    // One gesture: one undo removes everything the application created.
    f.ws.store.undo();
    expect(activities()).toHaveLength(0);
    expect(f.ws.store.table('task').all()).toHaveLength(0);
  });

  it('F-SCH-38 a project that follows no template receives the one chosen and follows it from then on, in one gesture; without a choice it says so in words of the application', () => {
    tx((w) => w.update('project', f.project.id, { phaseTemplate: null }));
    expect(applyChoices(f.services).projects.find((project) => project.id === f.project.id)?.followed).toBe('');
    expect(applyChoices(f.services).templates.find((one) => one.id === template.id)?.name).toBe('Launch');
    const without = applyTemplate(f.services, { projectId: f.project.id });
    expect(without.ok ? '' : refusalText(f.ws.i18n, without.refusal)).toBe('P-100 follows no Phase Template: choose the one to apply.');
    const missing = applyTemplate(f.services, { projectId: f.project.id, templateId: 'PTPL-99' });
    expect(missing.ok ? '' : refusalText(f.ws.i18n, missing.refusal)).toBe("The Phase Template 'PTPL-99' no longer exists.");
    const before = f.ws.store.undoStack().length;
    const done = applyTemplate(f.services, { projectId: f.project.id, templateId: template.id });
    expect(done.ok && done.value.created).toBe(6);
    expect(f.ws.store.table('project').get(f.project.id)?.phaseTemplate).toBe(template.id);
    expect(f.ws.store.undoStack()).toHaveLength(before + 1);
    f.ws.store.undo();
    expect([activities().length, f.ws.store.table('project').get(f.project.id)?.phaseTemplate ?? null]).toEqual([0, null]);
  });

  it('F-SCH-38 a deleted project is not offered (Ref_Phases.ChooseProject V-156)', () => {
    f.ws.store.softDelete('project', [f.project.id], { label: 'Delete' });
    expect(applyChoices(f.services).projects.some((project) => project.id === f.project.id)).toBe(false);
  });

  it('R-SCH-134 own predecessors that would close a loop are refused: the item is created with those of its type', () => {
    const [a, b] = f.partTypes;
    tx((w) => w.update('activityType', a!.id, { predecessors: [b!.id] }));
    const result = applyTemplate(f.services, { projectId: f.project.id });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const second = activities().find((rec) => rec.transition === f.x1.id && rec.type === b!.id)!;
    expect(second.predecessors ?? []).toEqual([]);
    expect(result.value.notes.some((note) => note.includes('created with the predecessors of its type') && note.includes('loop'))).toBe(true);
  });

  it('R-SCH-37 (Tst_Phases, AcceptOwnTexts) of the own predecessors that loop together, the last one of the template is refused, the first is written', () => {
    const [a, b, c] = f.partTypes;
    const [first] = f.ws.store.table('phaseTemplateItem').all().filter((rec) => rec.template === template.id && rec.type === a!.id);
    // In the template A waits for C and B waits for A; the catalogue has C wait for B since: together they loop.
    tx((w) => w.update('phaseTemplateItem', first!.id, { predecessors: [c!.id] }));
    tx((w) => w.update('activityType', c!.id, { predecessors: [b!.id] }));
    const result = applyTemplate(f.services, { projectId: f.project.id });
    if (!result.ok) throw new Error(result.refusal.message);
    const own = (type: Rec) => activities().filter((rec) => rec.type === type.id).map((rec) => rec.predecessors ?? []);
    expect(own(a!)).toEqual([[c!.id], [c!.id]]);
    expect(own(b!)).toEqual([[], []]);
    expect(result.value.notes.filter((note) => note.includes('would make a loop'))).toHaveLength(2);
  });

  it('R-SCH-112, R-SCH-135 a new line of a project that follows a template receives its items in the same commit', () => {
    const part = tx((w) => w.insert('part', { number: '0332417139', description: 'Cover' }));
    const level = tx((w) => w.insert('transition', { project: f.project.id, part: part.id, substantiationType: 'CR' }));
    const mine = activities().filter((rec) => rec.transition === level.id);
    expect(mine).toHaveLength(3);
    expect(activities().some((rec) => !rec.transition)).toBe(false);
    f.ws.store.undo();
    expect(f.ws.store.table('transition').get(level.id)).toBeUndefined();
    expect(activities()).toHaveLength(0);
    // A line created closed receives nothing.
    const closed = tx((w) => w.insert('transition', { project: f.project.id, part: part.id, status: 'CANCELLED' }));
    expect(activities().filter((rec) => rec.transition === closed.id)).toHaveLength(0);
  });
});

describe('what a new line received, said once it is saved (R-SCH-135, V-166)', () => {
  const said = (run: () => void): LineNote[] => {
    const out: LineNote[] = [];
    const stop = f.ws.store.subscribe((change) => out.push(...takeLineReports(f.services, change)));
    run();
    stop();
    return out;
  };
  const part = (number: string): Rec => tx((w) => w.insert('part', { number, description: 'Cover' }));

  it('R-SCH-135 one PN Level: its activities and tasks, and what waits for a Substantiation Type', () => {
    const [one, other] = [part('0332417139'), part('0332417140')];
    expect(said(() => tx((w) => w.insert('transition', { project: f.project.id, part: one.id, substantiationType: 'CR' }))))
      .toEqual([{ text: "P-100 / 0332417139: 3 activities and 1 tasks of the Phase Template 'Launch'.", brief: true }]);
    expect(said(() => tx((w) => w.insert('transition', { project: f.project.id, part: other.id }))))
      .toEqual([{ text: "P-100 / 0332417140: 2 activities and 1 tasks of the Phase Template 'Launch'. 1 activity of 'Launch' waits for a Substantiation Type.", brief: true }]);
  });

  it('R-SCH-135 several PN Levels of one gesture (Add Parts, an import) are said in one note', () => {
    const parts = [part('0332417139'), part('0332417140')];
    expect(said(() => tx((w) => { for (const one of parts) w.insert('transition', { project: f.project.id, part: one.id }); })))
      .toEqual([{ text: "PN Levels created, with the activities of the project's Phase Template; 2 without Substantiation Type received the common activities only.", brief: true }]);
  });

  it('R-SCH-135 what was skipped or refused is a warning; a write that was only tried says nothing', () => {
    const [a, b] = f.partTypes;
    const one = part('0332417139');
    tx((w) => { w.update('activityType', a!.id, { predecessors: [b!.id] }); w.update('activityType', f.partTypes[2]!.id, { isActive: false }); });
    f.ws.store.probe((w) => { w.insert('transition', { project: f.project.id, part: one.id }); });
    const reports = said(() => tx((w) => w.insert('transition', { project: f.project.id, part: one.id })));
    expect(reports).toHaveLength(2);
    expect(reports[1]!.level).toBe('warning');
    expect(reports[1]!.text).toContain('The Phase Template of the project could not give everything to the new PN Levels:\n\nP-100 / 0332417139: P-100 / 0332417139 - ');
    expect(reports[1]!.text).toContain(': created with the predecessors of its type; those of the template were refused (they would make a loop: ');
    expect(reports[1]!.text).toContain(`P-100 / 0332417139: ${String(f.partTypes[2]!.name)} (${f.partTypes[2]!.id}): inactive in the catalogue.`);
  });
});

describe('rules of the templates (R-SCH-64..68)', () => {
  it('R-SCH-64 a template has a unique name and is not deleted while a project follows it', () => {
    expect(refusal(() => tx((w) => w.insert('phaseTemplate', { name: ' launch ' }))).code).toBe('WORK_TEMPLATE_NAME_TAKEN');
    expect(refusal(() => tx((w) => w.remove('phaseTemplate', template.id))).code).toBe('WORK_TEMPLATE_FOLLOWED');
  });

  it('R-SCH-65, R-SCH-66, R-SCH-67 an element comes once per overlapping values and keeps only what differs from its type', () => {
    const [a, b] = f.partTypes;
    expect(refusal(() => tx((w) => w.insert('phaseTemplateItem', { template: template.id, type: a!.id, substantiationTypes: ['CR'] }))).code).toBe('WORK_TEMPLATE_TYPE_TWICE');
    expect(refusal(() => tx((w) => w.insert('phaseTemplateItem', { template: template.id, type: f.projectTypes[1]!.id, substantiationTypes: ['CR'] }))).code).toBe('WORK_TEMPLATE_SUBSET_ROOT');
    const other = tx((w) => w.insert('phaseTemplate', { name: 'Other' }));
    const item = tx((w) => w.insert('phaseTemplateItem', { template: other.id, type: b!.id, leadTime: 10, predecessors: [] }));
    expect(f.get('phaseTemplateItem', item.id).leadTime ?? null).toBeNull();
    expect(refusal(() => tx((w) => w.update('phaseTemplateItem', item.id, { predecessors: [b!.id] }))).code).toBe('WORK_PREDECESSOR_SELF');
  });

  it('R-SCH-64, R-SCH-65, R-SCH-66 says each refusal in the words of the Tracker (Dom_Phases.NameProblem, DeleteProblem, SubstTypesProblem, AddTypeProblem)', () => {
    const [a, , c] = f.partTypes;
    const said = (run: Parameters<typeof tx>[0]): string => {
      const outcome = f.ws.store.tryTx({ label: 'test' }, run);
      return outcome.ok ? '' : refusalText(f.ws.i18n, outcome.refusal);
    };
    const item = (values: Record<string, unknown>) => said((w) => w.insert('phaseTemplateItem', { template: template.id, ...values }));
    expect(said((w) => w.insert('phaseTemplate', { name: ' launch ' }))).toBe("A Phase Template is already named 'Launch'. Choose another name.");
    expect(said((w) => w.insert('phaseTemplate', { name: ' ' }))).toBe('A Phase Template needs a name.');
    expect(said((w) => w.insert('phaseTemplate', { name: 'ptpl-07' }))).toBe("'ptpl-07' reads as a Phase Template id (PTPL-nn). Choose another name.");
    expect(said((w) => w.remove('phaseTemplate', template.id)))
      .toBe("'Launch': 1 project(s) follow it. Give them another Phase Template, or none, first (project form, or Phase Template column of the Project Schedule).");
    expect(item({ type: null })).toBe('An activity of a Phase Template needs an activity type.');
    expect(item({ type: f.projectTypes[1]!.id, substantiationTypes: ['CR'] })).toBe('A Project activity is created once, for the project: leave its Substantiation Types empty.');
    const values = f.ws.lists.values('SUBSTANTIATION_TYPE').map((value) => value.value).join(', ');
    expect(item({ type: f.partTypes[3]!.id, substantiationTypes: 'CR; x, y' }))
      .toBe(`Substantiation Types: 'x', 'y' not in the list of Substantiation Types (${values}). Separate the values with ';', or leave it empty for all.`);
    const once = 'a type comes once per Substantiation Type. Give each activity of this type its own Substantiation Types, that do not overlap (empty means all).';
    expect(item({ type: c!.id, substantiationTypes: ['CR'] })).toBe(`'${c!.id}' is already in the template for CR: ${once}`);
    expect(item({ type: a!.id })).toBe(`'${a!.id}' is already in the template for every Substantiation Type: ${once}`);
  });

  it('R-SCH-65 takes the values as they are typed: separated by ; or , each once, in the spelling of the list', () => {
    const other = tx((w) => w.insert('phaseTemplate', { name: 'Typed' }));
    const made = tx((w) => w.insert('phaseTemplateItem', { template: other.id, type: f.partTypes[2]!.id, substantiationTypes: 'cram, cr;CR' }));
    expect(f.get('phaseTemplateItem', made.id).substantiationTypes).toEqual(['CRAM', 'CR']);
  });
});
