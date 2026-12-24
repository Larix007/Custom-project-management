// Oracles of the rounds between the two levels: the cases of Tst_CpmLevels.bas, same dates.
import { describe, expect, it } from 'vitest';
import { latestOfLevels, sameDates, startNodes } from '../../../src/domain/planning/anchors';
import { levelLoop } from '../../../src/domain/planning/coupling';
import type { PlanLine } from '../../../src/domain/planning/lines';
import { applied, catalogue, day, example, exampleLines, gateTwo, J, line, plan, type Catalogue } from './levels-support';

describe('helpers of the rounds (Dom_CpmAnchors)', () => {
  it('R-PLN-12 the latest of the lines below, held when every date counted is a completed one', () => {
    const out = latestOfLevels(4, [[10, 0, 25, 50], [30, 0, 40, 60], [20, 5, 0, 0]], [[false, false, true, false], [false, false, true, true], [false, false, false, false]]);
    expect(out.dates).toEqual([30, 5, 40, 60]);
    expect(out.held).toEqual([0, 0, 40, 0]);
  });

  it('R-PLN-13 the start nodes: the anchor of the other level and the fixed nodes whose date changed', () => {
    expect(startNodes([10, 76, 5], [10, 90, 5], 0)).toEqual([true, true, false]);
    expect(startNodes([10, 76, 5], [10, 90, 5], -1)).toEqual([false, true, false]);
    expect(sameDates([1, 2], [1, 2])).toBe(true);
    expect(sameDates([1, 2], [1, 3])).toBe(false);
  });
});

