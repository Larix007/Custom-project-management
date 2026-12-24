// The rows of the Gantt chart (port of Gnt_Build, Gnt_Rollup, Gnt_Tasks): one
// row per project, line, stage, item and sub-item as the levels ask, their
// order, their summary spans, the critical path, the baselines and folding.
import { describe, expect, it } from 'vitest';
import { buildRows, unfolded, type ItemSource, type LevelFlags, type RowsInput, type SubSource } from '../../../src/domain/gantt/rows';

const STAGES = [
  { rank: 1, name: 'Design', color: '#111111', lowerLevels: true },
  { rank: 2, name: 'Launch', color: '#222222', lowerLevels: false },
];
const ALL: LevelFlags = { root: true, line: true, item: true, stages: false, markers: false, subItems: false };
let seq = 0;
const item = (id: string, more: Partial<ItemSource> = {}): ItemSource => ({
  id, projectId: 'P1', lineKey: 'T:x1', lineLabel: 'PN-1', upper: false, label: id, known: true, order: 0, stage: 0, status: 'Open', kind: 'bar', state: 'normal',
  start: 100, end: 110, closed: false, critical: false, float: null, baseline: null, seq: seq++, subs: [], ...more,
});
const sub = (id: string, more: Partial<SubSource> = {}): SubSource => ({ id, title: id, status: 'Open', date: 0, closed: false, state: 'normal', baseline: null, ...more });
const rowsOf = (items: ItemSource[], more: Partial<RowsInput> = {}) => buildRows({
  items, projectLabel: (id) => `${id} - Alpha`, stages: STAGES, levels: ALL, showClosed: false, critical: true, order: 'type', ...more,
});

