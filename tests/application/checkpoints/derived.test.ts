// The derived checkpoints of a Tracker workspace (Milestones): read from the
// store, never stored; missing activities created; templates assigned and
// edited as a working copy saved in one gesture.
import { beforeEach, describe, expect, it } from 'vitest';
import { addMissing, addMissingText, assignToProjectsWithout, detailText, missingWithTemplate, readDerived, checkpointState, followedTemplates } from '../../../src/application/checkpoints/derived';
import { copyProblems, loadCopy, restoredGates, saveCopy } from '../../../src/application/checkpoints/template-editor';
import { createI18n, refusalText } from '../../../src/application/i18n/i18n';
import { addTemplate, gatesOf, removeTemplate } from '../../../src/domain/checkpoints/templates';
import { say } from '../../domain/checkpoints/support';
import { trackerFixture, type TrackerFixture } from '../work/support';

let f: TrackerFixture;
const rows = () => readDerived(f.ws)!.rows;
const first = () => f.ws.store.table('milestone').find('template', 'DEFAULT').sort((a, b) => Number(a.sortOrder) - Number(b.sortOrder))[0]!;

beforeEach(async () => { f = await trackerFixture(); });

describe('derived checkpoints of a workspace (F-PLN-39..48, R-PLN-54..63)', () => {
  it('C-CFG-16, C-PLN-44, C-PLN-46, R-PLN-54 a project follows the default template: 7 delivered checkpoints, project ones once, line ones on each line', () => {
    expect(f.ws.store.table('milestone').find('template', 'DEFAULT')).toHaveLength(7);
    const view = readDerived(f.ws)!;
    const levels = new Map<string, number>();
    for (const row of view.rows) levels.set(row.lineId === '' ? 'project' : row.lineId, (levels.get(row.lineId === '' ? 'project' : row.lineId) ?? 0) + 1);
    const perLine = f.ws.store.table('milestone').find('template', 'DEFAULT').filter((rec) => rec.level !== 'PROJECT').length;
    expect(levels.get('project')).toBe(7 - perLine);
    expect([levels.get(f.x1.id), levels.get(f.x2.id)]).toEqual([perLine, perLine]);
    expect(view.options.soonDays).toBe(28);
    expect(view.today).toBe('2027-01-15');
  });

  it('R-PLN-56, R-PLN-63 the state is computed from the activities at each reading, never stored', () => {
    const milestone = first();
    const closing = String(milestone.closingType);
    const key = rows().find((row) => row.def.id === milestone.id)!.key;
    const stateOf = () => rows().find((row) => row.key === key)!.state;
    expect(stateOf()).toBe('none');
    const line = milestone.level === 'PROJECT' ? {} : { transition: f.x1.id };
    const activity = f.activity({ type: closing, ...line, forecastedCompletionDate: '2027-01-10' });
    expect(stateOf()).toBe('late');
    f.ws.store.tx({ label: 't' }, (w) => w.update('activity', activity.id, { forecastedCompletionDate: '2027-02-01' }));
    expect(stateOf()).toBe('soon');
    f.ws.store.tx({ label: 't' }, (w) => w.update('activity', activity.id, { forecastedCompletionDate: '2027-06-01' }));
    expect(stateOf()).toBe('open');
    expect(f.ws.store.entityDef('milestone')?.fields.some((field) => field.key === 'state')).toBe(false);
    expect(detailText(f.ws, rows().find((row) => row.key === key)!)).toContain(String(milestone.name));
  });

  it('F-PLN-39 the list names its lines and its types as the Milestones sheet does: "number - name", the names of the types separated by a comma (Gat_View.SheetValues)', () => {
    const type = (code: string): string => String(f.ws.store.table('activityType').get(code)?.name);
    const own = rows().find((row) => row.lineId === '' && row.def.required.length > 1)!;
    const project = f.ws.store.table('project').get(own.projectId)!;
    expect(own.projectText).toBe(`${String(project.number)} - ${String(project.name)}`);
    expect(own.lineText).toBe('');
    expect(own.missingNames).toBe(own.missing.map(type).join(', '));
    expect(own.missingNames).not.toContain(own.missing[0]);
    expect(own.unjustifiedNames).toBe('');
    const line = rows().find((row) => row.lineId === f.x1.id && row.def.required.length > 0)!;
    const part = f.ws.store.table('part').get(String(f.x1.part))!;
    expect(line.lineText).toBe(`${String(part.number)} - ${String(part.description)}`);
    // The codes compared by the gestures and the filters stay what they were.
    expect([line.project, line.line]).toEqual([String(project.number), String(part.number)]);
    f.activity({ type: line.def.required[0], transition: f.x1.id, status: 'Cancelled' });
    expect(rows().find((row) => row.key === line.key)!.unjustifiedNames).toBe(type(line.def.required[0]!));
  });

  it('F-PLN-46 the template each living project follows is read to announce the one just chosen', () => {
    const followed = followedTemplates(f.ws);
    expect([...followed.values()].every((template) => template === 'DEFAULT')).toBe(true);
    expect(followed.size).toBe(f.ws.store.table('project').count());
  });

  it('F-PLN-48 the state of one checkpoint on demand, by ids or by the codes shown; blank when the project does not hold it', () => {
    const row = rows().find((candidate) => candidate.lineId === f.x1.id)!;
    expect(checkpointState(f.ws, row.projectId, row.def.id, row.lineId)).toBe(row.state);
    expect(checkpointState(f.ws, ` ${row.project.toLowerCase()} `, row.def.id, row.line.toLowerCase())).toBe(row.state);
    const own = rows().find((candidate) => candidate.lineId === '')!;
    expect(checkpointState(f.ws, own.projectId, own.def.id)).toBe(own.state);
    expect(checkpointState(f.ws, own.projectId, 'UNKNOWN')).toBe('');
    expect(checkpointState(f.ws, 'no such project', own.def.id)).toBe('');
  });

  it('F-PLN-44, R-PLN-61 Add Missing Activities creates the required activities a checkpoint lacks, in one gesture, and says what it did', () => {
    const milestone = first();
    const row = rows().find((candidate) => candidate.def.id === milestone.id)!;
    expect(row.missing.length).toBeGreaterThan(0);
    const before = f.ws.store.table('activity').count();
    const done = addMissing(f.ws, row.key, 'Add Missing Activities');
    expect(done.ok).toBe(true);
    if (!done.ok) return;
    expect(done.value.created.length + done.value.refused.length).toBe(row.missing.length);
    expect(f.ws.store.table('activity').count()).toBe(before + done.value.created.length);
    expect(addMissingText(f.ws, done.value)).toContain(String(done.value.created.length));
    expect(rows().find((candidate) => candidate.key === row.key)!.missing.length).toBe(done.value.refused.length);
    f.ws.store.undo();
    expect(f.ws.store.table('activity').count()).toBe(before);
    expect(addMissing(f.ws, 'nope|x|y', 'Add').ok).toBe(false);
  });

  it('F-PLN-45, R-PLN-62 Check Milestone Template says what a project would miss with a template, without changing anything', () => {
    const check = missingWithTemplate(f.ws, f.project.id);
    expect(check.ok).toBe(true);
    if (!check.ok) return;
    expect(check.value.missing).toBeGreaterThan(0);
    expect(check.value.text).toContain("With this Milestone template");
    expect(f.ws.store.table('activity').count()).toBe(0);
  });

  it('F-CFG-19 Assign To Projects gives the template to the living projects that follow none, and only to them', () => {
    const other = f.ws.store.tx({ label: 't' }, (w) => {
      w.insert('milestoneTemplate', { id: 'TPL-01', name: 'Light' });
      const made = w.insert('project', { number: 'P-200', name: 'Beta' });
      w.update('project', made.id, { milestoneTemplate: null });
      return made;
    });
    expect(f.ws.store.table('project').get(other.id)!.milestoneTemplate ?? null).toBeNull();
    const done = assignToProjectsWithout(f.ws, 'TPL-01', 'Assign To Projects');
    expect(done).toEqual({ ok: true, value: 1 });
    expect(f.ws.store.table('project').get(other.id)!.milestoneTemplate).toBe('TPL-01');
    expect(f.ws.store.table('project').get(f.project.id)!.milestoneTemplate).toBe('DEFAULT');
    expect(say('checkpoints.templates.assigned', { count: 1, name: 'Light' })).toBe("1 project(s) now follow 'Light'.");
  });
});

