// The tree of the variance table: oracles ported from tests/Tst_Variance.bas
// (TestRollUp, TestNotBrokenDown, TestUnionAndOrder, TestTotalsFromRawEntries,
// TestCancelledActuals, TestVersions). Inventory: R-VAR-01, R-VAR-02, R-VAR-05..11.
import { describe, expect, it } from 'vitest';
import { activeVersion, chosenVersion, isCancelledActual, referenceVersion, totalsOf, withCancelledActuals, type VersionInfo } from '../../../src/domain/variance/entries';
import { buildLines, estimateToComplete, sortedValues, varianceAtCompletion, type VarLine } from '../../../src/domain/variance/lines';
import { indicators } from '../../../src/domain/variance/cost';
import { act, entry, LEVELS, tree } from './support';

const versions = (...pairs: [number, VersionInfo['state']][]): VersionInfo[] => pairs.map(([number, state]) => ({ number, state }));
const label = (line: VarLine): string => (line.kind === 'own' ? '(own)' : line.kind === 'adjustment' ? `ADJUSTMENT / ${line.path[0]}` : line.path[line.path.length - 1] === '' ? 'Project level' : line.path[line.path.length - 1]!);

describe('the version of reference (Tst_Variance.TestVersions)', () => {
  it('R-VAR-02 the active version is the draft, else the one in force, else none', () => {
    expect(activeVersion([])).toBe(0);
    expect(activeVersion(versions([1, 'superseded'], [2, 'current']))).toBe(2);
    expect(activeVersion(versions([2, 'current'], [3, 'draft']))).toBe(3);
  });

  it('R-VAR-02 a chosen version the project has is kept; an unknown one falls back on the active one and is said', () => {
    expect(referenceVersion(1, versions([1, 'superseded'], [2, 'current']))).toEqual({ version: 1 });
    expect(referenceVersion(7, versions([1, 'superseded'], [2, 'current']))).toEqual({ version: 2, unknown: 7 });
  });

  it('R-VAR-02 none chosen: the version in force, not the draft; the draft of a first baseline', () => {
    expect(referenceVersion(0, versions([2, 'current']))).toEqual({ version: 2 });
    expect(referenceVersion(0, versions([2, 'current'], [3, 'draft']))).toEqual({ version: 2 });
    expect(referenceVersion(0, versions([1, 'draft']))).toEqual({ version: 1 });
    expect(referenceVersion(0, [])).toEqual({ version: 0 });
  });

  it('R-VAR-01 a version number is a whole number from 1; anything else reads as the active one', () => {
    expect(chosenVersion(3)).toBe(3);
    expect(chosenVersion(' 12 ')).toBe(12);
    expect(chosenVersion(0)).toBe(0);
    expect(chosenVersion(-2)).toBe(0);
    expect(chosenVersion(2.5)).toBe(0);
    expect(chosenVersion('v2')).toBe(0);
    expect(chosenVersion(null)).toBe(0);
  });
});

