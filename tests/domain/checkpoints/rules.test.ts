// The filters of the derived checkpoints (port of the Milestones part of
// Tst_ViewFilters), the working copy of their templates (rules of Ref_Gates
// and Dom_Rules), and the rules of an approval gate.
import { describe, expect, it } from 'vitest';
import { blockingGate, decisionProblem, gateProgress, lifecycleOf } from '../../../src/domain/checkpoints/approval';
import { derivedDef, evaluateIn, type DerivedRow } from '../../../src/domain/checkpoints/derived';
import { filterRows, rowOfProject, rowShown, showCount, showOf, toggledShow } from '../../../src/domain/checkpoints/filters';
import { DEFAULT_SHOWS, readCheckpointOptions } from '../../../src/domain/checkpoints/options';
import {
  addTemplate, defaultGates, deleteProblems, freeName, gateProblems, gatesOf, keepOfLevel, newGateId, nextPrefixedId, removeTemplate, requiredWithClosing, saveProblems, toggleRequired,
  type GateDraft, type TemplateCopy,
} from '../../../src/domain/checkpoints/templates';
import type { IsoDate } from '../../../src/domain/util/dates';
import { act, day, say } from './support';

const TODAY: IsoDate = '2026-11-07';
const gate = derivedDef('G-01', 'Gate A', true, 'MS', 'MS; REQA', 10);
const row = (project: string, scope: Parameters<typeof evaluateIn>[3]): DerivedRow => evaluateIn(gate, project, '', scope, TODAY, 28);
const ROWS = [
  row('P1', [act('MS', 'OPEN', day(TODAY, -3), null), act('REQA', 'CANCELLED', null, day(TODAY, -1))]),
  row('P1', [act('MS', 'COMPLETED', null, day(TODAY, -2)), act('REQA', 'COMPLETED', null, day(TODAY, -2))]),
  row('P2', [act('MS', 'OPEN', day(TODAY, 5), null)]),
  row('P2', []),
];