describe('the calculation of a project (Dom_CpmLevels.PlanProjectLines)', () => {
  it('R-PLN-12 R-PLN-13 case 1: from an upper step, both levels, then the last step after the latest line', () => {
    const cat = example();
    const out = plan(cat, exampleLines(cat), 'selected', 'GA');
    expect(out.text).toBe('');
    expect(out.at(0, 'GA')).toBe(0);
    expect(out.at(0, 'PM')).toBe(day('2027-04-06'));
    expect(out.at(1, 'CR')).toBe(day('2027-01-31'));
    expect(out.at(1, 'TC')).toBe(day('2027-03-02'));
    expect(out.at(2, 'CR')).toBe(day('2027-01-31'));
    expect(out.at(2, 'TC')).toBe(day('2027-03-22'));
    expect(out.written()).toBe(5);
    expect(out.forwardRounds).toBeLessThanOrEqual(3);
  });

  it('R-PLN-13 R-PLN-22 case 2: from a step of one line, the upper line follows; the other line does not move', () => {
    const cat = example();
    const out = plan(cat, exampleLines(cat), 'selected', { line: 1, code: 'TC' });
    expect(out.at(0, 'PM')).toBe(day('2027-03-18'));
    expect(out.at(1, 'CR')).toBe(day('2027-01-31'));
    expect(out.at(1, 'TC')).toBe(0);
    expect(out.written(2)).toBe(0);
    expect(out.written()).toBe(2);
    expect(out.noteTexts).toContain("Not counted in the latest 'Transition Completed': P1 / 200 (no date).");
    expect(out.skips).toHaveLength(0);
    expect(out.forwardRounds).toBeLessThanOrEqual(3);
  });

  it('R-PLN-13 case 7: every line on a type; the line that carries it without a date is not calculated', () => {
    const cat = example();
    const out = plan(cat, exampleLines(cat), 'selected', 'TC');
    expect(out.text).toBe('');
    expect(out.at(0, 'PM')).toBe(day('2027-03-18'));
    expect(out.at(1, 'CR')).toBe(day('2027-01-31'));
    expect(out.written()).toBe(2);
    expect(out.skips.map((skip) => [skip.label, skip.kind])).toEqual([['P1 / 200', 'line']]);
    expect(out.skipTexts).toEqual(["'Transition Completed' has no forecasted completion date to start from."]);
  });

  it('R-PLN-17 case 10: from the last upper step, nothing before the lines below moves', () => {
    const cat = example();
    const out = plan(cat, exampleLines(cat), 'selected', 'PM');
    expect(out.written()).toBe(0);
    expect(out.noteTexts).toContain("1 project step(s) before 'Post-Mortem' were not recalculated: PN Level activities stand between them and it.");
    expect(out.forwardRounds).toBeLessThanOrEqual(3);
  });

  it('R-PLN-13 cases 2 bis and 7 bis: the lines of the same level do not move unless anchored themselves', () => {
    const cat = example(true);
    const one = plan(cat, exampleLines(cat, true), 'selected', { line: 1, code: 'TC' });
    expect(one.at(0, 'PM')).toBe(day('2027-04-26'));
    expect(one.at(1, 'CR')).toBe(day('2027-01-31'));
    expect([one.written(3), one.written(4), one.written()]).toEqual([0, 0, 2]);
    const all = plan(cat, exampleLines(cat, true), 'selected', 'TC');
    expect(all.at(0, 'PM')).toBe(day('2027-04-26'));
    expect(all.at(1, 'CR')).toBe(day('2027-01-31'));
    expect(all.at(3, 'TC')).toBe(0);
    expect(all.at(3, 'AU')).toBe(day('2027-04-16'));
    expect([all.written(4), all.written()]).toEqual([0, 3]);
  });

  it('R-PLN-08 R-PLN-12 recalculate: the last step = the latest end of the lines below + its lead time', () => {
    const cat = example();
    const out = plan(cat, exampleLines(cat), 'forward');
    expect(out.at(2, 'TC')).toBe(day('2027-03-22'));
    expect(out.at(0, 'PM')).toBe(day('2027-04-06'));
    expect(out.written()).toBe(5);
    expect(out.forwardRounds).toBeLessThanOrEqual(3);
  });

  it('R-PLN-12 an anchor of the upper line dates the lines below even when no upper date changes', () => {
    const cat = example();
    const out = plan(cat, [line(cat, 'P1', [['GA', J(10), 10]]), line(cat, 'P1 / 100', [['CR', J(31), 20], ['TC', J(61), 30]])], 'selected', 'GA');
    expect(out.written(0)).toBe(0);
    expect([out.at(1, 'CR'), out.at(1, 'TC')]).toEqual([J(30), J(60)]);
  });

  it('R-PLN-13 the guide: every line that carries the type anchored, the upper line follows', () => {
    const cat = example();
    const out = plan(cat, [
      line(cat, 'P1', [['GA', J(10), 10], ['PM', J(90), 15]]),
      line(cat, 'P1 / 100', [['CR', J(5), 20], ['TC', J(61), 30]]),
      line(cat, 'P1 / 200', [['CR', J(5), 20], ['TC', 0, 50]]),
    ], 'selected', 'CR');
    expect([out.at(1, 'TC'), out.at(2, 'TC'), out.at(0, 'PM')]).toEqual([J(35), J(55), J(70)]);
  });

  it('R-PLN-12 a completed item is held at its date in each line', () => {
    const cat = example();
    const out = plan(cat, [
      line(cat, 'P1', [['GA', J(60), 10], ['PM', 0, 15]]),
      line(cat, 'P1 / 100', [['CR', J(50), 20, 'C'], ['TC', 0, 30]]),
      line(cat, 'P1 / 200', [['CR', J(45), 20, 'C'], ['TC', 0, 30]]),
    ], 'forward');
    expect([out.at(1, 'CR'), out.at(1, 'TC'), out.at(2, 'TC'), out.at(0, 'PM')]).toEqual([0, J(80), J(75), J(95)]);
  });

  it('R-PLN-07 a line with a problem is listed once; its stored dates still count', () => {
    const cat = example();
    const out = plan(cat, [
      line(cat, 'P1', [['GA', J(10), 10], ['PM', J(90), 15]]),
      line(cat, 'P1 / 100', [['CR', J(31), 20], ['TC', J(61), 30]]),
      line(cat, 'P1 / 200', [['CR', J(40), 20], ['TC', J(100), 50]], 'a type'),
    ], 'forward');
    expect(out.skips).toHaveLength(1);
    expect(out.written(2)).toBe(0);
    expect(out.at(0, 'PM')).toBe(J(115));
  });

  it('R-PLN-13 planned again on the dates just planned: nothing more to write', () => {
    const cat = example();
    const lines = exampleLines(cat);
    const first = plan(cat, lines, 'selected', 'GA');
    expect(plan(cat, applied(lines, first.planned), 'selected', 'GA').written()).toBe(0);
  });

  it('R-PLN-12 a loop between the levels refuses the project before any round', () => {
    const cat = catalogue(['T1', 'P1:T1'], undefined, ['T1:P1', 'P1']);
    const lines = (): PlanLine[] => [line(cat, 'L1', [['P1', 50, 10]]), line(cat, 'L1 / A', [['T1', 100, 20]], '', 1)];
    expect(levelLoop(lines(), cat.nets, cat.names)).toBe('T1 -> P1 -> T1');
    const out = plan(cat, lines(), 'forward');
    expect(out.text).toBe('The project steps and the PN Levels of L1 date each other in a loop (T1 -> P1 -> T1). No date of this project was calculated.');
    expect([out.forwardRounds, out.written(), out.skips.length]).toEqual([0, 0, 1]);
    // The check left out, the loop runs until n + 2 rounds and refuses the project.
    const capped = plan(cat, lines(), 'forward', null, { skipLoopCheck: true });
    expect(capped.text).toBe('The project steps and the PN Levels of L1 date each other in a loop (still moving: T1, P1). No date of this project was calculated.');
    expect([capped.forwardRounds, capped.written()]).toEqual([cat.codes.length + 2, 0]);
    // A line with its own chain on a chained catalogue is not refused.
    const esync = catalogue(['GA', 'HPOD:GA', 'DVP:HPOD', 'SHD:DVP', 'PPAP:SHD', 'PM:PPAP'], undefined, ['GA', 'HPOD:PPAP', 'DVP:GA', 'SHD:DVP', 'PPAP:SHD', 'PM:PPAP']);
    expect(levelLoop([
      line(esync, 'E1', [['GA', J(10), 10], ['PM', J(200), 15]]),
      line(esync, 'E1 / 1', [['HPOD', 0, 5], ['DVP', 0, 5], ['SHD', 0, 5], ['PPAP', 0, 5]], '', 1),
    ], esync.nets, esync.names)).toBe('');
  });

  it('R-PLN-12 1 000 identical lines: the result of one, at most 3 plans per line', () => {
    const cat = example();
    const lines = [line(cat, 'P1', [['GA', J(10), 10], ['PM', J(90), 15]]), line(cat, 'P1 / 1', [['CR', J(31), 20], ['TC', J(61), 30]])];
    const one = plan(cat, lines, 'selected', 'GA').at(0, 'PM');
    expect(one).toBe(J(75));
    for (let i = 2; i <= 1000; i++) lines.push(line(cat, `P1 / ${i}`, [['CR', J(31), 20], ['TC', J(61), 30]]));
    const out = plan(cat, lines, 'selected', 'GA');
    expect(out.at(0, 'PM')).toBe(one);
    expect(out.planned.slice(1).every((dates) => dates[cat.at.CR!] === J(30) && dates[cat.at.TC!] === J(60))).toBe(true);
    expect(out.linePlans).toBeLessThanOrEqual(3 * 1001);
    expect(out.forwardRounds).toBeLessThanOrEqual(3);
  });

  it('R-PLN-17 undated items of the lines below before the anchor are cut all the same', () => {
    const cat = example();
    const out = plan(cat, [line(cat, 'P1', [['GA', J(10), 10], ['PM', J(90), 15]]), line(cat, 'P1 / 100', [['CR', 0, 20], ['TC', 0, 30]])], 'selected', 'PM');
    expect(out.text).toBe('');
    expect([out.at(0, 'GA'), out.written(1)]).toEqual([0, 0]);
    expect(out.forwardRounds).toBeLessThanOrEqual(3);
    expect(out.noteTexts).toContain("1 project step(s) before 'Post-Mortem' were not recalculated: PN Level activities stand between them and it.");
  });

  it('R-PLN-17 an undated upper step before the anchor of a line below is cut all the same', () => {
    const cat = gateTwo();
    const out = plan(cat, convergence(cat, 'E'), 'selected', { line: 1, code: 'TC' });
    expect(out.text).toBe('');
    expect([out.at(0, 'PM'), out.at(1, 'CR')]).toEqual([J(76), 0]);
    expect(out.forwardRounds).toBeLessThanOrEqual(3);
  });

  it('R-PLN-12 R-PLN-17 mixed projects always settle, and the plan applied and planned again gives nothing more', () => {
    for (const config of ['A', 'B', 'C', 'D', 'E']) {
      const cat = gateTwo();
      const lines = convergence(cat, config);
      const failures: string[] = [];
      const run = (mode: 'forward' | 'selected', anchors: Parameters<typeof plan>[3], what: string): void => {
        const first = plan(cat, lines, mode, anchors);
        if (first.text.includes('loop')) { failures.push(`${what}: ${first.text}`); return; }
        if (first.text !== '') return;
        const again = plan(cat, applied(lines, first.planned), mode, anchors);
        if (again.text === '' && again.written() > 0) failures.push(`${what}: planned again, ${again.written()} date(s) more`);
      };
      run('forward', null, 'forward');
      for (const code of cat.codes) {
        run('selected', code, `every line on ${code}`);
        for (let i = 1; i < lines.length; i++) run('selected', { line: i, code }, `line ${i} on ${code}`);
      }
      expect([config, failures]).toEqual([config, []]);
    }
  });

  it('R-PLN-17 a completed upper step cuts what precedes it off the anchor, with its own note', () => {
    const cat = gateTwo();
    const out = plan(cat, [line(cat, 'P1', [['GA', J(10), 10], ['G2', J(20), 5, 'C'], ['PM', J(90), 15]])], 'selected', 'PM');
    expect(out.written()).toBe(0);
    expect(out.noteTexts).toEqual(["1 project step(s) before 'Post-Mortem' were not recalculated: a completed project step stands between them and it."]);
  });

  it('R-PLN-13 a completed upper step of the anchor type starts the lines below', () => {
    const cat = example();
    const out = plan(cat, [line(cat, 'P1', [['GA', J(10), 10, 'C'], ['PM', J(90), 15]]), line(cat, 'P1 / 100', [['CR', J(31), 20], ['TC', J(61), 30]])], 'selected', 'GA');
    expect(out.text).toBe('');
    expect([out.at(1, 'CR'), out.at(1, 'TC'), out.at(0, 'PM'), out.skips.length]).toEqual([J(30), J(60), J(75), 0]);
  });

  it('R-PLN-13 the anchor type completed in the lines below only: refused, and said so', () => {
    const cat = example();
    const out = plan(cat, [line(cat, 'P1', [['GA', J(10), 10], ['PM', J(90), 15]]), line(cat, 'P1 / 100', [['CR', J(31), 20, 'C'], ['TC', J(61), 30]])], 'selected', 'CR');
    expect(out.text).toBe("'CR Created' is completed: no open activity to start from.");
    expect(out.written()).toBe(0);
  });

  it('R-PLN-07 the line that carries the anchor cannot be read: its reason first, then the project without a date', () => {
    const cat = example();
    const out = plan(cat, [line(cat, 'P1', [['GA', J(10), 10], ['PM', J(90), 15]], 'Gate A'), line(cat, 'P1 / 100', [['CR', J(31), 20], ['TC', J(61), 30]])], 'selected', 'GA');
    expect(out.skips.map((skip) => skip.kind)).toEqual(['line', 'noDate']);
    expect(out.skipTexts[0]).toBe("Two activities share the type 'Gate A'. The order between them is undefined.");
  });
});

