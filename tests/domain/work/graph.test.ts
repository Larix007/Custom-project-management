// Oracles ported from the VBA tests of the Tracker (Tst_Cpm.bas: Dom_TypeGraph; Tst_Phases.bas: own predecessors).
// Inventory: C-SCH-08 (separators of code lists), C-SCH-28 (fallback chain when no link is given).
import { describe, expect, it } from 'vitest';
import {
  acceptOwn, ancestors, buildGraph, chainPredecessors, citesPredecessor, displayPredecessors, findLoop, formatPath, groupLinks,
  lineLinks, normalizePredecessors, ownLoop, predecessorProblem, sortedPositions, splitCodes, type OwnByLine, type TypeNode,
} from '../../../src/domain/work/deps/graph';

describe('type network: predecessor texts (R-SCH-05)', () => {
  it('R-SCH-05 normalizes: upper case, trimmed, comma read, each once', () => {
    expect(normalizePredecessors(' launch_ece , GA_QCE;launch_ece')).toBe('LAUNCH_ECE;GA_QCE');
    expect(displayPredecessors('a;b')).toBe('A, B');
    expect(splitCodes('  ')).toEqual([]);
    expect(citesPredecessor('A;B', 'b')).toBe(true);
    expect(citesPredecessor('A;BC', 'B')).toBe(false);
  });
});

describe('type network: loops and order (R-SCH-06, R-SCH-32, R-SCH-33, R-SCH-38)', () => {
  it('R-SCH-33 chains the display order; a parallel type shares the predecessors of the previous one', () => {
    expect(chainPredecessors(['A', 'B', 'C', 'D'], [false, false, true, false])).toEqual([[], ['A'], ['A'], ['B', 'C']]);
  });

  it('R-SCH-06 finds the loop in the order of the work', () => {
    const links = new Map([['LAUNCH_MAM', ['LAUNCH_BC']], ['GA_WRITEUP', ['LAUNCH_MAM']]]);
    expect(formatPath(findLoop('LAUNCH_BC', 'GA_WRITEUP', links))).toBe('LAUNCH_BC -> LAUNCH_MAM -> GA_WRITEUP -> LAUNCH_BC');
    expect(findLoop('X', 'x', links)).toHaveLength(2);
    expect(findLoop('LAUNCH_BC', 'OTHER', links)).toEqual([]);
  });

  it('R-SCH-06 refuses a type as its own predecessor, an unknown code, a loop', () => {
    const links = new Map<string, string[]>([['A', []], ['B', ['A']], ['C', ['B']]]);
    expect(predecessorProblem('A', 'a', links)).toMatchObject({ kind: 'self', code: 'A' });
    expect(predecessorProblem('A', 'ZZ', links)).toMatchObject({ kind: 'unknown', code: 'ZZ' });
    expect(predecessorProblem('A', 'C', links)).toMatchObject({ kind: 'loop', code: 'C', path: ['A', 'B', 'C', 'A'] });
    expect(predecessorProblem('C', 'A;B', links)).toBeNull();
  });

  it('R-SCH-32 builds one node per type with a stable topological order (Kahn)', () => {
    const graph = buildGraph(['A', 'B', 'C', 'D'], ['', 'A', 'B', 'B']);
    expect(graph.order).toEqual([0, 1, 2, 3]);
    expect(graph.succs[1]).toHaveLength(2);
    expect(ancestors(graph.preds, 3)).toEqual([true, true, false, false]);
    const loop = buildGraph(['A', 'B'], ['B', 'A']);
    expect(loop.order).toBeNull();
    expect(formatPath(loop.loop)).toMatch(/A -> B|B -> A/);
    const chain = buildGraph(['A', 'B', 'C'], ['', '', ''], [false, false, true]);
    expect(chain.preds[1]).toEqual([0]);
    expect(chain.preds[2]).toEqual([0]);
    expect(buildGraph(['A', 'B'], ['', 'A;UNKNOWN']).preds[1]).toEqual([0]);
  });

  it('R-SCH-38 sorts by key then name, a blank key last', () => {
    expect(sortedPositions([20, 10, '', 10], ['x', 'b', 'a', 'a'])).toEqual([3, 1, 0, 2]);
  });
});