describe('the filters of the checkpoints view (R-PLN-58, R-PLN-60)', () => {
  it('R-PLN-60, R-SMX-95, C-SMX-82, C-DAT-46 a stored choice reads back; blank or unknown shows everything; clicking the shown choice comes back to everything', () => {
    expect([showOf(DEFAULT_SHOWS, 'late').code, showOf(DEFAULT_SHOWS, '').code, showOf(DEFAULT_SHOWS, '?').code]).toEqual(['LATE', 'ALL', 'ALL']);
    expect([toggledShow(DEFAULT_SHOWS, 'ALL', 'LATE'), toggledShow(DEFAULT_SHOWS, 'LATE', 'LATE'), toggledShow(DEFAULT_SHOWS, 'LATE', 'DONE')]).toEqual(['LATE', 'ALL', 'DONE']);
    expect(['ALL', 'LATE', 'SOON', 'MISSING', 'UNJUSTIFIED', 'DONE'].map((code) => say(`checkpoints.show.${code}`)))
      .toEqual(['All Milestones', 'Late', 'Due in 4 Weeks', 'Missing Required', 'Cancelled Without Justification', 'Done']);
  });

  it('R-PLN-60, F-SMX-42, R-SMX-95, C-SMX-83 keeps the rows of the choice and of the project, in their order', () => {
    expect(ROWS.map((r) => r.state)).toEqual(['late', 'done', 'soon', 'none']);
    const by = (code: string): boolean[] => ROWS.map((r) => rowShown(showOf(DEFAULT_SHOWS, code), r));
    expect(by('ALL')).toEqual([true, true, true, true]);
    expect(by('LATE')).toEqual([true, false, false, false]);
    expect(by('SOON')).toEqual([false, false, true, false]);
    expect(by('MISSING')).toEqual([false, false, true, true]);
    expect(by('UNJUSTIFIED')).toEqual([true, false, false, false]);
    expect(by('DONE')).toEqual([false, true, false, false]);
    expect([rowOfProject('', ROWS[0]!), rowOfProject(' p1 ', ROWS[0]!), rowOfProject('P2', ROWS[0]!)]).toEqual([true, true, false]);
    expect(filterRows(ROWS, showOf(DEFAULT_SHOWS, 'MISSING'), 'P2').map((r) => r.project)).toEqual(['P2', 'P2']);
  });

  it('R-PLN-58, F-PLN-40, C-PLN-67 the counters and the two lines above the rows, in the words of the pack', () => {
    expect(DEFAULT_SHOWS.map((show) => say(`checkpoints.show.${show.code}`))).toEqual(['All Milestones', 'Late', 'Due in 4 Weeks', 'Missing Required', 'Cancelled Without Justification', 'Done']);
    expect(['LATE', 'SOON', 'MISSING', 'UNJUSTIFIED', 'DONE'].map((code) => showCount(showOf(DEFAULT_SHOWS, code), ROWS))).toEqual([1, 1, 2, 1, 1]);
    expect(say('checkpoints.filterLine', { show: say('checkpoints.show.LATE'), project: say('checkpoints.project.all'), shown: 12, total: 45 }))
      .toBe('Show: Late  |  Project: All  |  12 of 45 Milestone(s)');
    expect(['LATE', 'SOON', 'MISSING', 'UNJUSTIFIED', 'DONE'].map((code, index) => `${say(`checkpoints.counter.${code}`)}: ${[3, 5, 2, 0, 10][index]}`).join('  |  '))
      .toBe('Late: 3  |  Due in 4 weeks: 5  |  Missing required: 2  |  Cancelled without justification: 0  |  Done: 10');
  });

  it('C-PLN-47, C-PLN-51 the options of a pack replace the thresholds and the choices; what it leaves out takes the default', () => {
    const read = readCheckpointOptions({ derived: { soonDays: 14 } });
    expect([read.derived?.soonDays, read.derived?.shows.length, read.derived?.templatePrefix, read.approval]).toEqual([14, 6, 'TPL-', undefined]);
    expect(readCheckpointOptions(undefined)).toEqual({});
  });
});

const g = (id: string, template: string, patch: Partial<GateDraft> = {}): GateDraft => ({ id, template, name: id, level: 'PROJECT', closing: 'MS', required: ['MS'], sort: 10, ...patch });
const COPY: TemplateCopy = { templates: [{ id: 'DEFAULT', name: 'Default' }, { id: 'TPL-02', name: 'Light' }], gates: [g('DEFAULT-01', 'DEFAULT'), g('DEFAULT-02', 'DEFAULT', { sort: 20, required: ['MS', 'REQA'] }), g('TPL-02-01', 'TPL-02')] };
const FACTS = { keys: ['PROJECT', 'TRANSITION'], label: (key: string) => (key === 'PROJECT' ? 'Project' : 'PN Level'), active: new Map([['MS', 'PROJECT'], ['REQA', 'PROJECT'], ['PMS', 'TRANSITION']]) };
const text = (lines: { key: string; params?: Record<string, unknown> }[]): string[] => lines.map((line) => say(line.key, line.params));

