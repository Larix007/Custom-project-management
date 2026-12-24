// Oracles of From First Date and From Last Date: the cases of Tst_CpmEnds.bas, same dates.
import { describe, expect, it } from 'vitest';
import { anchorOfProject, earliestCompleted, earliestStarts } from '../../../src/domain/planning/anchors';
import { levelLoop } from '../../../src/domain/planning/coupling';
import { planForward, planLate } from '../../../src/domain/planning/forward';
import type { PlanLine } from '../../../src/domain/planning/lines';
import { msg } from '../../../src/domain/planning/messages';
import { applied, catalogue, day, example, exampleLines, J, line, plan, type Catalogue, type Run } from './levels-support';
import { carry, network } from './support';

/** What the use case does for first / last: the first / last open dated item, else the bound date. */
function ends(cat: Catalogue, lines: PlanLine[], mode: 'first' | 'last', boundDate = 0, today = 0, startDate = 0): Run {
  const pick = anchorOfProject(lines, mode === 'last');
  if (pick) return plan(cat, lines, mode, { line: pick.line, code: cat.codes[pick.node]! }, { today });
  const firstBound = mode === 'last' ? startDate || earliestCompleted(lines) : 0;
  return plan(cat, lines, mode, null, { boundDate, firstBound, today });
}

const withDate = (lines: PlanLine[], index: number, node: number, serial: number): PlanLine[] =>
  lines.map((item, i) => (i === index ? { ...item, stored: item.stored.map((date, k) => (k === node ? serial : date)) } : item));
const withFail = (cat: Catalogue, lines: PlanLine[], index: number, code: string): PlanLine[] =>
  lines.map((item, i) => (i === index ? { ...item, fail: item.fail.map((fail, k) => (k === cat.at[code] ? msg('LEAD_NONE', { type: cat.names[k]! }) : fail)) } : item));
const undated = (cat: Catalogue): PlanLine[] => [
  line(cat, 'P1', [['GA', 0, 10], ['PM', 0, 15]]), line(cat, 'P1 / 100', [['CR', 0, 20], ['TC', 0, 30]]), line(cat, 'P1 / 200', [['CR', 0, 20], ['TC', 0, 50]])];

