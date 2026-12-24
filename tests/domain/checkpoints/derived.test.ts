// Port of tests/Tst_Gates.bas (the VBA is the oracle): the state of a derived
// checkpoint, its required types, the scopes of a project, counters and sort.
import { describe, expect, it } from 'vitest';
import {
  countDistinct, countState, creatableCodes, derivedDef, evaluateIn, evaluateProject, holdsCode, requiredStateOf, sortRows, splitCodes, stateOf, stateRank,
  type DerivedRow, type ScopeItem, chosenTemplate,
} from '../../../src/domain/checkpoints/derived';
import type { IsoDate } from '../../../src/domain/util/dates';
import { act, cancels, closes, day, say } from './support';

const TODAY: IsoDate = '2026-11-07';
const d = (offset: number): IsoDate => day(TODAY, offset);
const projectGate = derivedDef('G-01', 'Gate A', true, 'MS', 'MS; REQA, REQB', 10);
const evaluate = (scope: ScopeItem[], gate = projectGate): DerivedRow => evaluateIn(gate, 'P1', '', scope, TODAY, 28);

describe('codes and statuses (R-PLN-54, R-PLN-57)', () => {
  it('R-PLN-57 splits codes on ; and , upper case, each once, in order', () => {
    expect(splitCodes(' a; B,a ,, c ')).toEqual(['A', 'B', 'C']);
    expect(holdsCode('A;B;C', 'b')).toBe(true);
    expect(holdsCode('A;BC', 'B')).toBe(false);
    expect(holdsCode('', 'A')).toBe(false);
    expect(projectGate.required).toEqual(['MS', 'REQA', 'REQB']);
  });

  it('R-PLN-57, C-PLN-54 reads the required list once, in its order; a blank list requires nothing; no sort order ranks last', () => {
    expect([derivedDef('G', 'g', true, '', '').sort, derivedDef('G', 'g', true, '', '', 'x').sort, derivedDef('G', 'g', true, '', '', 30).sort, derivedDef('G', 'g', true, '', '', -4).sort]).toEqual([999999, 999999, 30, 0]);
    const gate = derivedDef('G-09', 'Messy', true, 'MS', ' reqb, ReqA ;reqb,, ms ', 10);
    expect(gate.required).toEqual(['REQB', 'REQA', 'MS']);
    const scope = [act('REQA', 'COMPLETED', d(-2), d(-2))];
    const r = evaluate(scope, gate);
    expect([r.total, r.closedCount, r.missing, r.closed]).toEqual([3, 1, ['REQB', 'MS'], ['REQA']]);
    expect(evaluate(scope, gate).missing).toEqual(['REQB', 'MS']);
    const none = evaluate(scope, derivedDef('G-10', 'Nothing required', true, 'MS', ' ;, ', 20));
    expect([none.total, none.missing]).toEqual([0, []]);
  });

  it('R-PLN-55 statuses close and cancel through their roles, historical spellings included', () => {
    expect([closes('Completed'), closes(' complete '), closes('CANCELED'), closes('IN PROGRESS'), closes(undefined)]).toEqual([true, true, true, false, false]);
    expect([cancels('Cancelled'), cancels('COMPLETED')]).toEqual([true, false]);
  });
});

