// Oracles of the rounds, second series: the cases of Tst_CpmLevels2.bas (cuts, held dates, notes), same dates.
import { describe, expect, it } from 'vitest';
import type { PlanLine } from '../../../src/domain/planning/lines';
import { catalogue, J, line, plan, type Catalogue } from './levels-support';

const ESYNC_NAMES = ['Gate A', 'DVP Approval', 'Substantiation Hardware Development', 'PPAP Interim B Development', 'Hardware Promise on Dock', 'FAIR Validation',
  'Trial Fit', 'Key Characteristic Comparison', 'DVPM Completion', 'Contingency Hardware Order'];
/** GA -> DVP -> SHD -> PPAP -> HPOD; FV, TF, KCC after DVP and HPOD; DVPM after FV, TF and KCC; CHO after DVPM. */
const esync = (): Catalogue => catalogue(
  ['GA', 'DVP:GA', 'SHD:DVP', 'PPAP:SHD', 'HPOD:PPAP', 'FV:DVP;HPOD', 'TF:DVP;HPOD', 'KCC:DVP;HPOD', 'DVPM:FV;TF;KCC', 'CHO:DVPM'], ESYNC_NAMES);
const esyncLines = (cat: Catalogue, trialFit: number, cho: number): PlanLine[] => [
  line(cat, 'P1', [['GA', J(170), 20, 'C']]),
  line(cat, 'P1 / 100', [['DVP', J(230), 60], ['SHD', J(350), 120], ['PPAP', J(380), 30], ['HPOD', J(390), 10], ['FV', J(510), 120], ['TF', J(trialFit), 1, 'C'],
    ['KCC', J(391), 1], ['DVPM', J(530), 20], ['CHO', J(cho), 60]])];
const CUT_BY_LEVELS = "1 project step(s) before 'A' were not recalculated: PN Level activities stand between them and it.";