describe('helpers of From First / From Last (Dom_CpmAnchors, Dom_CpmPlan)', () => {
  it('R-PLN-14 the earliest start per node among the lines below', () => {
    expect(earliestStarts(3, [[0, 25, 45], [0, 5, 0]])).toEqual([0, 5, 45]);
  });

  it('R-PLN-09 the latest dates of a line (PlanLate)', () => {
    const e = carry(network('A', 'B:A', 'C:B'), { A: 10, B: 20, C: 30 });
    const late = planLate(e.net, e.steps, [0, 0, 100], [0, 0, 0]);
    expect(late.lateEnd).toEqual([50, 70, 100]);
    expect(planLate(e.net, e.steps, [0, 0, 100], [40, 0, 0]).lateEnd[0]).toBe(40);
    expect(planLate(e.net, e.steps, [0, 0, 0], [0, 0, 0]).hasLate).toEqual([false, false, false]);
    e.steps.fail[1] = msg('LEAD_NONE', { type: 'B' });
    const broken = planLate(e.net, e.steps, [0, 0, 100], [0, 0, 0]);
    expect([broken.hasLate[1], broken.lateEnd[1], broken.hasLate[0]]).toEqual([true, 70, false]);
    e.steps.present[0] = false;
    const fixed = planLate(e.net, e.steps, [0, 100, 0], [0, 0, 0]);
    expect([fixed.lateEnd[1], fixed.hasLate[0]]).toEqual([100, false]);
    const two = carry(network('A1', 'A2', 'B:A1;A2'), { A1: 10, A2: 40, B: 20 });
    expect(planLate(two.net, two.steps, [0, 0, 100], [0, 0, 0]).lateEnd.slice(0, 2)).toEqual([80, 80]);
  });

  it('R-PLN-14 the bound date: the start of what has no dated predecessor nor a date of its own', () => {
    const e = carry(network('A', 'B:A', 'C:B'), { A: 10, B: 20, C: 30 });
    const dated = planForward(e.net, e.steps, [100, 0, 0], { bound: 110 });
    expect(dated.end).toEqual([100, 120, 150]);
    expect(dated.keptOwn).toBe(1);
    expect(planForward(e.net, e.steps, [0, 0, 0], { bound: 1000 }).end).toEqual([1010, 1030, 1060]);
    e.steps.fail[0] = msg('LEAD_NONE', { type: 'A' });
    const broken = planForward(e.net, e.steps, [0, 0, 0], { bound: 1000 });
    expect([broken.reason, broken.undated, broken.end[1]]).toEqual([null, 1, 1020]);
  });

  it('R-PLN-14 R-PLN-15 the first (last) open item with a date of the whole project; a completed one never is', () => {
    const cat = example();
    expect(anchorOfProject(exampleLines(cat), false)).toEqual({ line: 0, node: cat.at.GA });
    expect(anchorOfProject(exampleLines(cat), true)).toEqual({ line: 0, node: cat.at.PM });
    const done = [line(cat, 'P1', [['GA', J(5), 10, 'C'], ['PM', J(90), 15]]), line(cat, 'P1 / 100', [['CR', J(31), 20], ['TC', J(61), 30]])];
    expect(anchorOfProject(done, false)).toEqual({ line: 1, node: cat.at.CR });
    expect(earliestCompleted(done)).toBe(J(5));
    expect(anchorOfProject([line(cat, 'P1', [['GA', 0, 10], ['PM', 0, 15]]), line(cat, 'P1 / 100', [['CR', J(20), 20, 'C'], ['TC', 0, 30]])], true)).toBeNull();
    // Same date: the lower node first, then the upper line.
    const tie = [line(cat, 'P1', [['CR', J(10), 1]]), line(cat, 'P1 / 1', [['GA', J(10), 1], ['CR', J(10), 1]])];
    expect(anchorOfProject(tie, false)).toEqual({ line: 1, node: cat.at.GA });
    expect(anchorOfProject(tie, true)).toEqual({ line: 0, node: cat.at.CR });
  });
});