describe('the state of a checkpoint (R-PLN-56)', () => {
  it('R-PLN-56, C-PLN-48 orders the states: no closing item, done, undated, late, due soon (28 days included), open', () => {
    expect(stateOf(false, true, d(-5), TODAY, 28)).toBe('none');
    expect(stateOf(true, true, d(-5), TODAY, 28)).toBe('done');
    expect(stateOf(true, false, null, TODAY, 28)).toBe('undated');
    expect(stateOf(true, false, d(-1), TODAY, 28)).toBe('late');
    expect(stateOf(true, false, TODAY, TODAY, 28)).toBe('soon');
    expect(stateOf(true, false, d(28), TODAY, 28)).toBe('soon');
    expect(stateOf(true, false, d(29), TODAY, 28)).toBe('open');
    expect([stateRank('late'), stateRank('done')]).toEqual([1, 6]);
    // The threshold is the one of the pack: nothing is hard-coded.
    expect(stateOf(true, false, d(10), TODAY, 7)).toBe('open');
    expect(['late', 'soon', 'undated', 'open', 'done', 'none'].map((state) => say(`checkpoints.state.${state}`)))
      .toEqual(['Late', 'Due Soon', 'Undated', 'Open', 'Done', 'No Closing Activity']);
  });

  it('R-PLN-57 an empty scope has no closing item and misses every required type', () => {
    let r = evaluate([]);
    expect([r.state, r.total, r.closedCount, r.missing, r.date]).toEqual(['none', 3, 0, ['MS', 'REQA', 'REQB'], null]);
    expect(requiredStateOf(r, 'REQA')).toBe('missing');
    r = evaluate([act('ZZZ', 'OPEN', d(3), null), act('', 'OPEN', d(3), null)]);
    expect(r.state).toBe('none');
  });

  it('R-PLN-55 a closed checkpoint is dated by Completed On, else by the forecast', () => {
    let r = evaluate([act('MS', 'COMPLETED', d(5), d(-40))]);
    expect([r.state, r.date, r.daysLate, r.missing, r.closedCount]).toEqual(['done', d(-40), 0, ['REQA', 'REQB'], 1]);
    r = evaluate([act('MS', 'COMPLETED', d(-3), null)]);
    expect(r.date).toBe(d(-3));
  });

  it('R-PLN-56 late counts its days; no date or an unreadable one is undated; a far date is open', () => {
    const late = evaluate([act('MS', 'IN PROGRESS', d(-10), null)]);
    expect([late.state, late.daysLate]).toEqual(['late', 10]);
    expect(evaluate([act('MS', 'OPEN', null, null)]).state).toBe('undated');
    expect(evaluate([act('MS', 'OPEN', d(60), null)]).state).toBe('open');
  });

  it('R-PLN-55 several closing items: closed only when ALL are, dated by the LATEST', () => {
    const r = evaluate([act('MS', 'COMPLETED', null, d(-5)), act('MS', 'OPEN', d(40), null)]);
    expect([r.state, r.date]).toEqual(['open', d(40)]);
  });

  it('R-PLN-57, C-PLN-49, C-PLN-55 a cancelled required type counts as closed, and is listed without justification', () => {
    let r = evaluate([act('MS', 'OPEN', d(10), null), act('REQA', 'CANCELLED', null, d(-2))]);
    expect([r.closedCount, r.unjustified, requiredStateOf(r, 'REQA'), r.missing]).toEqual([1, ['REQA'], 'unjustified', ['REQB']]);
    expect(say('checkpoints.required.unjustified')).toBe('Cancelled without justification');
    r = evaluate([act('MS', 'OPEN', d(10), null), act('REQA', 'CANCELED', null, d(-2), 'Not needed on this project')]);
    expect([r.unjustified, requiredStateOf(r, 'REQA')]).toEqual([[], 'closed']);
  });

  it('R-PLN-57 an open required type due after the checkpoint overruns; the closing type never does', () => {
    let r = evaluate([act('MS', 'OPEN', d(10), null), act('REQA', 'OPEN', d(15), null), act('REQB', 'IN PROGRESS', d(5), null)]);
    expect([r.overrun, requiredStateOf(r, 'REQA'), requiredStateOf(r, 'REQB'), requiredStateOf(r, 'MS'), r.closedCount]).toEqual([['REQA'], 'overrun', 'open', 'open', 0]);
    expect(say('checkpoints.required.overrun')).toBe('Open, due after the Milestone');
    r = evaluate([act('MS', 'OPEN', null, null), act('REQA', 'OPEN', d(15), null)]);
    expect(r.overrun).toEqual([]);
  });

  it('R-PLN-56 a checkpoint without closing type has no closing item, no date, is never late; its required types are still judged', () => {
    const gate = derivedDef('G-07', 'Closing', true, '', 'REQA;REQB', 70);
    const r = evaluate([act('REQA', 'COMPLETED', d(-30), d(-30)), act('REQB', 'OPEN', d(-10), null)], gate);
    expect([r.state, r.date, r.daysLate, r.closed, r.missing, requiredStateOf(r, 'REQB')]).toEqual(['none', null, 0, ['REQA'], [], 'open']);
  });
});

