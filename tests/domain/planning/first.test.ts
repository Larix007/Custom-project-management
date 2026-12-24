// Oracles of the orphan rule "follows F": the cases of Tst_CpmFirst.bas, same dates.
import { describe, expect, it } from 'vitest';
import { planAnchored } from '../../../src/domain/planning/anchored';
import { anchorOfProject } from '../../../src/domain/planning/anchors';
import { firstNode, firstNodes, levelLoop } from '../../../src/domain/planning/coupling';
import { planForward } from '../../../src/domain/planning/forward';
import type { PlanLine } from '../../../src/domain/planning/lines';
import { msg } from '../../../src/domain/planning/messages';
import { applied, catalogue, day, J, line, plan, type Catalogue, type Run } from './levels-support';
import { carry, network } from './support';

/** GA -> CR -> TC -> PM, QR without a predecessor. */
const qrCatalogue = (): Catalogue => catalogue(['GA', 'CR:GA', 'TC:CR', 'PM:TC', 'QR'], ['Gate A', 'CR Created', 'Transition Completed', 'Post-Mortem', 'QA Review']);
const qrLines = (cat: Catalogue, qrDate = 0): PlanLine[] => [
  line(cat, 'P1', [['GA', J(10), 10], ['PM', J(90), 15]]),
  line(cat, 'P1 / 100', [['CR', J(31), 20], ['TC', J(61), 30], ['QR', qrDate, 5]]),
  line(cat, 'P1 / 200', [['CR', J(40), 20], ['TC', 0, 50]])];
const noStepLines = (cat: Catalogue): PlanLine[] => [
  line(cat, 'P1', []),
  line(cat, 'P1 / 100', [['CR', J(31), 20], ['TC', J(61), 30], ['QR', 0, 5]]),
  line(cat, 'P1 / 200', [['CR', J(40), 20], ['TC', 0, 50], ['QR', J(10), 5]])];

function ends(cat: Catalogue, lines: PlanLine[], mode: 'first' | 'last'): Run {
  const pick = anchorOfProject(lines, mode === 'last');
  return plan(cat, lines, mode, pick ? { line: pick.line, code: cat.codes[pick.node]! } : null);
}
const ORPHAN_NOTE = "1 activity(ies) with no predecessor start when the first activity 'Gate A' ends.";

describe('the first item of the project (Dom_CpmAnchors.FirstNode, FirstNodes)', () => {
  it('R-PLN-16 F is the lowest node carried open, or completed; of the upper line, else of the line itself', () => {
    expect(firstNode([false, true, false], [false, false, true])).toBe(1);
    expect(firstNode([false, true, false], [true, false, false])).toBe(0);
    expect(firstNode([false, false, false], [false, false, false])).toBe(-1);
    expect(firstNode([true, true, false], [false, false, false], 0)).toBe(1);
    const cat = qrCatalogue();
    const upper = firstNodes(qrLines(cat), cat.nets);
    expect([upper.firstOf, upper.firstFrom]).toEqual([[0, 0, 0], [0, 0, 0]]);
    expect([upper.blocked[1]![cat.at.GA!], upper.blocked[1]![cat.at.QR!]]).toEqual([true, false]);
    const own = firstNodes(noStepLines(cat), cat.nets);
    expect([own.firstOf, own.firstFrom]).toEqual([[-1, 1, 1], [0, 1, 2]]);
  });
});