describe('type network: own predecessors of an item (R-SCH-34, R-SCH-35, R-SCH-36, R-SCH-37)', () => {
  const nodes = (typeTexts: string[], parallelB = false): TypeNode[] => [
    { code: 'A', predecessors: splitCodes(typeTexts[0]) },
    { code: 'B', predecessors: splitCodes(typeTexts[1]), parallel: parallelB, upper: true },
    { code: 'C', predecessors: splitCodes(typeTexts[2]) },
  ];
  /** The loop as the calculation itself would meet it. */
  const calculationLoops = (list: TypeNode[], lineKey: string, code: string, proposed: string, byLine: OwnByLine): boolean => {
    const level = new Map(byLine.get('P1|X1'));
    const project = new Map(byLine.get('P1|'));
    (lineKey === 'P1|' ? project : level).set(code, splitCodes(proposed));
    const links = lineLinks(list, level, project);
    return buildGraph(list.map((node) => node.code), list.map((node) => links.get(node.code) ?? [])).order === null;
  };
  const check = (refused: boolean, code: string, proposed: string, lineKey: string, typeTexts: string[], parallelB: boolean, byLine: OwnByLine): void => {
    const list = nodes(typeTexts, parallelB);
    const found = ownLoop(code, proposed, lineKey, 'P1|', list, byLine);
    expect(found.path.length > 0).toBe(refused);
    if (refused) expect(found.line).toBe('P1|X1');
    expect(calculationLoops(list, lineKey, code, proposed, byLine)).toBe(refused);
  };

  it('R-SCH-36 refuses own predecessors that loop in a line, through an upper step or the chain', () => {
    const level = new Map<string, string[]>();
    const project = new Map<string, string[]>();
    const byLine: OwnByLine = new Map([['P1|', project], ['P1|X1', level]]);
    let typeTexts = ['', '', 'A'];
    check(false, 'A', 'B', 'P1|X1', typeTexts, false, byLine);
    project.set('B', ['A']);
    check(true, 'A', 'B', 'P1|X1', typeTexts, false, byLine);
    project.clear();
    level.set('A', ['B']);
    check(true, 'B', 'A', 'P1|', typeTexts, false, byLine);
    level.set('B', ['Z']);
    check(false, 'B', 'A', 'P1|', typeTexts, false, byLine);
    level.clear();
    typeTexts = ['', '', ''];
    check(true, 'A', 'C', 'P1|X1', typeTexts, false, byLine);
    check(false, 'C', 'A', 'P1|X1', typeTexts, false, byLine);
    check(false, 'A', 'B', 'P1|X1', typeTexts, true, byLine);
  });

  it('R-SCH-34 an own text replaces the links of the type; without any, the catalogue applies', () => {
    const list = nodes(['', 'A', 'B']);
    expect(groupLinks(list, undefined)).toEqual([[], ['A'], ['B']]);
    expect(groupLinks(list, new Map([['C', ['A']]]))).toEqual([[], ['A'], ['A']]);
    expect(groupLinks(nodes(['', '', '']), new Map([['C', ['A']]]))).toEqual([[], ['A'], ['A']]);
  });

  it('R-SCH-35 a lower line takes the own links of an upper step from the upper line', () => {
    const links = lineLinks(nodes(['', 'A', 'B']), new Map(), new Map([['B', ['C']], ['A', ['C']]]));
    expect(links.get('B')).toEqual(['C']);
    expect(links.get('A')).toEqual([]);
  });

  const template = (refusedCodes: string, proposals: [string, string, string][], typeTexts: string[], projectB: boolean): void => {
    const list: TypeNode[] = ['A', 'B', 'C', 'D'].map((code, index) => ({ code, predecessors: splitCodes(typeTexts[index]), upper: projectB && code === 'B' }));
    const byLine: OwnByLine = new Map();
    const refused = acceptOwn(proposals.map(([line, code, predecessors]) => ({ line, code, predecessors })), 'P1|', list, byLine);
    expect(proposals.filter((_, index) => refused.has(index)).map((proposal) => proposal[1]).join('')).toBe(refusedCodes);
    const links = lineLinks(list, byLine.get('P1|X1'), byLine.get('P1|'));
    expect(buildGraph(list.map((node) => node.code), list.map((node) => links.get(node.code) ?? [])).order).not.toBeNull();
  };
  const onLevel = (code: string, proposed: string): [string, string, string] => ['P1|X1', code, proposed];
  const chain = ['', '', '', ''];
  const linked = ['', '', '', 'A'];
  it.each<[string, string, [string, string, string][], string[], boolean]>([
    ['two items, B first', '', [onLevel('B', 'C'), onLevel('C', 'A')], chain, false],
    ['two items, C first', '', [onLevel('C', 'A'), onLevel('B', 'C')], chain, false],
    ['three, B first', '', [onLevel('B', 'D'), onLevel('C', 'B'), onLevel('D', 'A')], chain, false],
    ['three, D first', '', [onLevel('D', 'A'), onLevel('C', 'B'), onLevel('B', 'D')], chain, false],
    ['a loop on the chain, B first', 'B', [onLevel('B', 'C'), onLevel('C', 'B')], chain, false],
    ['a loop on the chain, C first', 'B', [onLevel('C', 'B'), onLevel('B', 'C')], chain, false],
    ['a loop, the last one refused (C)', 'C', [onLevel('B', 'C'), onLevel('C', 'B')], linked, false],
    ['a loop, the last one refused (B)', 'B', [onLevel('C', 'B'), onLevel('B', 'C')], linked, false],
    ['a loop of three', 'D', [onLevel('B', 'C'), onLevel('C', 'D'), onLevel('D', 'B')], linked, false],
    ['an upper step first', 'A', [['P1|', 'B', 'A'], onLevel('A', 'B')], linked, true],
    ['an upper step last', 'B', [onLevel('A', 'B'), ['P1|', 'B', 'A']], linked, true],
  ])('R-SCH-37 accepts a batch of own predecessors together: %s', (_label, refused, proposals, typeTexts, projectB) => {
    template(refused, proposals, typeTexts, projectB);
  });
});