describe('the lines roll up (TestRollUp, TestNotBrokenDown)', () => {
  it('R-VAR-08, R-VAR-06 PN Level > type > category > activity; VAC = BAC - EAC, ETC = EAC - AC', () => {
    const lines = buildLines([
      entry('baseline', 'MANAGED', '', '', '', 100),
      entry('baseline', 'MANAGED', 'QUALITY', '', '', 50),
      entry('baseline', 'MANAGED', 'QUALITY', act('A100', 'FAI'), '', 30),
      entry('forecast', 'MANAGED', 'QUALITY', act('A100', 'FAI'), '', 45),
      entry('actual', 'MANAGED', 'QUALITY', '', 'A100', 20),
    ], tree(['A100', 'B200', 'C300']));
    expect(lines.map(label)).toEqual(['Project level', 'MANAGED', 'QUALITY', 'A100', 'MANAGED', 'QUALITY', '(own)', 'A100/FAI']);
    expect(lines.map((line) => line.depth)).toEqual([0, 1, 2, 0, 1, 2, 3, 3]);
    // What has no PN Level first: the type and the category amounts.
    expect(lines[0]).toMatchObject({ kind: 'group', baseline: 15000 });
    expect(lines[2]).toMatchObject({ kind: 'group', baseline: 5000 });
    expect(lines[3]).toMatchObject({ baseline: 3000, forecast: 4500, actual: 2000 });
    expect(varianceAtCompletion(lines[3]!.baseline, lines[3]!.forecast)).toBe(-1500);
    expect(estimateToComplete(lines[3]!.forecast, lines[3]!.actual)).toBe(2500);
    expect(lines[5]).toMatchObject({ depth: 2, actual: 2000 });
    // R-VAR-11: the PN Level amount is the own child of its category, as on the Budget sheet.
    expect(lines[6]).toMatchObject({ kind: 'own', actual: 2000 });
    expect(lines[7]).toMatchObject({ kind: 'leaf', baseline: 3000, forecast: 4500 });
    // The PN Levels add up to the type: 180.
    expect(lines.filter((line) => line.depth === 1).reduce((sum, line) => sum + line.baseline, 0)).toBe(18000);
  });

  it('R-VAR-11 the own amount of a category that also has activities is a "not broken down" child, first; a category without activity has none', () => {
    const lines = buildLines([
      entry('actual', 'MANAGED', 'TOOLING', '', 'A100', 20, 'PO-1'),
      entry('actual', 'MANAGED', 'TOOLING', '', 'A100', 5),
      entry('actual', 'MANAGED', 'TOOLING', act('A100', 'FAI'), '', 30),
      entry('forecast', 'MANAGED', 'TOOLING', act('A100', 'DESIGNREVIEW'), '', 40),
      entry('actual', 'MANAGED', 'QUALITY', '', 'B200', 9),
      entry('actual', 'CAPITAL', 'OTHER', '', '', 6),
      entry('forecast', 'CAPITAL', 'OTHER', act('', 'ECE'), '', 4),
    ], tree(['A100', 'B200', 'C300']));
    expect(lines.map(label)).toEqual([
      'Project level', 'CAPITAL', 'OTHER', '(own)', '/ECE',
      'A100', 'MANAGED', 'TOOLING', '(own)', 'A100/DESIGNREVIEW', 'A100/FAI',
      'B200', 'MANAGED', 'QUALITY',
    ]);
    expect(lines).toHaveLength(14);
    expect(lines[3]).toMatchObject({ kind: 'own', depth: 3, actual: 600 });
    expect(lines[8]).toMatchObject({ kind: 'own', actual: 2500, path: ['A100', 'MANAGED', 'TOOLING'] });
    // The children of each category with activities add up to it: 105.
    const children = lines.filter((line) => line.depth === 3).reduce((sum, line) => sum + line.actual + line.forecast, 0);
    expect(children).toBe(10500);
    expect(lines.filter((line) => line.kind === 'own')).toHaveLength(2);
  });
});

describe('the union of the slots and the order of the lines (TestUnionAndOrder, TestTotalsFromRawEntries)', () => {
  const entries = [
    entry('actual', 'CAPITAL', 'TOOLING', '', '', 10),
    entry('baseline', 'MANAGED', 'TRAVEL_EXPENSES', '', '', 5),
    entry('forecast', 'MANAGED', 'QUALITY', act('B200', 'FAI'), '', 7),
    entry('forecast', 'MANAGED', 'QUALITY', act('A100', 'FAI'), '', 3),
    entry('forecast', 'MANAGED', 'QUALITY', act('Z900', 'FAI'), '', 1),
    entry('forecast', 'MANAGED', 'ADJUSTMENT', '', '', 4),
  ];

  it('R-VAR-09, R-VAR-10 Project level first, the PN Levels in the order of their table then by key, the types in the order of their list, the adjustments last', () => {
    const lines = buildLines(entries, tree(['B200', 'A100']));
    expect(lines).toHaveLength(18);
    expect(lines.map(label)).toEqual([
      'Project level', 'MANAGED', 'TRAVEL_EXPENSES', 'CAPITAL', 'TOOLING',
      'B200', 'MANAGED', 'QUALITY', 'B200/FAI', 'A100', 'MANAGED', 'QUALITY', 'A100/FAI', 'Z900', 'MANAGED', 'QUALITY', 'Z900/FAI',
      'ADJUSTMENT / MANAGED',
    ]);
    // Spending outside any envelope shows: no baseline there.
    expect(lines[3]).toMatchObject({ baseline: 0 });
    expect(lines[4]).toMatchObject({ actual: 1000 });
    expect(lines[17]).toMatchObject({ kind: 'adjustment', depth: 0, forecast: 400 });
    // Without the order of the table: by key.
    expect(buildLines(entries, tree())[5]!.path).toEqual(['A100']);
  });

  it('R-VAR-10 values are sorted in upper case, code unit by code unit', () => {
    expect(sortedValues(['b', 'A', 'a2', 'Z', '_x'])).toEqual(['A', 'a2', 'b', 'Z', '_x']);
  });

  it('R-VAR-07 the totals come from the raw entries: a type outside the vocabulary and an entry without type stay in them, only the known type is drawn', () => {
    const raw = [
      entry('baseline', 'MANAGED', 'QUALITY', '', '', 100), entry('baseline', 'LEGACY', '', '', '', 40), entry('forecast', '', '', '', '', 7),
      entry('actual', 'MANAGED', '', '', '', 0.1), entry('actual', 'MANAGED', '', '', '', 0.2),
    ];
    expect(totalsOf(raw)).toEqual({ baseline: 14000, forecast: 700, actual: 30 });
    expect(buildLines(raw, tree())).toHaveLength(3);
  });

  it('a pack without a line level: what holds no value of the first level is gathered in one remainder line', () => {
    const lines = buildLines([
      { ...entry('actual', '', 'LABOUR', '', '', 10), dims: { category: 'LABOUR' } },
      { ...entry('actual', '', '', '', '', 4), dims: { category: '' } },
    ], { levels: ['category', 'item'] });
    expect(lines.map((line) => [line.kind, line.actual])).toEqual([['group', 1000], ['rest', 400]]);
  });
});