describe('an item without any predecessor follows F (Dom_CpmPlan)', () => {
  const four = () => carry(network('A', 'B:A', 'C', 'D:C'), { A: [10, 100], B: 20, C: [5, 50], D: [7, 60] });

  it('R-PLN-16 forward: it ends its lead time after the date of F; F and what is blocked keep their date', () => {
    const e = four();
    const blocked = [true, false, false, false];
    const out = planForward(e.net, e.steps, e.known, { orphanDate: 100, orphanBlocked: blocked });
    expect(out.end).toEqual([100, 120, 105, 112]);
    expect([out.inherited, out.keptOwn]).toEqual([1, 1]);
    const none = planForward(e.net, e.steps, e.known, { orphanDate: 0, orphanBlocked: blocked });
    expect([none.end[2], none.inherited]).toEqual([50, 0]);
    expect(planForward(e.net, e.steps, e.known, { orphanDate: 100, orphanBlocked: [true, false, true, false] }).end[2]).toBe(50);
    e.steps.fail[2] = msg('LEAD_NONE', { type: 'C' });
    const broken = planForward(e.net, e.steps, e.known, { orphanDate: 100, orphanBlocked: blocked });
    expect([broken.reason, broken.end[2], broken.inherited]).toEqual([null, 50, 0]);
    e.steps.fail[2] = null;
    // Restricted to start nodes (none): C inherits all the same, D follows it.
    const restricted = planForward(e.net, e.steps, e.known, { starts: [false, false, false, false], orphanDate: 100, orphanBlocked: blocked });
    expect([restricted.end[2], restricted.end[3], restricted.hasEnd[1]]).toEqual([105, 112, false]);
  });

  it('R-PLN-16 anchored: off the ancestors of the anchor, it follows F; the anchor never does', () => {
    const e = four();
    const blocked = [true, false, false, false];
    const out = planAnchored(e.net, e.steps, e.known, 0, { orphanDate: 100, orphanBlocked: blocked });
    expect(out.reason).toBeNull();
    expect([out.end[1], out.end[2], out.end[3], out.inherited]).toEqual([120, 105, 112, 1]);
    const anchored = planAnchored(e.net, e.steps, e.known, 2, { orphanDate: 100, orphanBlocked: blocked });
    expect([anchored.end[2], anchored.inherited]).toEqual([50, 0]);
  });
});