describe('the scopes of a project (R-PLN-54)', () => {
  const gates = [derivedDef('G-01', 'Project gate', true, 'MS', 'MS;REQA', 10), derivedDef('G-02', 'Part gate', false, 'PMS', 'PMS;PREQ', 20)];

  it('R-PLN-54 project checkpoints on the project items, then one row per line, listed or only named', () => {
    const acts = [act('MS', 'OPEN', d(10), null), act('PMS', 'COMPLETED', null, d(-1), '', 'p-100'), act('PMS', 'OPEN', d(-4), null, '', 'P300')];
    const result = evaluateProject(gates, '1234', ['P-100', 'P 200'], acts, TODAY, 28);
    expect(result.map((r) => [r.line, r.state])).toEqual([['', 'soon'], ['P-100', 'done'], ['P 200', 'none'], ['P300', 'late']]);
    expect(result[0]!.project).toBe('1234');
    expect(result[2]!.missing).toEqual(['PMS', 'PREQ']);
    expect(evaluateProject([], '1234', ['P-100', 'P 200'], acts, TODAY, 28)).toHaveLength(0);
    expect(countState(result, 'late')).toBe(1);
  });

  it('R-PLN-54 a line is one scope whatever its spelling and wherever its items come', () => {
    const one = [derivedDef('G-01', 'Project gate', true, 'MS', 'MS', 10), gates[1]!];
    const acts = [
      act('PMS', 'COMPLETED', null, d(-1), '', 'a 1'), act('PREQ', 'COMPLETED', null, d(-2), '', 'a 1'), act('MS', 'OPEN', d(40), null),
      act('PMS', 'OPEN', d(5), null, '', 'B2'), act('PMS', 'OPEN', d(50), null, '', 'b2'), act('PREQ', 'OPEN', d(60), null, '', 'A1'), act('MS', 'COMPLETED', null, d(-3)),
    ];
    const result = evaluateProject(one, '77', [], acts, TODAY, 28);
    expect(result.map((r) => [r.line, r.state])).toEqual([['', 'open'], ['a 1', 'done'], ['B2', 'open']]);
    expect(result[1]!.closed).toEqual(['PMS']);
    expect([result[2]!.date, result[2]!.missing]).toEqual([d(50), ['PREQ']]);
  });

  it('R-PLN-54 the table of a whole workspace reads as the same scopes (TestActivityTable)', () => {
    const all = [derivedDef('G-01', 'Project gate', true, 'MS', 'MS;REQA;REQB', 10), derivedDef('G-02', 'Part gate', false, 'PMS', 'PMS;PREQ;ZZZ', 20)];
    const acts = [
      act('MS', 'COMPLETED', null, d(-5)), act('MS', 'OPEN', null, null), act('REQA', 'CANCELLED', null, d(-2)), act('', 'OPEN', d(1), null, '', 'P-9'),
      act('PMS', 'CANCELLED', null, d(-8), 'Not needed', 'p-1'), act('PMS', 'COMPLETED', d(3), null, '', 'P-2'), act('PREQ', 'OPEN', d(10), null, '', 'P-2'),
      act('PMS', 'OPEN', d(3), null, '', 'P-1'),
    ];
    const result = evaluateProject(all, '1234', ['P-1'], acts, TODAY, 28);
    expect(result.map((r) => r.line)).toEqual(['', 'P-1', 'P-9', 'P-2']);
    expect([result[0]!.state, result[0]!.daysLate, result[0]!.unjustified, result[0]!.missing]).toEqual(['late', 5, ['REQA'], ['REQB']]);
    expect([result[1]!.state, result[1]!.date, result[1]!.missing]).toEqual(['soon', d(3), ['PREQ', 'ZZZ']]);
    expect(result[2]!.state).toBe('none');
    expect([result[3]!.state, result[3]!.date, result[3]!.overrun, result[3]!.closed]).toEqual(['done', d(3), ['PREQ'], ['PMS']]);
    expect(evaluateProject(all, '1234', ['P-1'], [], TODAY, 28)).toHaveLength(2);
  });
});