describe('the actuals of cancelled activities (TestCancelledIndex, TestCancelledActuals)', () => {
  const cancelled = new Set([act('A100', 'FAI'), act('', 'ECE')]);
  const isCancelled = (item: string): boolean => cancelled.has(item);
  const entries = [
    entry('baseline', 'MANAGED', 'QUALITY', act('A100', 'FAI'), '', 100),
    entry('actual', 'MANAGED', 'QUALITY', act('A100', 'FAI'), '', 20, 'PO-1'),
    entry('actual', 'MANAGED', 'QUALITY', '', 'A100', 7),
    entry('forecast', 'MANAGED', 'QUALITY', act('B200', 'DESIGNREVIEW'), '', 50),
    entry('actual', 'MANAGED', 'QUALITY', act('B200', 'DESIGNREVIEW'), '', 30),
    entry('actual', 'CAPITAL', 'TOOLING', act('', 'ECE'), '', 5),
  ];

  it('R-VAR-05 one copy in the estimate per actual of a cancelled activity, without its order; the entries given are left as they are', () => {
    const counted = withCancelledActuals(entries, isCancelled);
    expect(counted.entries).toHaveLength(8);
    expect(entries).toHaveLength(6);
    expect(counted.added).toBe(2500);
    expect(counted.entries[6]).toMatchObject({ slot: 'forecast', order: '', month: null, amount: 2000 });
    const none = withCancelledActuals(entries, null);
    expect(none.entries).toBe(entries);
    expect(none.added).toBe(0);
  });

  it('R-VAR-05 the same rule entry by entry: an actual of a cancelled activity, not its baseline, not a PN Level actual, not a living activity’s', () => {
    expect(isCancelledActual(entries[1]!, isCancelled)).toBe(true);
    expect(isCancelledActual(entries[0]!, isCancelled)).toBe(false);
    expect(isCancelledActual(entries[2]!, isCancelled)).toBe(false);
    expect(isCancelledActual(entries[4]!, isCancelled)).toBe(false);
    expect(isCancelledActual(entries[1]!, null)).toBe(false);
  });

  it('R-VAR-05 the copies enter the EAC once at every level, exactly where they sit: project EAC 75, AC 62', () => {
    const counted = withCancelledActuals(entries, isCancelled).entries;
    expect(totalsOf(counted)).toMatchObject({ forecast: 7500, actual: 6200 });
    const lines = buildLines(counted, tree(['A100', 'B200', 'C300']));
    const of = (path: string[]): VarLine => lines.find((line) => line.kind !== 'own' && line.path.join('>') === path.join('>'))!;
    const activity = of(['A100', 'MANAGED', 'QUALITY', act('A100', 'FAI')]);
    expect(activity.forecast).toBe(2000);
    expect(estimateToComplete(activity.forecast, activity.actual)).toBe(0);
    expect(varianceAtCompletion(activity.baseline, activity.forecast)).toBe(8000);
    // Its PN Level counts it once, with the PN Level actual that is not added.
    expect(of(['A100'])).toMatchObject({ forecast: 2000, actual: 2700 });
    expect(of(['B200', 'MANAGED', 'QUALITY', act('B200', 'DESIGNREVIEW')]).forecast).toBe(5000);
    expect(of([''])).toMatchObject({ forecast: 500 });
    expect(indicators(counted, 'type', LEVELS)[0]!.forecast).toBe(7500);
    // Without the activities: the forecast alone.
    expect(totalsOf(withCancelledActuals(entries, null).entries).forecast).toBe(5000);
  });
});