describe('the orphan rule in the calculation of a project (Dom_CpmLevels)', () => {
  it('R-PLN-16 From First: the orphan of a line below ends its lead time after F; replayed, nothing more', () => {
    const cat = qrCatalogue();
    const lines = qrLines(cat);
    const out = ends(cat, lines, 'first');
    expect(out.text).toBe('');
    expect([out.at(1, 'QR'), out.at(0, 'GA'), out.at(1, 'CR'), out.at(0, 'PM'), out.written()]).toEqual([day('2027-01-16'), 0, J(30), J(95), 6]);
    expect(out.forwardRounds).toBeLessThanOrEqual(3);
    expect(out.noteTexts).toContain(ORPHAN_NOTE);
    expect(ends(cat, applied(lines, out.planned), 'first').written()).toBe(0);
  });

  it('R-PLN-16 From Last: the same calculation shifted', () => {
    const cat = qrCatalogue();
    const out = ends(cat, qrLines(cat), 'last');
    expect([out.text, out.at(0, 'GA'), out.at(1, 'QR'), out.written()]).toEqual(['', J(5), J(10), 6]);
    const lines = applied(qrLines(cat), out.planned);
    expect(ends(cat, lines, 'last').written()).toBe(0);
    expect(ends(cat, lines, 'first').written()).toBe(0);
  });

  it('R-PLN-16 an orphan with a date of its own: replaced', () => {
    const cat = qrCatalogue();
    expect(ends(cat, qrLines(cat, J(100)), 'first').at(1, 'QR')).toBe(J(15));
  });

  it('R-PLN-16 From Selected Date: the orphan follows F only when F is a start; an anchor is never written', () => {
    const cat = qrCatalogue();
    const all = plan(cat, qrLines(cat), 'selected', 'GA');
    expect([all.at(1, 'QR'), all.at(0, 'PM')]).toEqual([J(15), J(95)]);
    const one = plan(cat, qrLines(cat), 'selected', [null, 'CR', null]);
    expect([one.at(1, 'QR'), one.at(0, 'PM'), one.written()]).toEqual([0, J(76), 1]);
    const qr = plan(cat, qrLines(cat, J(50)), 'selected', ['GA', 'QR', null]);
    expect([qr.at(1, 'QR'), qr.at(0, 'PM')]).toEqual([0, J(76)]);
  });

  it('R-PLN-16 a completed orphan is never written; no note', () => {
    const cat = qrCatalogue();
    const out = ends(cat, [
      line(cat, 'P1', [['GA', J(10), 10], ['PM', J(90), 15]]),
      line(cat, 'P1 / 100', [['CR', J(31), 20], ['TC', J(61), 30], ['QR', J(12), 5, 'C']]),
      line(cat, 'P1 / 200', [['CR', J(40), 20], ['TC', 0, 50]])], 'first');
    expect([out.at(1, 'QR'), out.written()]).toEqual([0, 5]);
    expect(out.noteTexts).not.toContain(ORPHAN_NOTE);
  });

  it('R-PLN-16 an orphan that leads to F keeps its date; F follows it; the note says so', () => {
    const cat = catalogue(['GA:QR', 'CR:GA', 'TC:CR', 'PM:TC', 'QR'], ['Gate A', 'CR Created', 'Transition Completed', 'Post-Mortem', 'QA Review']);
    const out = ends(cat, [line(cat, 'P1', [['GA', J(10), 10], ['PM', J(90), 15], ['QR', J(2), 5]]), line(cat, 'P1 / 100', [['CR', J(31), 20], ['TC', J(61), 30]])], 'first');
    expect([out.at(0, 'QR'), out.at(0, 'GA'), out.at(0, 'PM')]).toEqual([0, J(12), J(77)]);
    expect(out.noteTexts).toContain("'QA Review' has no predecessor but leads to the first activity 'Gate A': it does not follow it.");
  });

  it('R-PLN-16 no upper step: the first item of each line below is its F', () => {
    const cat = qrCatalogue();
    const out = ends(cat, noStepLines(cat), 'first');
    expect([out.text, out.at(1, 'QR'), out.at(2, 'QR'), out.at(2, 'TC')]).toEqual(['', J(36), J(45), J(90)]);
    expect(out.noteTexts).toContain('2 activity(ies) with no predecessor start when the first activity of their PN Level ends.');
  });

  it('R-PLN-12 R-PLN-16 a loop between the levels through F is refused before any round', () => {
    const cat = catalogue(['GA:PX', 'PX:RX', 'RX'], ['Gate A', 'Part Ready', 'Rework'], ['GA', 'PX:RX', 'RX']);
    const lines = [line(cat, 'P', [['GA', J(10), 10]]), line(cat, 'P / X', [['PX', J(30), 5], ['RX', 0, 5]], '', 1)];
    expect(levelLoop(lines, cat.nets, cat.names)).toBe('Gate A -> Part Ready -> Gate A');
    expect(levelLoop(lines, cat.nets, cat.names, true)).toBe('');
    const out = ends(cat, lines, 'first');
    expect(out.text).toBe('The project steps and the PN Levels of P date each other in a loop (Gate A -> Part Ready -> Gate A). No date of this project was calculated.');
    expect(out.written()).toBe(0);
  });

  it('R-PLN-15 From Last out of reach: the plans of every pass are counted', () => {
    const cat = qrCatalogue();
    const lines = [
      line(cat, 'P1', [['GA', J(10), 10, 'C'], ['PM', J(90), 15]]),
      line(cat, 'P1 / 100', [['CR', J(31), 20], ['TC', J(61), 30]]),
      line(cat, 'P1 / 200', [['CR', J(40), 20], ['TC', 0, 50]])];
    expect(ends(cat, lines, 'first').linePlans).toBe(6);
    const last = ends(cat, lines, 'last');
    expect([last.forwardPasses, last.linePlans, last.at(0, 'PM')]).toEqual([2, 12, J(95)]);
  });

  it('R-PLN-16 an upper line read with a problem gives no F: the orphan starts on the first start', () => {
    const cat = qrCatalogue();
    const upper = line(cat, 'P1', [['PM', J(5), 15, 'C']], 'Gate A');
    upper.stored[cat.at.GA!] = J(10);
    const out = ends(cat, [upper, line(cat, 'P1 / 100', [['CR', J(31), 20], ['TC', J(61), 30], ['QR', 0, 5]]), line(cat, 'P1 / 200', [['CR', J(40), 20], ['TC', 0, 50]])], 'first');
    expect(out.at(1, 'QR')).toBe(J(16));
    expect(out.noteTexts.some((note) => note.includes('with no predecessor start'))).toBe(false);
  });

  it('R-PLN-13 R-PLN-16 From Selected Date on F completed (the start of every line): the orphan follows it, dated or not', () => {
    for (const qrDate of [0, J(50)]) {
      const cat = qrCatalogue();
      const out = plan(cat, [
        line(cat, 'P1', [['GA', J(10), 10, 'C'], ['PM', J(90), 15]]),
        line(cat, 'P1 / 100', [['CR', J(31), 20], ['TC', J(61), 30], ['QR', qrDate, 5]]),
        line(cat, 'P1 / 200', [['CR', J(40), 20], ['TC', 0, 50]])], 'selected', 'GA');
      expect([out.at(1, 'QR'), out.at(1, 'CR')]).toEqual([J(15), J(30)]);
    }
  });

  it('R-PLN-16 an inactive type read open as the anchor is never F', () => {
    const cat = catalogue(['KO', 'GA', 'CR:GA', 'QR'], ['Kick-off', 'Gate A', 'CR Created', 'QA Review']);
    const lines = (): PlanLine[] => [line(cat, 'P1', [['KO', J(0), 0], ['GA', J(10), 10]]), line(cat, 'P1 / 100', [['CR', J(31), 20], ['QR', 0, 5]])];
    expect(plan(cat, lines(), 'selected', 'KO').at(1, 'QR')).toBe(J(5));
    expect(plan(cat, lines(), 'selected', 'KO', { skipFirst: 0 }).written()).toBe(0);
  });

  it('R-PLN-16 an orphan on the upper line, From First and From Last; replayed, nothing more', () => {
    for (const gaDate of [J(10), 0]) {
      for (const mode of ['first', 'last'] as const) {
        const cat = qrCatalogue();
        const lines = [line(cat, 'P1', [['GA', gaDate, 10], ['PM', J(90), 15], ['QR', 0, 5]]), line(cat, 'P1 / 100', [['CR', J(31), 20], ['TC', J(61), 30]])];
        const out = ends(cat, lines, mode);
        if (mode === 'last') expect([out.at(0, 'GA'), out.at(0, 'QR')]).toEqual([J(25), J(30)]);
        else if (gaDate > 0) expect([out.at(0, 'QR'), out.at(0, 'PM'), out.at(0, 'GA')]).toEqual([J(15), J(75), 0]);
        else expect([out.at(0, 'GA'), out.at(0, 'QR'), out.at(0, 'PM')]).toEqual([J(11), J(16), J(76)]);
        expect([mode, gaDate, ends(cat, applied(lines, out.planned), mode).written()]).toEqual([mode, gaDate, 0]);
      }
    }
  });

  it('R-PLN-13 a line given the anchor alone that carries it completed with a date starts itself and the upper line', () => {
    const cat = qrCatalogue();
    const lines = (withCr: boolean): PlanLine[] => [
      line(cat, 'P1', [['GA', J(10), 10], ['PM', J(90), 15]]),
      line(cat, 'P1 / 100', [['CR', J(35), 20, 'C'], ['TC', J(61), 30]]),
      withCr ? line(cat, 'P1 / 200', [['CR', J(40), 20], ['TC', 0, 50]]) : line(cat, 'P1 / 200', [['TC', J(70), 50]])];
    const out = plan(cat, lines(true), 'selected', [null, 'CR', null]);
    expect([out.text, out.at(1, 'TC'), out.at(1, 'CR'), out.at(0, 'PM'), out.written(), out.skips.length]).toEqual(['', J(65), 0, J(80), 2, 0]);
    const again = plan(cat, applied(lines(true), out.planned), 'selected', [null, 'CR', null]);
    expect([again.text, again.written()]).toEqual(['', 0]);
    const all = plan(cat, lines(true), 'selected', 'CR');
    expect([all.text, all.at(2, 'TC'), all.at(0, 'PM'), all.at(1, 'TC')]).toEqual(['', J(90), J(105), 0]);
    // The type completed in one line below only: every line on it is still refused.
    const refused = plan(cat, lines(false), 'selected', 'CR');
    expect([refused.text, refused.written()]).toEqual(["'CR Created' is completed: no open activity to start from.", 0]);
    const alone = plan(cat, lines(false), 'selected', [null, 'CR', null]);
    expect([alone.text, alone.at(1, 'TC'), alone.at(0, 'PM'), alone.written()]).toEqual(['', J(65), J(85), 2]);
  });
});
