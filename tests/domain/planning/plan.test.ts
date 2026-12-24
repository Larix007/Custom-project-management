// Oracles of the passes of one line: the cases of Tst_Cpm.bas (Dom_CpmPlan), same dates.
import { describe, expect, it } from 'vitest';
import { ancestorsCutOff, planAnchored } from '../../../src/domain/planning/anchored';
import { computeFloats, isCritical } from '../../../src/domain/planning/floats';
import { effectiveDates, leadsToPresent, planForward, planLate } from '../../../src/domain/planning/forward';
import { msg } from '../../../src/domain/planning/messages';
import { by, carry, example, levelExample, network, say } from './support';

describe('forward pass (Dom_CpmPlan.PlanForward)', () => {
  it('R-PLN-08 R-PLN-06 dates each step its lead time after the latest end of its predecessors', () => {
    const e = example();
    e.known[e.at.A!] = 100;
    const out = planForward(e.net, e.steps, e.known);
    expect(out.reason).toBeNull();
    expect(out.end).toEqual([100, 110, 140, 120]);
    expect(out.linked).toEqual([false, true, true, true]);
  });

  it('R-PLN-08 passes through a type the line does not carry', () => {
    const e = example();
    e.known[e.at.A!] = 100;
    e.steps.present[e.at.B!] = false;
    const out = planForward(e.net, e.steps, e.known);
    expect(out.end[e.at.C!]).toBe(130);
    expect(out.end[e.at.D!]).toBe(110);
  });

  it('R-PLN-05 a missing lead time stops the line and names the step', () => {
    const e = example();
    e.known[e.at.A!] = 100;
    e.steps.fail[e.at.C!] = msg('LEAD_NONE', { type: 'C' });
    expect(say(planForward(e.net, e.steps, e.known).reason)).toBe("'C' has no lead time.");
  });

  it('R-PLN-05 a lead time that pushes outside the valid dates is refused', () => {
    const e = example();
    e.known[e.at.A!] = 2958400;
    e.steps.duration[e.at.B!] = 36500;
    expect(say(planForward(e.net, e.steps, e.known).reason)).toBe("The lead time of 'B' pushes the schedule outside the range of valid dates.");
  });

  it('R-PLN-12 a dated upper step is a fixed predecessor of the line below', () => {
    const e = levelExample();
    e.known[e.at.X!] = 300;
    const out = planForward(e.net, e.steps, e.known, { fixed: by(e, { G: 100 }, 0) });
    expect(out.reason).toBeNull();
    expect(out.end).toEqual([100, 100, 120, 130, 300]);
    expect(out.linked).toEqual([false, false, true, true, false]);
    const bare = planForward(e.net, e.steps, e.known);
    expect(bare.hasEnd[e.at.R!] || bare.linked[e.at.R!] || bare.hasEnd[e.at.S!]).toBe(false);
    const f = levelExample();
    const later = planForward(f.net, f.steps, f.known, { fixed: by(f, { G: 100, W: 90, S: 50 }, 0) });
    expect(later.linked[f.at.W!]).toBe(false);
    expect(later.end[f.at.R!]).toBe(120);
    expect(later.end[f.at.S!]).toBe(130);
  });

  it('R-PLN-12 the date of the same calculation wins over the stored one (EffectiveDates)', () => {
    const e = levelExample();
    const effective = effectiveDates(by(e, { G: 100, W: 80 }, 0), by(e, { G: 140 }, 0));
    expect([effective[e.at.G!], effective[e.at.W!], effective[e.at.R!]]).toEqual([140, 80, 0]);
    effective[e.at.W!] = 0;
    expect(planForward(e.net, e.steps, e.known, { fixed: effective }).end[e.at.R!]).toBe(160);
  });

  it('R-PLN-12 a completed item holds its date: nothing after it goes back before it', () => {
    const e = levelExample();
    e.steps.present[e.at.R!] = false;
    const fixed = by(e, { G: 100 }, 0);
    const held = planForward(e.net, e.steps, e.known, { fixed, held: by(e, { R: 300 }, 0) });
    expect(held.reason).toBeNull();
    expect(held.end[e.at.R!]).toBe(300);
    expect(held.linked[e.at.R!]).toBe(false);
    expect(held.end[e.at.S!]).toBe(310);
    expect(planForward(e.net, e.steps, e.known, { fixed }).end[e.at.S!]).toBe(110);
  });

  it('R-PLN-12 a completed upper step is held at its date, an open one follows its predecessor', () => {
    const e = carry(network('E', 'G:E', 'R:G'), { R: 20 });
    const fixed = by(e, { E: 500, G: 100 }, 0);
    const held = planForward(e.net, e.steps, e.known, { fixed, held: by(e, { G: 100 }, 0) });
    expect([held.end[1], held.end[2]]).toEqual([100, 120]);
    expect(planForward(e.net, e.steps, e.known, { fixed }).end[2]).toBe(520);
  });

  it('R-PLN-13 from a start node only what it reaches moves', () => {
    const e = carry(network('G', 'R:G', 'A', 'B:A'), { R: 20, A: [5, 50], B: [10, 999] });
    const fixed = by(e, { G: 100 }, 0);
    expect(planForward(e.net, e.steps, e.known, { fixed }).end[e.at.B!]).toBe(60);
    const from = planForward(e.net, e.steps, e.known, { fixed, fromNode: e.at.G! });
    expect(from.end[e.at.R!]).toBe(120);
    expect(from.end[e.at.B!]).toBe(999);
    expect(from.linked[e.at.B!]).toBe(false);
    const l = levelExample();
    expect(leadsToPresent(l.net.succs, l.at.G!, l.steps.present)).toBe(true);
    expect(leadsToPresent(l.net.succs, l.at.S!, l.steps.present)).toBe(false);
  });

  it('R-PLN-13 a start never goes through a completed item', () => {
    const e = carry(network('GB', 'CRC:GB', 'CRA:CRC', 'F5012:CRA', 'NNPO:F5012'), { NNPO: [30, 700] });
    const options = { fixed: by(e, { GB: 300 }, 0), held: by(e, { CRC: 400, CRA: 420, F5012: 450 }, 0) };
    const from = planForward(e.net, e.steps, e.known, { ...options, fromNode: 0 });
    expect(from.end[4]).toBe(700);
    expect(from.linked[4]).toBe(false);
    expect(planForward(e.net, e.steps, e.known, options).end[4]).toBe(480);
  });

  it('R-PLN-13 several start nodes; none given, nothing moves; no array, forward everywhere', () => {
    const e = carry(network('G', 'R:G', 'H', 'T:H', 'K', 'U:K'), { R: [20, 1], T: [10, 2], U: [5, 3] });
    const options = { fixed: by(e, { G: 100, H: 200 }, 0), held: by(e, { K: 300 }, 0) };
    const some = planForward(e.net, e.steps, e.known, { ...options, starts: by(e, { G: true, H: true }, false) });
    expect([some.end[e.at.R!], some.end[e.at.T!], some.end[e.at.U!]]).toEqual([120, 210, 3]);
    expect(some.linked[e.at.U!]).toBe(false);
    const none = planForward(e.net, e.steps, e.known, { ...options, starts: by(e, {}, false) });
    expect(none.linked.some(Boolean)).toBe(false);
    expect(planForward(e.net, e.steps, e.known, options).end[e.at.U!]).toBe(305);
    const h = carry(network('S', 'K:S', 'U:K'), { U: [5, 7] });
    const stopped = planForward(h.net, h.steps, h.known, { fixed: by(h, { S: 100 }, 0), held: by(h, { K: 300 }, 0), starts: by(h, { S: true }, false) });
    expect(stopped.end[2]).toBe(7);
  });
});