describe('counters, sort and creation (R-PLN-58, R-PLN-59, R-PLN-61, R-PLN-62)', () => {
  const row = (name: string, project: string, scope: ScopeItem[], sort = 10): DerivedRow => evaluateIn(derivedDef(name, name, true, 'MS', 'MS;REQA', sort), project, '', scope, TODAY, 28);

  it('R-PLN-58 counts the distinct (project, line, type) of a list', () => {
    const rows = [row('A', 'P1', []), row('B', 'P1', []), row('C', 'P2', [act('MS', 'OPEN', d(1), null)]), evaluateIn(derivedDef('D', 'D', false, 'MS', 'MS;REQA', 10), 'P2', 'X', [], TODAY, 28)];
    // P1: MS, REQA (twice the same) ; P2: REQA ; P2/X: MS, REQA.
    expect(countDistinct(rows, 'missing')).toBe(5);
    expect(countDistinct(rows, 'unjustified')).toBe(0);
  });

  it('R-PLN-59 sorts by state, the latest first among the late, then date, project, line, order', () => {
    const rows = [
      row('DONE', 'P1', [act('MS', 'COMPLETED', null, d(-9))]), row('OPEN', 'P1', [act('MS', 'OPEN', d(90), null)]), row('NOMS', 'P1', []),
      row('LATE5', 'P1', [act('MS', 'OPEN', d(-5), null)]), row('UNDATED', 'P1', [act('MS', 'OPEN', null, null)]), row('SOON', 'P1', [act('MS', 'OPEN', d(3), null)]),
      row('LATE20', 'P1', [act('MS', 'OPEN', d(-20), null)]),
    ];
    expect(sortRows(rows).map((r) => r.def.name).join('|')).toBe('LATE20|LATE5|SOON|UNDATED|OPEN|NOMS|DONE');
  });

  it('R-PLN-59 a project (or a line) whose number begins another comes first, compared without case nor spaces (Dom_Gates.SortKeyOf, binary keys)', () => {
    const open = (project: string, line = ''): DerivedRow => evaluateIn(derivedDef('G', 'G', line === '', 'MS', 'MS', 10), project, line, [act('MS', 'OPEN', d(90), null)], TODAY, 28);
    expect(sortRows([open('P-10'), open('p-1'), open('P-1A'), open('P 1')]).map((r) => r.project).join('|')).toBe('p-1|P-10|P-1A|P 1');
    expect(sortRows([open('P1', '0332-10'), open('P1', '0332-1'), open('P1', '0332 0')]).map((r) => r.line).join('|')).toBe('0332-1|0332-10|0332 0');
  });

  it('R-PLN-62 announces what a template would miss, in the words of the pack', () => {
    expect(say('checkpoints.announce.none')).toBe('With this Milestone template, no required activity is missing.');
    expect(say('checkpoints.announce.some', { count: 1 })).toBe('With this Milestone template, 1 required activity is missing.\nNothing is blocked: the Milestones sheet lists it.');
    expect(say('checkpoints.announce.some', { count: 4 })).toBe('With this Milestone template, 4 required activities are missing.\nNothing is blocked: the Milestones sheet lists them.');
  });

  it('F-PLN-46 a template just chosen for ONE project is announced; taken away, unchanged or changed in a batch, it is not', () => {
    const before = new Map([['P1', 'DEFAULT'], ['P2', '']]);
    expect(chosenTemplate(before, new Map([['P1', 'DEFAULT'], ['P2', 'TPL-01']]))).toBe('P2');
    expect(chosenTemplate(before, new Map([['P1', 'DEFAULT'], ['P2', ''], ['P3', 'DEFAULT']]))).toBe('P3');
    expect(chosenTemplate(before, new Map([['P1', ''], ['P2', '']]))).toBeUndefined();
    expect(chosenTemplate(before, new Map(before))).toBeUndefined();
    expect(chosenTemplate(before, new Map([['P1', 'TPL-01'], ['P2', 'TPL-01']]))).toBeUndefined();
  });

  it('R-PLN-61 only the missing types that are known, active and of the level of the checkpoint can be created', () => {
    const r = evaluateIn(derivedDef('G', 'G', true, 'MS', 'MS;REQA;OLD;PART;GHOST', 10), 'P1', '', [], TODAY, 28);
    const types: Record<string, { active: boolean; root: boolean }> = { MS: { active: true, root: true }, REQA: { active: true, root: true }, OLD: { active: false, root: true }, PART: { active: true, root: false } };
    expect(creatableCodes(r, (code) => types[code])).toEqual(['MS', 'REQA']);
  });
});