/** The mixed projects of the convergence test, on the Gate 2 catalogue (P1, X, Y). */
function convergence(cat: Catalogue, config: string): PlanLine[] {
  switch (config) {
    case 'A': return [
      line(cat, 'P1', [['GA', J(10), 10], ['G2', 0, 5], ['PM', J(90), 15]]),
      line(cat, 'P1 / 100', [['CR', J(31), 20, 'C'], ['TC', 0, 30]]),
      line(cat, 'P1 / 200', [['CR', 0, 20], ['TC', J(70), 30]])];
    case 'B': return [
      line(cat, 'P1', [['GA', J(5), 10, 'C'], ['G2', J(40), 5], ['PM', 0, 15]]),
      line(cat, 'P1 / 100', [['CR', J(31), 20], ['TC', J(61), 30]]),
      line(cat, 'P1 / 200', [['TC', J(50), 30, 'C']])];
    case 'C': return [
      line(cat, 'P1', [['GA', 0, 10], ['PM', J(90), 15]]),
      line(cat, 'P1 / 100', [['CR', 0, 20], ['TC', J(61), 30]]),
      line(cat, 'P1 / 200', [['CR', J(40), 20, 'C'], ['TC', 0, 50]])];
    case 'D': return [
      line(cat, 'P1', [['GA', J(10), 10], ['PM', J(90), 15]]),
      line(cat, 'P1 / 100', [['CR', 0, 20], ['TC', 0, 30]]),
      line(cat, 'P1 / 200', [['CR', 0, 20]])];
    default: return [
      line(cat, 'P1', [['GA', J(10), 10], ['G2', 0, 5], ['PM', J(90), 15]]),
      line(cat, 'P1 / 100', [['CR', J(31), 20], ['TC', J(61), 30]]),
      line(cat, 'P1 / 200', [['CR', J(20), 20, 'C'], ['TC', 0, 30]])];
  }
}