describe('anchored pass (Dom_CpmPlan.PlanAnchored)', () => {
  it('R-PLN-10 R-PLN-11 the anchor keeps its date, its ancestors end when it starts, the rest follows', () => {
    const e = example();
    e.known[e.at.A!] = 50;
    e.known[e.at.B!] = 200;
    const out = planAnchored(e.net, e.steps, e.known, e.at.B!);
    expect(out.reason).toBeNull();
    expect(out.end).toEqual([190, 200, 230, 210]);
    expect(out.linked).toEqual([true, true, true, true]);
  });

  it('R-PLN-11 another branch of an ancestor is dated from that ancestor', () => {
    const e = example();
    e.known[e.at.C!] = 300;
    e.known[e.at.D!] = 999;
    const out = planAnchored(e.net, e.steps, e.known, e.at.C!);
    expect(out.reason).toBeNull();
    expect(out.end).toEqual([260, 270, 300, 280]);
  });

  it('R-PLN-10 R-PLN-12 a dated upper step: the ancestors at the earliest after it, never later than the anchor allows', () => {
    const e = levelExample();
    e.known[e.at.S!] = 200;
    expect(planAnchored(e.net, e.steps, e.known, e.at.S!).end[e.at.R!]).toBe(190);
    e.known[e.at.X!] = 300;
    const out = planAnchored(e.net, e.steps, e.known, e.at.S!, { fixed: by(e, { G: 100 }, 0) });
    expect(out.reason).toBeNull();
    expect(out.end).toEqual([100, 100, 120, 200, 300]);
    expect(out.linked[e.at.R!]).toBe(true);
    const f = levelExample();
    f.known[f.at.S!] = 200;
    const conflict = planAnchored(f.net, f.steps, f.known, f.at.S!, { fixed: by(f, { G: 185 }, 0) });
    expect(conflict.reason).toBeNull();
    expect([conflict.end[f.at.G!], conflict.end[f.at.R!], conflict.end[f.at.S!]]).toEqual([185, 190, 200]);
  });

  it('R-PLN-12 anchored after a completed item: at the earliest after its date', () => {
    const e = carry(network('G', 'R:G', 'S:R', 'T:S'), { S: 10, T: [5, 400] });
    const out = planAnchored(e.net, e.steps, e.known, 3, { fixed: by(e, { G: 100 }, 0), held: by(e, { R: 300 }, 0) });
    expect(out.reason).toBeNull();
    expect([out.end[1], out.end[2], out.end[3]]).toEqual([300, 310, 400]);
  });

  it('R-PLN-17 the links into the types the other level carries are cut, dated or not', () => {
    const e = carry(network('GA', 'CR:GA', 'TC:CR', 'PM:TC'), { GA: [10, 10], PM: [15, 90] });
    const whole = planAnchored(e.net, e.steps, e.known, 3);
    expect(whole.reason).toBeNull();
    expect(whole.end[0]).toBe(75);
    const cut = by(e, { CR: true, TC: true }, false);
    const out = planAnchored(e.net, e.steps, e.known, 3, { cut });
    expect(out.reason).toBeNull();
    expect(out.linked[0]).toBe(false);
    expect(out.end[0]).toBe(10);
    expect(out.end[2]).toBe(75);
    expect(ancestorsCutOff(e.net, e.steps.present, 3, { cut })).toBe(1);
  });

  it('R-PLN-17 counts the present ancestors an anchor no longer reaches (AncestorsCutOff)', () => {
    const e = carry(network('GA', 'CR:GA', 'TC:CR', 'PM:TC'), { GA: 0, PM: 0 });
    expect(ancestorsCutOff(e.net, e.steps.present, 3, { fixed: by(e, {}, 0) })).toBe(0);
    expect(ancestorsCutOff(e.net, e.steps.present, 3, { fixed: by(e, { CR: 40, TC: 61 }, 0) })).toBe(1);
  });
});