describe('rows of the chart', () => {
  const items = [
    item('B', { order: 2, stage: 2, start: 120, end: 140 }),
    item('A', { order: 1, stage: 1, start: 100, end: 110 }),
    item('step', { upper: true, lineKey: 'P:P1', lineLabel: '', order: 5, stage: 2, start: 90, end: 95 }),
    item('other', { lineKey: 'T:x2', lineLabel: 'PN-2', order: 1, stage: 1, start: 200, end: 210 }),
    item('undated', { order: 3, kind: 'none', start: 0, end: 0 }),
    item('closed', { order: 4, closed: true, state: 'completed', start: 10, end: 20 }),
    item('P2a', { projectId: 'P2', lineKey: 'T:y1', lineLabel: 'PN-9', start: 300, end: 310 }),
  ];

  it('R-PLN-43, R-PLN-44 draws project, steps of the project, then each line with its items by the order of their types', () => {
    const built = rowsOf(items);
    expect(built.rows.map((row) => `${'  '.repeat(row.depth)}${row.id}`)).toEqual([
      'p:P1', '  i:step', '  l:T:x1', '    i:A', '    i:B', '    i:undated', '  l:T:x2', '    i:other', 'p:P2', '  l:T:y1', '    i:P2a',
    ]);
    expect(built.rows[0]).toMatchObject({ level: 'root', label: 'P1 - Alpha', state: 'rollup', folds: true });
    expect(built.rows.find((row) => row.id === 'i:step')).toMatchObject({ upper: true, parent: 'p:P1' });
    expect(built.rows.find((row) => row.id === 'i:A')).toMatchObject({ parent: 'l:T:x1', line: 'PN-1', itemId: 'A' });
  });

  it('R-PLN-53 counts the items shown and those without a bar, closed ones only when they are shown', () => {
    expect(rowsOf(items)).toMatchObject({ count: 6, undated: 1 });
    const withClosed = rowsOf(items, { showClosed: true });
    expect(withClosed.count).toBe(7);
    expect(withClosed.rows.some((row) => row.id === 'i:closed')).toBe(true);
    // The counts do not depend on the levels drawn.
    expect(rowsOf(items, { levels: { ...ALL, item: false } })).toMatchObject({ count: 6, undated: 1 });
  });

  it('R-PLN-48 sums a line and a project up as the span of their items, by stage, and the axis as the span of everything dated', () => {
    const built = rowsOf(items);
    const line = built.rows.find((row) => row.id === 'l:T:x1')!;
    expect(line).toMatchObject({ kind: 'bar', start: 100, end: 140 });
    expect([line.spans!.starts[1], line.spans!.ends[1], line.spans!.starts[2], line.spans!.ends[2]]).toEqual([100, 110, 120, 140]);
    expect(built.rows[0]).toMatchObject({ start: 90, end: 210 });
    expect(built.extent).toEqual({ start: 90, end: 310 });
    // A closed item hidden does not stretch the summary rows.
    expect(rowsOf(items, { showClosed: true }).rows[0]).toMatchObject({ start: 10, end: 210 });
  });

  it('R-PLN-45 adds one row per stage that has a span; under a line only the stages of the lower levels; the legend ends with "no stage"', () => {
    const built = rowsOf(items, { levels: { ...ALL, stages: true } });
    expect(built.rows.filter((row) => row.level === 'stage').map((row) => [row.id, row.start, row.end])).toEqual([
      ['s:P1:1', 100, 210], ['s:P1:2', 90, 140], ['s:T:x1:1', 100, 110], ['s:T:x2:1', 200, 210],
    ]);
    expect(built.rows.find((row) => row.id === 's:T:x1:1')).toMatchObject({ parent: 'l:T:x1', label: 'Design', stage: 1 });
    expect(built.legend).toEqual([1, 2, 0]);
    expect(rowsOf([item('only', { stage: 1 })]).legend).toEqual([1]);
  });

  it('R-PLN-43 draws only the levels asked: items alone, or summary rows alone', () => {
    expect(rowsOf(items, { levels: { ...ALL, root: false, line: false } }).rows.map((row) => row.id)).toEqual(['i:step', 'i:A', 'i:B', 'i:undated', 'i:other', 'i:P2a']);
    expect(rowsOf(items, { levels: { ...ALL, item: false } }).rows.map((row) => row.id)).toEqual(['p:P1', 'l:T:x1', 'l:T:x2', 'p:P2', 'l:T:y1']);
    expect(rowsOf(items, { levels: { ...ALL, line: false } }).rows.find((row) => row.id === 'i:A')).toMatchObject({ parent: 'p:P1', depth: 1 });
  });

  it('R-PLN-48 draws the sub-items under their item, by date then by title, closed ones only with the closed items', () => {
    const withSubs = [item('A', { subs: [sub('t3', { title: 'zeta' }), sub('t2', { date: 105, title: 'beta' }), sub('t1', { date: 105, title: 'Alpha' }), sub('t4', { date: 50, closed: true, state: 'completed' })] })];
    const levels = { ...ALL, subItems: true };
    const built = rowsOf(withSubs, { levels });
    expect(built.rows.filter((row) => row.level === 'sub').map((row) => [row.subId, row.kind, row.start])).toEqual([['t1', 'milestone', 105], ['t2', 'milestone', 105], ['t3', 'none', 0]]);
    expect(built.rows.find((row) => row.id === 'i:A')!.folds).toBe(true);
    expect(rowsOf(withSubs, { levels, showClosed: true }).rows.filter((row) => row.level === 'sub').map((row) => row.subId)).toEqual(['t4', 't1', 't2', 't3']);
    expect(rowsOf(withSubs).rows.some((row) => row.level === 'sub')).toBe(false);
    // Task rows are drawn only with the item rows.
    expect(rowsOf(withSubs, { levels: { ...levels, item: false } }).rows.some((row) => row.level === 'sub')).toBe(false);
  });

  it('R-PLN-43 nests the items of a pack whose sub-items are items, by end date, to any depth', () => {
    const tree = [
      item('late', { upper: true, end: 300, start: 290 }), item('early', { upper: true, end: 200, start: 190 }),
      item('child', { upper: true, parentId: 'early', end: 150, start: 140 }), item('grand', { upper: true, parentId: 'child', end: 120, start: 110 }),
    ];
    const built = rowsOf(tree, { order: 'date', levels: { ...ALL, subItems: true } });
    expect(built.rows.map((row) => `${row.depth}:${row.id}`)).toEqual(['0:p:P1', '1:i:early', '2:i:child', '3:i:grand', '1:i:late']);
    expect(rowsOf(tree, { order: 'date' }).rows.map((row) => row.id)).toEqual(['p:P1', 'i:early', 'i:late']);
  });

  it('R-PLN-50 marks the critical path on open items only, and only when it is asked', () => {
    const marked = [item('crit', { critical: true, float: 0 }), item('free', { float: 6 }), item('done', { critical: true, closed: true })];
    expect(rowsOf(marked, { showClosed: true }).rows.filter((row) => row.critical).map((row) => row.id)).toEqual(['i:crit']);
    expect(rowsOf(marked, { critical: false }).rows.some((row) => row.critical)).toBe(false);
    expect(rowsOf(marked).rows.find((row) => row.id === 'i:free')!.float).toBe(6);
  });

  it('R-PLN-51 carries the baseline of each item, the envelope on the summary rows, and widens the axis with them', () => {
    const based = [item('A', { stage: 1, baseline: { start: 60, end: 70 } }), item('B', { stage: 1, start: 120, end: 130, baseline: { start: 150, end: 400 } }), item('C')];
    const built = rowsOf(based, { levels: { ...ALL, stages: true } });
    expect(built.rows.find((row) => row.id === 'i:A')!.baseline).toEqual({ start: 60, end: 70 });
    expect(built.rows.find((row) => row.id === 'l:T:x1')!.baseline).toEqual({ start: 60, end: 400 });
    expect(built.rows.find((row) => row.id === 's:T:x1:1')!.baseline).toEqual({ start: 60, end: 400 });
    expect(built.rows.find((row) => row.id === 'i:C')!.baseline).toBeNull();
    expect(built.extent).toEqual({ start: 60, end: 400 });
  });

  it('F-PLN-28 folds a row: everything under it disappears, down to any depth', () => {
    const built = rowsOf(items, { levels: { ...ALL, stages: true } });
    expect(unfolded(built.rows, new Set(['l:T:x1'])).map((row) => row.id)).not.toContain('i:A');
    expect(unfolded(built.rows, new Set(['p:P1'])).map((row) => row.id)).toEqual(['p:P1', 'p:P2', 'l:T:y1', 'i:P2a']);
    expect(unfolded(built.rows, new Set())).toHaveLength(built.rows.length);
  });
});