describe('the working copy of the templates (F-CFG-17..19, R-CFG-28, R-CFG-29)', () => {
  it('C-CFG-17 a new id is the prefix and one more than the highest; a new name is free', () => {
    expect([nextPrefixedId(['TPL-01', 'tpl-07', 'TPL-x', 'OTHER-99'], 'TPL-'), nextPrefixedId([], 'TPL-'), newGateId(COPY, 'DEFAULT')]).toEqual(['TPL-08', 'TPL-01', 'DEFAULT-03']);
    expect([freeName(['Light', 'light (2)'], 'Light'), freeName(['Other'], ' Light ')]).toEqual(['Light (3)', 'Light']);
  });

  it('F-CFG-17 a duplicate receives the checkpoints of its model, renumbered under its own id', () => {
    const { copy, id } = addTemplate(COPY, 'TPL-', 'Default', 'DEFAULT');
    expect([id, copy.templates.at(-1)]).toEqual(['TPL-03', { id: 'TPL-03', name: 'Default (2)' }]);
    expect(gatesOf(copy, id).map((gateOf) => [gateOf.id, gateOf.required])).toEqual([['TPL-03-01', ['MS']], ['TPL-03-02', ['MS', 'REQA']]]);
    expect(gatesOf(addTemplate(COPY, 'TPL-', 'Empty').copy, 'TPL-03')).toEqual([]);
    expect(removeTemplate(COPY, 'tpl-02')).toEqual({ templates: [COPY.templates[0]], gates: COPY.gates.slice(0, 2) });
  });

  it('F-CFG-18, R-CFG-29 the closing type is always required, first; a change of level keeps the active types of the level', () => {
    expect(requiredWithClosing('reqb; ms', 'ms')).toEqual(['MS', 'REQB']);
    const base = g('X', 'T', { required: ['MS', 'REQA'] });
    expect(toggleRequired(base, 'reqa').required).toEqual(['MS']);
    expect(toggleRequired(base, 'NEW').required).toEqual(['MS', 'REQA', 'NEW']);
    expect(toggleRequired(base, 'MS').required).toEqual(['MS', 'REQA']);
    expect(keepOfLevel(g('X', 'T', { required: ['MS', 'PMS'] }), 'TRANSITION', FACTS.active)).toMatchObject({ level: 'TRANSITION', closing: '', required: ['PMS'] });
  });

  it('R-CFG-28 Restore Defaults brings the delivered checkpoints back, the types no longer active at their level left out, sorted 10, 20…', () => {
    const restored = defaultGates('TPL-02', [{ name: 'One', level: 'PROJECT', closing: 'MS', required: ['MS', 'GONE', 'REQA'] }, { name: 'Two', level: 'TRANSITION', closing: 'GONE', required: ['GONE'] }], FACTS.active);
    expect(restored).toEqual([
      { id: 'TPL-02-01', template: 'TPL-02', name: 'One', level: 'PROJECT', closing: 'MS', required: ['MS', 'REQA'], sort: 10 },
      { id: 'TPL-02-02', template: 'TPL-02', name: 'Two', level: 'TRANSITION', closing: '', required: [], sort: 20 },
    ]);
  });

  it('R-CFG-29 lists every reason the checkpoints of a template do not stand', () => {
    const copy: TemplateCopy = { templates: COPY.templates, gates: [g('A', 'DEFAULT', { name: ' ' }), g('B', 'DEFAULT', { sort: 20, level: 'OTHER' }), g('C', 'DEFAULT', { sort: 30, name: 'Gate C', closing: 'PMS' })] };
    expect(text(gateProblems(copy, 'DEFAULT', FACTS))).toEqual([
      'Milestone 01 has no name.',
      "Milestone 02 (B): the level must be Project or PN Level, got 'OTHER'.",
      "Milestone 03 (Gate C): the Closing Activity must be an active type of level Project, got 'PMS'.",
    ]);
    expect(gateProblems(COPY, 'DEFAULT', FACTS)).toEqual([]);
    expect(say('checkpoints.problem.keepHeading', { name: 'Default' })).toBe("The Milestones of 'Default' cannot be kept:");
  });

  it('R-CFG-28 the copy is validated as a whole: names, ids, orphans', () => {
    const copy: TemplateCopy = { templates: [{ id: 'A', name: '' }, { id: 'B', name: 'Same' }, { id: 'C', name: 'same' }, { id: 'b', name: 'Other' }], gates: [g('Z-01', 'Z')] };
    expect(text(saveProblems(copy))).toEqual(['The template A has no name.', "Two templates are named 'same'.", 'The id b is used twice.', 'The Milestone Z-01 belongs to no template (Z).']);
    expect(saveProblems(COPY)).toEqual([]);
    expect(say('checkpoints.problem.saveHeading')).toBe('The Milestone templates cannot be saved:');
  });

  it('R-CFG-28 a template still followed, by living or deleted records, or the default one, cannot be deleted', () => {
    const stored = [{ id: 'DEFAULT', name: 'Default' }, { id: 'T1', name: 'Followed' }, { id: 'T2', name: 'Ghosts' }, { id: 'T3', name: 'Free' }];
    const use = (id: string) => ({ living: id === 'T1' ? 2 : 0, deleted: id === 'T2' ? 1 : 0 });
    expect(text(deleteProblems(stored, { templates: [], gates: [] }, use, 'DEFAULT'))).toEqual([
      'Default: the default template is given to the projects created without one.',
      'Followed: 2 project(s) follow it; give them another template first.',
      'Ghosts: it is followed by 1 deleted project(s): restore them (Setup > Restore Deleted...) and give them another template, or keep this one.',
    ]);
    expect(deleteProblems(stored, { templates: stored, gates: [] }, use, 'DEFAULT')).toEqual([]);
  });
});