describe('backward pass (Dom_CpmPlan.PlanLate)', () => {
  it('R-PLN-09 a step ends at the latest when the first of its successors starts', () => {
    const e = example();
    const late = planLate(e.net, e.steps, by(e, { C: 300, D: 250 }, 0), by(e, {}, 0));
    // B must end before C starts (300 - 30 = 270) and before D starts (250 - 10 = 240).
    expect(late.lateEnd).toEqual([230, 240, 300, 250]);
    expect(late.lateStart).toEqual([225, 230, 270, 240]);
    expect(late.hasLate).toEqual([true, true, true, true]);
  });

  it('R-PLN-09 a deadline of the other level bounds a step; an unreadable start leaves what precedes undated', () => {
    const e = example();
    const late = planLate(e.net, e.steps, by(e, { C: 300 }, 0), by(e, { B: 200 }, 0));
    expect(late.lateEnd[e.at.B!]).toBe(200);
    expect(late.lateEnd[e.at.A!]).toBe(190);
    e.steps.fail[e.at.B!] = msg('LEAD_NONE', { type: 'B' });
    const broken = planLate(e.net, e.steps, by(e, { C: 300 }, 0), by(e, {}, 0));
    expect(broken.hasLate[e.at.B!]).toBe(true);
    expect(broken.hasLate[e.at.A!]).toBe(false);
  });
});

describe('float and critical path (Dom_CpmPlan.ComputeFloats)', () => {
  it('R-PLN-24 the float is the latest end minus the date; zero is critical', () => {
    const e = example();
    const out = computeFloats(e.net, e.steps.present, [100, 110, 140, 120], e.steps.duration);
    expect(out.float).toEqual([0, 0, 0, 20]);
    expect(out.hasFloat).toEqual([true, true, true, true]);
    expect(out.float.map((float, node) => isCritical(out.hasFloat[node]!, float))).toEqual([true, true, true, false]);
  });

  it('R-PLN-24 a passed-through node has no float and lasts nothing', () => {
    const e = example();
    e.steps.present[e.at.B!] = false;
    const out = computeFloats(e.net, e.steps.present, [100, 0, 140, 120], e.steps.duration);
    expect(out.hasFloat[e.at.B!]).toBe(false);
    expect([out.float[e.at.A!], out.float[e.at.C!], out.float[e.at.D!]]).toEqual([10, 0, 20]);
  });

  it('R-PLN-24 no present step, no float', () => {
    const e = network('A', 'B:A', 'C:B', 'D:B');
    expect(computeFloats(e.net, e.steps.present, [0, 0, 0, 0], e.steps.duration).hasFloat.some(Boolean)).toBe(false);
  });
});