describe('the working copy of the checkpoint templates (F-CFG-17, F-CFG-18, R-CFG-28..29)', () => {
  it('F-CFG-17, C-PLN-45 loads the stored templates, saves a duplicate and its checkpoints in ONE gesture, undone in one step', () => {
    const copy = loadCopy(f.ws);
    expect(copy.templates.map((template) => template.id)).toEqual(['DEFAULT']);
    expect(gatesOf(copy, 'DEFAULT')).toHaveLength(7);
    const { copy: next, id } = addTemplate(copy, 'TPL-', 'Default (from catalogue)', 'DEFAULT');
    expect(id).toBe('TPL-01');
    expect(copyProblems(f.ws, next)).toBe('');
    const saved = saveCopy(f.ws, next, 'Milestone Templates');
    expect(saved).toMatchObject({ ok: true, value: { templates: 1, gates: 7, removed: 0 } });
    expect(f.ws.store.table('milestone').find('template', 'TPL-01').map((rec) => rec.id).sort()[0]).toBe('TPL-01-01');
    expect(say('checkpoints.templates.saved')).toBe('Milestone templates saved.');
    f.ws.store.undo();
    expect(f.ws.store.table('milestoneTemplate').count()).toBe(1);
    expect(f.ws.store.table('milestone').count()).toBe(7);
  });

  it('R-CFG-28, R-CFG-29 a copy that does not stand is refused as a whole, every reason listed; nothing is written', () => {
    const copy = loadCopy(f.ws);
    const broken = { templates: [...copy.templates, { id: 'TPL-01', name: '' }], gates: copy.gates.map((gate, index) => (index === 0 ? { ...gate, name: '' } : gate)) };
    const text = copyProblems(f.ws, broken);
    expect(text).toContain('The Milestone templates cannot be saved:');
    expect(text).toContain('- The template TPL-01 has no name.');
    expect(text).toContain('has no name.');
    const saved = saveCopy(f.ws, broken, 'Milestone Templates');
    expect(saved.ok).toBe(false);
    if (!saved.ok) expect(saved.refusal.message).toBe(text);
    expect(f.ws.store.table('milestoneTemplate').count()).toBe(1);
  });

  it('R-CFG-28 two templates never carry the same name, case and spaces aside, whatever the way in; names may be exchanged in one save', () => {
    expect(saveCopy(f.ws, addTemplate(loadCopy(f.ws), 'TPL-', 'Light', 'DEFAULT').copy, 'save').ok).toBe(true);
    const twin = f.ws.store.tryTx({ label: 'paste' }, (w) => w.insert('milestoneTemplate', { name: ' light ' }));
    expect(twin.ok).toBe(false);
    if (!twin.ok) expect(refusalText(createI18n({ locale: 'en', labels: f.ws.config.pack().labels }), twin.refusal)).toBe("- Two templates are named 'light'.");
    const copy = loadCopy(f.ws);
    const [first, second] = copy.templates.map((template) => template.name);
    const exchanged = { ...copy, templates: copy.templates.map((template) => ({ ...template, name: template.name === first ? second! : first! })) };
    expect(saveCopy(f.ws, exchanged, 'save')).toMatchObject({ ok: true, value: { templates: 2 } });
    expect(loadCopy(f.ws).templates.map((template) => template.name).sort()).toEqual([first, second].sort());
    f.ws.store.undo();
    expect(loadCopy(f.ws).templates).toEqual(copy.templates);
  });

  it('R-CFG-28 the default template and a template still followed cannot be deleted; a free one goes with its checkpoints', () => {
    const { copy } = addTemplate(loadCopy(f.ws), 'TPL-', 'Light', 'DEFAULT');
    expect(saveCopy(f.ws, copy, 'save').ok).toBe(true);
    const withoutDefault = removeTemplate(loadCopy(f.ws), 'DEFAULT');
    const refused = saveCopy(f.ws, withoutDefault, 'save');
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.refusal.message).toContain('These templates cannot be deleted:');
    const done = saveCopy(f.ws, removeTemplate(loadCopy(f.ws), 'TPL-01'), 'save');
    expect(done).toMatchObject({ ok: true, value: { removed: 8 } });
    expect(f.ws.store.table('milestone').find('template', 'TPL-01')).toHaveLength(0);
  });

  it('R-CFG-28 Restore Defaults gives back the delivered checkpoints of the catalogue, under the id of the template', () => {
    const restored = restoredGates(f.ws, 'TPL-09');
    expect(restored).toHaveLength(7);
    expect([restored[0]!.id, restored[0]!.sort, restored[6]!.sort]).toEqual(['TPL-09-01', 10, 70]);
    expect(restored.map((gate) => gate.name)).toEqual(f.ws.store.table('milestone').find('template', 'DEFAULT').sort((a, b) => Number(a.sortOrder) - Number(b.sortOrder)).map((rec) => rec.name));
  });
});