describe('an approval gate', () => {
  const facts = { criteria: [{ met: true }, { met: false }], approvers: ['approved', 'pending'] as ('approved' | 'rejected' | 'pending')[] };

  it('counts what is met and who approved; ready when nothing is left', () => {
    expect(gateProgress(facts)).toEqual({ met: 1, criteria: 2, approved: 1, rejected: 0, approvers: 2, ready: false });
    expect(gateProgress({ criteria: [{ met: true }], approvers: ['approved'] }).ready).toBe(true);
    expect(gateProgress({ criteria: [], approvers: [] }).ready).toBe(true);
  });

  it('a decision asks for what its definition says: every criterion and approver, or a comment', () => {
    const approve = { key: 'approve', role: 'approved', needsAll: true };
    const conditions = { key: 'conditions', role: 'conditional', needsComment: true };
    expect(decisionProblem(approve, facts, '')?.code).toBe('GATE_CRITERIA_OPEN');
    expect(decisionProblem(approve, { ...facts, criteria: [{ met: true }] }, '')).toMatchObject({ code: 'GATE_APPROVERS_OPEN', params: { count: 1 } });
    expect(decisionProblem(approve, { criteria: [{ met: true }], approvers: ['approved'] }, '')).toBeNull();
    expect(decisionProblem(conditions, facts, '  ')?.code).toBe('GATE_COMMENT_REQUIRED');
    expect(decisionProblem(conditions, facts, 'Budget to confirm')).toBeNull();
    expect(decisionProblem({ key: 'defer', role: 'deferred' }, facts, '')).toBeNull();
  });

  it('a step is held by the first gate not passed among those of the steps before it', () => {
    const gates = [{ id: 'G1', name: 'Gate 1', step: 'S1', passed: true }, { id: 'G2', name: 'Gate 2', step: 'S2', passed: false }, { id: 'G3', name: 'Gate 3', step: 'S3', passed: false }];
    const steps = ['S1', 'S2', 'S3', 'S4'];
    expect([blockingGate(steps, gates, 'S1'), blockingGate(steps, gates, 'S2')]).toEqual([undefined, undefined]);
    expect([blockingGate(steps, gates, 'S3')?.id, blockingGate(steps, gates, 'S4')?.id, blockingGate(steps, gates, 'OTHER')]).toEqual(['G2', 'G2', undefined]);
  });

  it('the lifecycle is the steps in order, each followed by its gates; a gate without step comes first', () => {
    const line = lifecycleOf([{ id: 'S1' }, { id: 'S2' }], [{ id: 'G2', step: 'S2' }, { id: 'G0', step: '' }, { id: 'G1', step: 'S1' }]);
    expect(line.map((entry) => (entry.kind === 'step' ? entry.step.id : entry.gate.id))).toEqual(['G0', 'S1', 'G1', 'S2', 'G2']);
  });
});