describe('From First Date and From Last Date (Dom_CpmLevels)', () => {
  it('R-PLN-14 cases 3, 4, 8: From First, the first date is unchanged and the project goes forward', () => {
    const cat = example();
    const out = ends(cat, exampleLines(cat), 'first');
    expect(out.text).toBe('');
    expect(out.at(0, 'GA')).toBe(0);
    expect([out.at(0, 'PM'), out.at(1, 'CR'), out.at(1, 'TC'), out.at(2, 'CR'), out.at(2, 'TC')])
      .toEqual(['2027-04-06', '2027-01-31', '2027-03-02', '2027-01-31', '2027-03-22'].map(day));
    expect(out.written()).toBe(5);
    expect(out.forwardRounds).toBeLessThanOrEqual(3);
  });

  it('R-PLN-15 cases 5, 6, 9: From Last, every open date moved together so that the latest lands on the last date', () => {
    const cat = example();
    const out = ends(cat, exampleLines(cat), 'last');
    expect(out.text).toBe('');
    expect(out.at(0, 'PM')).toBe(0);
    expect([out.at(0, 'GA'), out.at(1, 'CR'), out.at(1, 'TC'), out.at(2, 'CR'), out.at(2, 'TC')])
      .toEqual(['2027-01-06', '2027-01-26', '2027-02-25', '2027-01-26', '2027-03-17'].map(day));
    expect(out.written()).toBe(5);
    expect(out.backRounds).toBeLessThanOrEqual(3);
    expect(out.forwardRounds).toBeLessThanOrEqual(3);
    expect(out.forwardPasses).toBe(2);
  });

  it('R-PLN-15 case 6 bis: the last step stored empty lands on the last date of a line below', () => {
    const cat = example();
    const out = ends(cat, withDate(exampleLines(cat), 0, cat.at.PM!, 0), 'last');
    expect([out.at(0, 'PM'), out.at(2, 'TC'), out.at(2, 'CR'), out.at(1, 'TC'), out.at(1, 'CR'), out.at(0, 'GA')]).toEqual([J(61), J(46), J(-4), J(26), J(-4), J(-24)]);
    expect([out.written(), out.forwardPasses]).toEqual([6, 2]);
  });

  it('R-PLN-14 the first step without a date is dated backward from the first date, then the project forward', () => {
    const cat = example();
    const out = ends(cat, withDate(exampleLines(cat), 0, cat.at.GA!, 0), 'first');
    expect(out.at(0, 'GA')).toBe(day('2027-01-12'));
    expect(out.at(1, 'CR') + out.at(1, 'TC')).toBe(0);
    expect([out.at(2, 'CR'), out.at(2, 'TC'), out.at(0, 'PM')]).toEqual(['2027-02-01', '2027-03-23', '2027-04-07'].map(day));
    expect(out.backRounds).toBeLessThanOrEqual(3);
  });

  it('R-PLN-14 R-PLN-15 no date: From First on the start date of the project, From Last on its end date', () => {
    const cat = example();
    const first = ends(cat, undated(cat), 'first', J(0));
    expect([first.at(0, 'GA'), first.at(1, 'CR'), first.at(1, 'TC'), first.at(2, 'CR'), first.at(2, 'TC'), first.at(0, 'PM')])
      .toEqual(['2027-01-11', '2027-01-31', '2027-03-02', '2027-01-31', '2027-03-22', '2027-04-06'].map(day));
    expect(first.backRounds).toBe(0);
    const last = ends(cat, undated(cat), 'last', J(120));
    expect([last.at(0, 'GA'), last.at(1, 'CR'), last.at(1, 'TC'), last.at(2, 'CR'), last.at(2, 'TC'), last.at(0, 'PM')])
      .toEqual(['2027-02-05', '2027-02-25', '2027-03-27', '2027-02-25', '2027-04-16', '2027-05-01'].map(day));
    expect(last.backRounds).toBe(0);
    expect(anchorOfProject(undated(cat), false)).toBeNull();
    expect(earliestCompleted(undated(cat))).toBe(0);
  });

  it('R-PLN-14 a completed first step, late or early: what follows starts from it, as Recalculate', () => {
    const cat = example();
    const late = ends(cat, [line(cat, 'P1', [['GA', J(20), 10, 'C'], ['PM', J(90), 15]]), line(cat, 'P1 / 100', [['CR', J(31), 20], ['TC', J(61), 30]])], 'first');
    expect([late.at(1, 'CR'), late.at(1, 'TC'), late.at(0, 'PM')]).toEqual([J(40), J(70), J(85)]);
    const lines = [line(cat, 'P1', [['GA', J(2), 10, 'C'], ['PM', J(75), 15]]), line(cat, 'P1 / 100', [['CR', J(30), 20], ['TC', J(60), 30]])];
    const early = ends(cat, lines, 'first');
    expect([early.at(1, 'CR'), early.at(1, 'TC'), early.at(0, 'PM')]).toEqual([J(22), J(52), J(67)]);
    expect(plan(cat, lines, 'forward').at(1, 'CR')).toBe(early.at(1, 'CR'));
    expect(ends(cat, applied(lines, early.planned), 'first').written()).toBe(0);
  });

  it('R-PLN-14 only a completed step is dated: From First starts from it', () => {
    const cat = example();
    const lines = [line(cat, 'P1', [['GA', J(10), 10, 'C'], ['PM', 0, 15]]), line(cat, 'P1 / 100', [['CR', 0, 20], ['TC', 0, 30]])];
    expect(earliestCompleted(lines)).toBe(J(10));
    const out = ends(cat, lines, 'first', earliestCompleted(lines));
    expect([out.at(1, 'CR'), out.at(1, 'TC'), out.at(0, 'PM')]).toEqual([J(30), J(60), J(75)]);
  });

  it('R-PLN-05 an unusable lead time on a start that nothing needs does not stop the calculation', () => {
    const cat = example();
    const first = ends(cat, withFail(cat, exampleLines(cat), 0, 'GA'), 'first');
    expect([first.text, first.skips.length, first.at(0, 'PM')]).toEqual(['', 0, day('2027-04-06')]);
    const lines = withFail(cat, [line(cat, 'P2', [['PM', J(100), 15]]), line(cat, 'P2 / 1', [['CR', J(31), 0], ['TC', J(61), 30]])], 1, 'CR');
    const last = ends(cat, lines, 'last');
    expect([last.skips.length, last.at(1, 'CR'), last.at(1, 'TC')]).toEqual([0, J(55), J(85)]);
  });

  it('R-PLN-15 two final branches after a completed step: the last date cannot be reached, the dates of From First', () => {
    const cat = catalogue(['GA', 'A:GA', 'S:A', 'Z:S', 'PM:Z', 'CL:PM'], undefined, ['GA', 'A:GA', 'S:A', 'Z:A', 'PM:Z', 'CL:PM']);
    const lines = [
      line(cat, 'P3', [['GA', J(5), 5, 'C'], ['PM', J(200), 15], ['CL', J(230), 30]]),
      line(cat, 'P3 / 1', [['A', J(40), 30], ['S', J(150), 60], ['Z', J(120), 40]], '', 1)];
    const out = ends(cat, lines, 'last');
    expect(out.forwardPasses).toBe(2);
    expect([out.at(1, 'A'), out.at(1, 'S'), out.at(1, 'Z'), out.at(0, 'PM'), out.at(0, 'CL')]).toEqual([J(35), J(95), J(75), J(110), J(140)]);
    expect(Math.max(...out.planned.flat())).toBeLessThanOrEqual(J(230));
    expect(out.noteTexts).toContain('The last date, 2027-08-19, cannot be reached: completed activities set the end of the project (2027-05-21); the dates are those of From First Date.');
    expect(ends(cat, applied(lines, out.planned), 'last').written()).toBe(0);
  });

  it('R-PLN-15 a completed date after the last date: the dates of From First, the completed date never written', () => {
    const cat = example();
    const lines = [
      line(cat, 'P1', [['GA', J(10), 10], ['PM', J(90), 15]]),
      line(cat, 'P1 / 100', [['CR', J(31), 20], ['TC', J(100), 30, 'C']]),
      line(cat, 'P1 / 200', [['CR', J(40), 20], ['TC', 0, 50]])];
    const out = ends(cat, lines, 'last');
    expect([out.text, out.forwardPasses, out.at(1, 'TC'), out.at(0, 'PM')]).toEqual(['', 2, 0, J(115)]);
    expect(out.noteTexts).toContain('The last date, 2027-04-01, cannot be reached: completed activities set the end of the project (2027-04-26); the dates are those of From First Date.');
    expect(out.planned).toEqual(ends(cat, lines, 'first').planned);
  });

  it('R-PLN-15 a completed first step one day early: nothing moves with the shift, the dates of From First', () => {
    const cat = example();
    const out = ends(cat, [
      line(cat, 'P1', [['GA', J(9), 10, 'C'], ['PM', J(95), 15]]),
      line(cat, 'P1 / 100', [['CR', J(30), 20], ['TC', J(60), 30]]),
      line(cat, 'P1 / 200', [['CR', J(30), 20], ['TC', J(80), 50]])], 'last');
    expect([out.forwardPasses, out.at(1, 'CR'), out.at(2, 'TC'), out.at(0, 'PM')]).toEqual([2, J(29), J(79), J(94)]);
    expect(out.noteTexts).toContain('The last date, 2027-04-06, cannot be reached: completed activities set the end of the project (2027-04-05); the dates are those of From First Date.');
  });

  it('R-PLN-15 the end date of the project out of reach: From First from the start date, else from the completed step, else refused', () => {
    const cat = catalogue(['KO', 'GA', 'CR:GA', 'TC:CR', 'PM:TC']);
    const lines = [line(cat, 'P', [['KO', 0, 5], ['GA', J(20), 10, 'C'], ['PM', 0, 15]]), line(cat, 'P / X', [['CR', 0, 20], ['TC', 0, 30]])];
    const out = ends(cat, lines, 'last', J(30), 0, J(0));
    expect([out.text, out.at(0, 'KO'), out.at(1, 'CR'), out.at(0, 'PM')]).toEqual(['', J(5), J(40), J(85)]);
    expect(out.noteTexts).toContain('The last date, 2027-01-31, cannot be reached: completed activities set the end of the project (2027-03-27); the dates are those of From First Date.');
    expect(ends(cat, lines, 'last', J(30)).at(0, 'KO')).toBe(J(25));
    const refused = ends(cat, [line(cat, 'P', [['KO', 0, 5], ['PM', 0, 15]]), line(cat, 'P / X', [['CR', J(30), 20], ['TC', J(60), 30]], 'bad')], 'last', J(30));
    expect(refused.text).toBe('the last date, 2027-01-31, cannot be reached, and there is no dated activity and no Project Start Date to calculate From First Date from.');
    expect([refused.written(), refused.skips.length]).toEqual([0, 2]);
  });

  it('R-PLN-14 R-PLN-15 the two commands give the same project; the last date moved by 7 days moves every open item by 7', () => {
    const cat = example();
    const lines = applied(exampleLines(cat), ends(cat, exampleLines(cat), 'last').planned);
    expect(ends(cat, lines, 'first').written()).toBe(0);
    const replayed = ends(cat, lines, 'last');
    expect([replayed.written(), replayed.forwardPasses]).toEqual([0, 1]);
    const moved = ends(cat, withDate(lines, 0, cat.at.PM!, J(97)), 'last');
    expect([moved.at(0, 'GA'), moved.at(1, 'CR'), moved.at(1, 'TC'), moved.at(2, 'CR'), moved.at(2, 'TC')]).toEqual([J(12), J(32), J(62), J(32), J(82)]);
    expect([moved.written(), moved.forwardPasses]).toEqual([5, 2]);
    const first = ends(cat, exampleLines(cat), 'first');
    expect(ends(cat, applied(exampleLines(cat), first.planned), 'last').written()).toBe(0);
  });

  it('R-PLN-15 From Last counts the dates written before today; From First never says it', () => {
    const cat = example();
    expect(ends(cat, exampleLines(cat), 'last', 0, J(30)).noteTexts).toContain('3 calculated date(s) are earlier than today.');
    expect(ends(cat, exampleLines(cat), 'first', 0, J(300)).noteTexts.some((note) => note.includes('earlier than today'))).toBe(false);
  });

  it('R-PLN-12 R-PLN-14 a loop of the backward rounds refuses From First; Recalculate still calculates', () => {
    const cat = catalogue(['A', 'B:A', 'C:A'], undefined, ['A:B', 'B', 'C:A']);
    const lines = [line(cat, 'L1', [['A', 0, 10], ['C', J(50), 5]]), line(cat, 'L1 / X', [['B', 0, 20], ['C', 0, 5]], '', 1)];
    expect(levelLoop(lines, cat.nets, cat.names)).toBe('');
    expect(levelLoop(lines, cat.nets, cat.names, true)).toBe('A -> B -> A');
    const out = ends(cat, lines, 'first');
    expect(out.text).toBe('The project steps and the PN Levels of L1 date each other in a loop (A -> B -> A). No date of this project was calculated.');
    expect([out.written(), out.skips.length]).toEqual([0, 1]);
    expect(plan(cat, lines, 'forward').text).toBe('');
  });

  it('R-PLN-14 R-PLN-15 the dates written, the command again: nothing more to write', () => {
    const cat = example();
    for (const mode of ['first', 'last'] as const) {
      for (const code of ['PM', 'GA']) {
        const lines = withDate(exampleLines(cat), 0, cat.at[code]!, 0);
        const out = ends(cat, lines, mode);
        expect([mode, code, ends(cat, applied(lines, out.planned), mode).written()]).toEqual([mode, code, 0]);
      }
    }
  });
});
