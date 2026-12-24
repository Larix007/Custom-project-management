// Oracles ported from the VBA tests of the Tracker (tests/Tst_Links.bas).
import { describe, expect, it } from 'vitest';
import type { TypeNode } from '../../../src/domain/work/deps/graph';
import {
  buildLinks, effectiveDates, firstFollowers, firstNode, fixedDates, floatText, followsFirst, heading, latestPosition, nodeLinks, standsForType,
} from '../../../src/domain/work/deps/links';

const nodes = (texts: string[], flags: boolean[] = [], upper: boolean[] = [true, true, false, false]): TypeNode[] =>
  texts.map((text, index) => ({ code: 'ABCD'[index]!, predecessors: text === '' ? [] : text.split(';'), parallel: flags[index], upper: upper[index] }));
const TYPES = ['', 'A', 'A', 'B;C'];
const NONE = ['', '', '', ''];

describe('links of a line (R-SCH-39, R-SCH-40, R-SCH-41, R-SCH-42, C-SCH-27)', () => {
  it('R-SCH-39 lists the predecessors then the successors of a node, in display order', () => {
    const network = buildLinks(nodes(TYPES), NONE, NONE, false);
    expect(network.order).not.toBeNull();
    expect(network.sources[3]).toBe('type');
    expect(nodeLinks(network, 0)).toEqual([{ direction: 'after', node: 1, source: 'type' }, { direction: 'after', node: 2, source: 'type' }]);
    expect(nodeLinks(network, 3)).toEqual([{ direction: 'before', node: 1, source: 'type' }, { direction: 'before', node: 2, source: 'type' }]);
    expect(nodeLinks(network, 1).map((link) => link.node)).toEqual([0, 3]);
    expect(nodeLinks(network, 9)).toEqual([]);
  });

  it('R-SCH-39 an own text replaces the links of the type and says so on both sides', () => {
    const network = buildLinks(nodes(TYPES), ['', '', 'B', ''], NONE, false);
    expect(network.sources[2]).toBe('own');
    expect(nodeLinks(network, 2)[0]).toEqual({ direction: 'before', node: 1, source: 'own' });
    expect(nodeLinks(network, 0)).toHaveLength(1);
    const b = nodeLinks(network, 1);
    expect(b).toHaveLength(3);
    expect(b[1]!.source).toBe('own');
    expect(b[2]!.source).toBe('type');
  });

  it('R-SCH-39 an upper step reads the own links of the upper line in a lower line only', () => {
    const upperOwn = ['', 'C', '', 'A'];
    const lower = buildLinks(nodes(TYPES), NONE, upperOwn, true);
    expect(lower.sources[1]).toBe('upper');
    expect(lower.sources[3]).toBe('type');
    expect(nodeLinks(lower, 1)[0]!.node).toBe(2);
    const upper = buildLinks(nodes(TYPES), NONE, upperOwn, false);
    expect(upper.sources[1]).toBe('type');
    expect(nodeLinks(upper, 1)[0]!.node).toBe(0);
    expect(buildLinks(nodes(TYPES), ['', 'A', '', ''], upperOwn, true).sources[1]).toBe('own');
  });

  it('R-SCH-39 without any type link the source is the display order', () => {
    const network = buildLinks(nodes(NONE, [false, false, true, false]), NONE, NONE, false);
    expect(network.sources[2]).toBe('order');
    expect(nodeLinks(network, 2)[0]!.node).toBe(0);
    expect(nodeLinks(network, 3)).toHaveLength(2);
    expect(nodeLinks(network, 3)[0]!.source).toBe('order');
  });

  it('R-SCH-124 finds F on the upper line first, else on the line itself', () => {
    expect(firstNode([false, false, true, false], [true, true, true, true])).toBe(2);
    expect(firstNode([false, false, false, false], [false, true, true, false])).toBe(1);
    expect(firstNode([false, false, false, false], [false, false, false, false])).toBe(-1);
  });

  it('R-SCH-40 an item without predecessor follows F, F itself and what F waits for aside', () => {
    const network = buildLinks(nodes(['', 'A', '', 'B']), NONE, NONE, false);
    expect(followsFirst(2, 0, network.preds)).toBe(true);
    expect(followsFirst(0, 0, network.preds)).toBe(false);
    expect(followsFirst(1, 0, network.preds)).toBe(false);
    expect(followsFirst(2, -1, network.preds)).toBe(false);
    expect(firstFollowers(0, network.preds, [true, true, true, true])).toEqual([2]);
    expect(firstFollowers(0, network.preds, [true, true, false, true])).toEqual([]);
    const chain = buildLinks(nodes(['', 'A', 'B'], [], []), ['', '', ''], ['', '', ''], false);
    expect(followsFirst(0, 2, chain.preds)).toBe(false);
  });

  it('R-SCH-32 a loop is told and the links are still given', () => {
    const network = buildLinks(nodes(['B', 'A'], [], []), ['', ''], ['', ''], false);
    expect(network.order).toBeNull();
    expect(network.loop.length).toBeGreaterThan(0);
    expect(network.preds).toHaveLength(2);
  });

  it('R-SCH-41 the determining predecessor is the latest, the first on a tie', () => {
    expect(latestPosition([0, 45000, 45010, 45010])).toBe(2);
    expect(latestPosition([45020, 0, 45010])).toBe(0);
    expect(latestPosition([0, 0])).toBe(-1);
    expect(latestPosition([])).toBe(-1);
  });

  it('R-SCH-41 a node the line does not plan lets the dates through, unless a date fixes it', () => {
    const network = buildLinks(nodes(TYPES), NONE, NONE, false);
    expect(effectiveDates(network, [45000, 0, 45010, 0], [true, false, true, true])).toEqual([45000, 45000, 45010, 0]);
    expect(effectiveDates(network, [45000, 45020, 45010, 0], [true, false, true, true])[1]).toBe(45020);
    expect(effectiveDates(network, [0, 0, 0, 0], [false, false, false, false])[3]).toBe(0);
    expect(effectiveDates({ preds: [], order: null }, [45000, 0, 0, 0], [true, false, false, false])[0]).toBe(0);
  });

  it('R-SCH-123 a date completed in the line is held; the other level dates what the line does not plan', () => {
    const fixed = fixedDates([45000, 0, 45010, 0], [true, false, true, false], [[45090, 45020, 45030, 0]], [[false, false, true, false]]);
    expect(fixed.dates).toEqual([45000, 45020, 45030, 0]);
    expect([fixed.held[0], fixed.fromOwn[0]]).toEqual([true, true]);
    expect([fixed.held[1], fixed.fromOwn[1]]).toEqual([false, false]);
    expect([fixed.held[2], fixed.fromOwn[2]]).toEqual([true, false]);
    expect(fixedDates([45000, 0, 0, 0], [false, false, false, false], [], []).dates[0]).toBe(0);
  });

  it('R-SCH-122 an open item stands for its type before a completed one, then the later date', () => {
    expect(standsForType(45000, false, 0, false)).toBe(true);
    expect(standsForType(45000, true, 45010, false)).toBe(true);
    expect(standsForType(45020, false, 45010, true)).toBe(false);
    expect(standsForType(45020, false, 45010, false)).toBe(true);
  });

  it('R-SCH-42, R-SCH-125 words the heading of an item and its float', () => {
    expect(floatText(true, 3)).toBe('3 d');
    expect(floatText(true, -2)).toBe('-2 d');
    expect(floatText(false, 3)).toBe('');
    expect(heading({ type: 'Gate B Completion', code: 'GATE_B', status: 'OPEN', due: '2027-04-27', float: '3 d', critical: true, sentence: 'Its predecessors are its own: they replace those of its type.' }))
      .toBe('Gate B Completion (GATE_B): OPEN, due 2027-04-27, float 3 d, critical. Its predecessors are its own: they replace those of its type.');
    expect(heading({ type: 'Gate B Completion', code: 'GATE_B', status: 'CANCELLED', due: '', float: '', critical: false, sentence: 'Cancelled: the dates ignore it.' })).toContain('Cancelled');
  });
});