describe('the rounds, cuts and held dates (Dom_CpmLevels, second series)', () => {
  it('R-PLN-13 an upper step of the anchor type, completed or open, dates the upper line then the lines below', () => {
    for (const done of [true, false]) {
      const cat = catalogue(['GA', 'GB:GA', 'CR:GB', 'TC:CR', 'PM:TC']);
      const out = plan(cat, [
        line(cat, 'P1', [done ? ['GA', J(10), 10, 'C'] : ['GA', J(10), 10], ['GB', J(5), 15], ['PM', J(90), 15]]),
        line(cat, 'P1 / 100', [['CR', J(31), 20], ['TC', J(61), 30]])], 'selected', 'GA');
      expect([out.text, out.at(0, 'GB'), out.at(1, 'CR'), out.at(1, 'TC'), out.at(0, 'PM'), out.skips.length]).toEqual(['', J(25), J(45), J(75), 0, 0]);
    }
  });

  it('R-PLN-17 a diamond: what precedes an undated step of the other level on the way to the anchor keeps its date', () => {
    const diamond = (): Catalogue => catalogue(['K', 'S:K', 'M:S', 'N:M', 'A:N;K']);
    let cat = diamond();
    const below = plan(cat, [line(cat, 'P1', [['S', 0, 10]]), line(cat, 'P1 / 100', [['K', J(104), 5], ['M', 0, 20], ['N', J(119), 30], ['A', J(25), 0]])], 'selected', { line: 1, code: 'A' });
    expect([below.text, below.at(1, 'K'), below.at(1, 'M'), below.at(1, 'N'), below.written(0), below.skips.length]).toEqual(['', 0, J(-5), J(25), 0, 0]);
    cat = diamond();
    const upper = plan(cat, [line(cat, 'P1', [['K', J(104), 5], ['M', 0, 20], ['N', J(119), 30], ['A', J(25), 0]]), line(cat, 'P1 / 100', [['S', 0, 10]])], 'selected', 'A');
    expect([upper.text, upper.at(0, 'K'), upper.at(0, 'M'), upper.at(0, 'N')]).toEqual(['', 0, J(-5), J(25)]);
    expect(upper.noteTexts).toContain(CUT_BY_LEVELS);
  });

  it('R-PLN-13 the anchor type open without a date in one line, completed in another: refused, but not as "completed"', () => {
    const cat = catalogue(['GA', 'CR:GA', 'TC:CR', 'PM:TC'], ['Gate A', 'CR Created', 'Transition Completed', 'Post-Mortem']);
    const out = plan(cat, [
      line(cat, 'P1', [['GA', J(10), 10], ['PM', J(90), 15]]),
      line(cat, 'P1 / 100', [['CR', 0, 20], ['TC', J(61), 30]]),
      line(cat, 'P1 / 200', [['CR', J(31), 20, 'C'], ['TC', J(70), 30]])], 'selected', 'CR');
    expect([out.text, out.written()]).toEqual(["no dated 'CR Created' activity to start from.", 0]);
  });

  it('R-PLN-10 R-PLN-17 a completed item in the chain: the open chain before it is redated from the anchor', () => {
    const cat = esync();
    const out = plan(cat, esyncLines(cat, 391, 585), 'selected', { line: 1, code: 'CHO' });
    expect(out.text).toBe('');
    expect(['DVP', 'SHD', 'PPAP', 'HPOD', 'FV', 'KCC', 'DVPM', 'TF'].map((code) => out.at(1, code)))
      .toEqual([J(225), J(345), J(375), J(385), J(505), J(386), J(525), 0]);
    expect([out.written(0), out.skips.length, out.notes.length]).toEqual([0, 0, 0]);
  });

  it('R-PLN-17 a completed item before what precedes it: the data are not repaired, the note says so', () => {
    const cat = esync();
    const out = plan(cat, esyncLines(cat, 380, 585), 'selected', { line: 1, code: 'CHO' });
    expect([out.text, out.at(1, 'HPOD'), out.at(1, 'DVP'), out.at(1, 'FV'), out.at(1, 'DVPM')]).toEqual(['', J(385), J(225), J(505), J(525)]);
    expect(out.noteTexts).toContain('1 date(s) of P1 / 100 end after a completed activity that follows them: its completion date is kept.');
    for (const cho of [584, 586, 589, 590, 591]) {
      const moved = plan(cat, esyncLines(cat, 380, cho), 'selected', { line: 1, code: 'CHO' });
      expect(moved.text).toBe('');
      if (cho < 590) {
        const shift = cho - 585;
        expect([cho, moved.at(1, 'DVP'), moved.at(1, 'HPOD'), moved.at(1, 'DVPM')]).toEqual([cho, J(225 + shift), J(385 + shift), J(525 + shift)]);
      } else expect([cho, moved.written(), moved.notes.length]).toEqual([cho, 0, 0]);
    }
  });

  it('R-PLN-17 the notes on a diamond with a completed upper step', () => {
    for (const diamond of [true, false]) {
      const cat = catalogue(['P', 'X:P', diamond ? 'A:X;P' : 'A:X']);
      const out = plan(cat, [line(cat, 'P1', [['P', J(10), 10], ['X', J(20), 5, 'C'], ['A', J(90), 15]]), line(cat, 'P1 / 100', [['X', J(30), 5]])], 'selected', 'A');
      expect(out.text).toBe('');
      expect(out.noteTexts).not.toContain(CUT_BY_LEVELS);
      if (diamond) {
        expect([out.at(0, 'P'), out.at(1, 'X')]).toEqual([J(75), J(80)]);
        expect(out.noteTexts).toEqual(['1 date(s) of P1 end after a completed activity that follows them: its completion date is kept.']);
      } else {
        expect(out.written()).toBe(0);
        expect(out.noteTexts).toEqual(["1 project step(s) before 'A' were not recalculated: a completed project step stands between them and it."]);
      }
    }
  });

  it('R-PLN-07 a line below dated with the own links of the upper steps moves nothing; on the catalogue alone it would', () => {
    for (const aligned of [false, true]) {
      for (const done of [false, true]) {
        const own = ['GA', 'CRAM:GA', 'X:CRAM', 'GB:GA', 'RM:GB'];
        const cat = catalogue(own, undefined, aligned ? own : ['GA', 'CRAM:GA', 'X:CRAM', 'GB:X', 'RM:GB']);
        const out = plan(cat, [
          line(cat, 'P1', [['GA', J(10), 10, 'C'], ['CRAM', J(35), 25], done ? ['GB', J(25), 15, 'C'] : ['GB', J(25), 15]]),
          line(cat, 'P1 / 100', [['RM', J(26), 1]], '', 1)], 'selected', 'GA');
        expect(out.text).toBe('');
        if (aligned || done) expect([aligned, done, out.written()]).toEqual([aligned, done, 0]);
        else expect(out.at(1, 'RM')).toBe(J(36));
      }
    }
  });

  it('R-PLN-12 the date a step starts from when a predecessor is on the other level (the rule of the dependencies window)', () => {
    const net = (): Catalogue => catalogue(['V', 'X:V', 'W', 'Y:X;W']);
    const check = (lines: (cat: Catalogue) => PlanLine[], index: number, base: number): void => {
      const cat = net();
      const out = plan(cat, lines(cat), 'selected', { line: index, code: 'W' });
      expect([out.text, out.at(index, 'Y')]).toEqual(['', base + 20]);
    };
    // X completed in the line below (J30), open above (J90): held at J30, W (J45) drives.
    check((cat) => [line(cat, 'P1', [['X', J(90), 10]]), line(cat, 'P1 / 100', [['V', J(10), 5], ['X', J(30), 10, 'C'], ['W', J(45), 5], ['Y', J(50), 20]])], 1, J(45));
    // X absent from the line below: the date of the upper step (J90).
    check((cat) => [line(cat, 'P1', [['X', J(90), 10]]), line(cat, 'P1 / 100', [['V', J(10), 5], ['W', J(45), 5], ['Y', J(50), 20]])], 1, J(90));
    // X open above (J20), V before it below (J60): not held, it ends with V.
    check((cat) => [line(cat, 'P1', [['X', J(20), 10]]), line(cat, 'P1 / 100', [['V', J(60), 5], ['W', J(45), 5], ['Y', J(50), 20]])], 1, J(60));
    // The same, X completed above: held at J20, W (J45) drives.
    check((cat) => [line(cat, 'P1', [['X', J(20), 10, 'C']]), line(cat, 'P1 / 100', [['V', J(60), 5], ['W', J(45), 5], ['Y', J(50), 20]])], 1, J(45));
    // The upper line: X completed there (J30), open in one line below (J90): held at J30.
    check((cat) => [line(cat, 'P1', [['X', J(30), 10, 'C'], ['W', J(45), 5], ['Y', J(50), 20]]), line(cat, 'P1 / 100', [['X', J(90), 10]]), line(cat, 'P1 / 200', [['X', J(70), 10, 'C']])], 0, J(45));
    // Completed everywhere below: the latest of all (J70).
    check((cat) => [line(cat, 'P1', [['X', J(30), 10, 'C'], ['W', J(45), 5], ['Y', J(50), 20]]), line(cat, 'P1 / 100', [['X', J(60), 10, 'C']]), line(cat, 'P1 / 200', [['X', J(70), 10, 'C']])], 0, J(70));
  });
});
