// Oracles of the baselines of a schedule: the cases of Tst_SchedBaseline.bas, same values.
import { describe, expect, it } from 'vitest';
import {
  canonicalValue, compareItems, fingerprint, hashText, hex8, isIntact, itemKey, itemLabel, nextVersion, requiredProblem, skippedNames, statusCounts, storedText, summaryOf,
  timestampText, type CompareItem, type RequiredRules,
} from '../../../src/domain/planning/baseline';
import { msg, sayPlan, type PlanCode, type PlanMessage } from '../../../src/domain/planning/messages';
import { TRACKER_PLAN_MESSAGES } from '../../../src/packs/tracker/features/planning-messages';

const tracker = (message: PlanMessage | null): string => (message ? sayPlan(message, (code: PlanCode) => (TRACKER_PLAN_MESSAGES as Partial<Record<PlanCode, string>>)[code]) : '');
const RULES: RequiredRules = { required: { name: 'Version Name', reason: 'Reason', approvedBy: 'Approved By' }, maxName: 80, maxApprover: 120, maxReason: 2000 };
const problem = (name: string, reason: string, approvedBy: string): string => tracker(requiredProblem(name, reason, approvedBy, RULES));

/** Dom_ScheduleBaseline.HeaderRow: the time of the version enters as whole seconds. */
const header = (reason: string, takenOn = 46000.5): unknown[] => ['bl-1', 'prj-1', 'P-100', 2, 'Gate 2', timestampText(takenOn), 'Ann Smith', 'Bob Jones', reason];
/** SampleLines of the VBA tests: two activities and a completed task of the first one. */
const sampleLines = (first: number): unknown[][] => [
  ['bl-1-0001', 'bl-1', 'a1', '', '0332417130', 'Design', '', first, null, 'OPEN', 'P-100', 2],
  ['bl-1-0002', 'bl-1', 'a2', '', '0332417130', 'Tooling', '', 46100, null, 'IN PROGRESS', 'P-100', 2],
  ['bl-1-0003', 'bl-1', 'a1', 't1', '0332417130', 'Design', 'Drawing', 45990, 45991, 'COMPLETED', 'P-100', 2],
];
const item = (itemId: string, subId: string, line: string, type: string, title: string, date: number, status = ''): CompareItem => (
  { key: itemKey(itemId, subId), project: 'P-100', line, label: itemLabel(type, title, subId !== ''), date, isSub: subId !== '', status });
const itemsOf = (lines: unknown[][]): CompareItem[] => lines.map((l) => item(String(l[2]), String(l[3]), String(l[4]), String(l[5]), String(l[6]), Number(l[7]), String(l[9])));

describe('a version of a baseline (Dom_ScheduleBaseline)', () => {
  it('R-PLN-26 numbers a version one above the highest ever given', () => {
    expect(nextVersion([])).toBe(1);
    expect(nextVersion([1, 2, 3])).toBe(4);
    expect(nextVersion([5, 2])).toBe(6);
  });

  it('R-PLN-25 C-PLN-18 requires its name, reason and approver, and bounds their length', () => {
    expect(problem('Gate 2', 'Approved plan', 'Ann Smith')).toBe('');
    expect(problem(' ', 'Approved plan', 'Ann Smith')).toContain('Version Name');
    expect(problem('Gate 2', '', 'Ann Smith')).toContain('Reason');
    expect(problem('Gate 2', 'Approved plan', '  ')).toContain('Approved By');
    expect(problem('', '', '')).toBe('A Schedule baseline needs: Version Name, Reason, Approved By.');
    expect(problem('x'.repeat(81), 'r', 'a')).not.toBe('');
    expect(problem('x'.repeat(80), 'r', 'a')).toBe('');
    expect(problem("'", 'r', 'a')).not.toBe('');
    expect(requiredProblem('n', 'r', 'a'.repeat(121), RULES)).toEqual(msg('BL_APPROVER_LONG', { max: 120 }));
    expect(requiredProblem('n', 'r'.repeat(2001), 'a', RULES)).toEqual(msg('BL_REASON_LONG', { max: 2000 }));
    // A pack that requires the name only (the generic one).
    expect(requiredProblem('n', '', '', { ...RULES, required: { name: 'Nom' } })).toBeNull();
  });

  it('R-PLN-29 reads a text as it is stored and a value as the fingerprint hashes it', () => {
    expect(storedText("  'abc ")).toBe('abc');
    expect(storedText('a\r\nb')).toBe('a\nb');
    expect(canonicalValue(3)).toBe('3');
    expect(canonicalValue(46000.5)).toBe('46000.5');
    expect(canonicalValue(null)).toBe('');
    expect(canonicalValue('')).toBe('');
  });

  it('C-PLN-20 hashes with FNV-1a 32 bits over the code units, low byte first', () => {
    expect(hex8(hashText(''))).toBe('811C9DC5');
    expect(hex8(hashText('a'))).toBe('E40C292C');
    expect(hex8(hashText('foobar'))).toBe('BF9CF968');
    expect(hex8(hashText('\u25B2a'))).toBe('03A90F23');
    expect(hex8(hashText('\u0100'))).toBe('1076963A');
    expect(hex8(hashText('\uFFFD'))).toBe('D11A3F75');
    expect(hex8(hashText('\u8000x'))).toBe('33EE066F');
  });

  it('R-PLN-29 C-PLN-20 gives a fingerprint F1-xxxxxxxx: stable, blind to the order of the lines, changed by any frozen value', () => {
    const lines = sampleLines(46000);
    const reference = fingerprint(header('Approved plan'), lines);
    expect(reference).toMatch(/^F1-[0-9A-F]{8}$/);
    expect(reference).toHaveLength(11);
    expect(fingerprint(header('Approved plan'), sampleLines(46000))).toBe(reference);
    expect(fingerprint(header('Approved plan'), [lines[2]!, lines[0]!, lines[1]!])).toBe(reference);
    const changed = sampleLines(46000);
    changed[1]![9] = 'COMPLETED';
    expect(fingerprint(header('Approved plan'), changed)).not.toBe(reference);
    expect(fingerprint(header('Approved plan'), sampleLines(46001))).not.toBe(reference);
    expect(fingerprint(header('Other reason'), lines)).not.toBe(reference);
    // The time of the version read back with its last bits changed is the same second; two seconds later is not.
    expect(fingerprint(header('Approved plan', 46000.5 + 0.0000000001), lines)).toBe(reference);
    expect(fingerprint(header('Approved plan', 46000.5 + 2 / 86400), lines)).not.toBe(reference);
    expect(timestampText(46000.5)).toBe('3974443200');
    expect(timestampText('x')).toBe('');
    expect(fingerprint(header('Approved plan'), lines.slice(0, 2))).not.toBe(reference);
    expect(fingerprint(header('Approved plan'), lines, 'G2-').slice(0, 3)).toBe('G2-');
  });

  it('R-PLN-29 F-PLN-16 reads a version Intact while its rows give its fingerprint, Altered after', () => {
    const stored = fingerprint(header('Approved plan'), sampleLines(46000));
    expect(isIntact(stored, fingerprint(header('Approved plan'), sampleLines(46000)))).toBe(true);
    expect(isIntact(` ${stored.toLowerCase()} `, fingerprint(header('Approved plan'), sampleLines(46000)))).toBe(true);
    const tampered = sampleLines(46000);
    tampered[0]![7] = 46030;
    expect(isIntact(stored, fingerprint(header('Approved plan'), tampered))).toBe(false);
    expect(isIntact('', stored)).toBe(false);
  });

  it('R-PLN-27 R-PLN-31 a date changed after the version was taken leaves the version as it was: the comparison sees the gap', () => {
    const frozen = [['bl-1-0001', 'bl-1', 'act-1', '', '0332417130', 'Design Review', '', 46000, null, 'OPEN', 'P-100', 2]];
    const stored = fingerprint(header('Approved plan'), frozen);
    const current = [['', '', 'act-1', '', '0332417130', 'Design Review', '', 46010, null, 'OPEN', '', null]];
    expect(fingerprint(header('Approved plan'), frozen)).toBe(stored);
    const rows = compareItems(itemsOf(frozen), itemsOf(current));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.gap).toBe(10);
  });

  it('R-PLN-31 R-PLN-32 compares item by item: the gap B - A, Added, Removed; by line then date', () => {
    const a = [item('a1', '', 'PN-1', 'Design', '', 46000), item('a2', '', 'PN-1', 'Tooling', '', 46100), item('a1', 't1', 'PN-1', 'Design', 'Drawing', 45990)];
    const b = [item('a1', '', 'PN-1', 'Design', '', 46012), item('a3', '', '', 'Kick-off', '', 45900)];
    const rows = compareItems(a, b);
    expect(rows.map((row) => [row.label, row.change, row.dateA, row.gap])).toEqual([
      ['Kick-off', 'added', null, null],
      ['Design / Drawing', 'removed', 45990, null],
      ['Design', '', 46000, 12],
      ['Tooling', 'removed', 46100, null],
    ]);
  });

  it('R-PLN-33 sums up over the items only: late ones, biggest slip, the end of each side', () => {
    const a = [item('a1', '', 'PN-1', 'Design', '', 46000), item('a2', '', 'PN-1', 'Tooling', '', 46100), item('a4', '', 'PN-2', 'PPAP', '', 46050), item('a1', 't1', 'PN-1', 'Design', 'Drawing', 46000)];
    const b = [item('a1', '', 'PN-1', 'Design', '', 46012), item('a2', '', 'PN-1', 'Tooling', '', 46130), item('a4', '', 'PN-2', 'PPAP', '', 46040), item('a1', 't1', 'PN-1', 'Design', 'Drawing', 46200)];
    expect(summaryOf(compareItems(a, b))).toMatchObject({ late: 2, slip: 30, slipLabel: 'PN-1 - Tooling', endA: 46100, endB: 46130, endGap: 30, added: 0, removed: 0 });
    const alone = summaryOf(compareItems([], b));
    expect(alone.endGap).toBeNull();
    expect(alone.added).toBe(4);
  });

  it('F-PLN-13 F-PLN-15 keeps the status of each side and counts the items of a version by status', () => {
    const rows = compareItems([item('a1', '', '0332417130', 'Design', '', 46000, 'OPEN')], itemsOf(sampleLines(46000)));
    const last = rows[rows.length - 1]!;
    expect([last.label, last.statusA, last.statusB]).toEqual(['Tooling', '', 'IN PROGRESS']);
    expect([rows[1]!.label, rows[1]!.statusA, rows[1]!.statusB]).toEqual(['Design', 'OPEN', 'OPEN']);
    expect(statusCounts(itemsOf(sampleLines(46000)))).toBe('OPEN 1, IN PROGRESS 1');
    expect(statusCounts([])).toBe('');
  });

  it('F-PLN-11 names the projects skipped for want of an item, five at most', () => {
    const note = (projects: number, count: number, skipped: string[]): string => [
      tracker(msg('BL_TAKEN_ALL', { projects, count })), ...(skipped.length > 0 ? [tracker(msg('BL_SKIPPED', { names: skippedNames(skipped) }))] : []),
    ].join(' ');
    expect(note(3, 120, [])).toBe('Schedule baselines taken: 3 project(s), 120 activities and tasks frozen.');
    expect(note(3, 120, ['P-100'])).toBe('Schedule baselines taken: 3 project(s), 120 activities and tasks frozen. Skipped, no activity: P-100.');
    expect(note(1, 4, ['P-100', 'P-201', 'P-202', 'P-203', 'P-204', 'P-205', 'P-206']))
      .toBe('Schedule baselines taken: 1 project(s), 4 activities and tasks frozen. Skipped, no activity: P-100, P-201, P-202, P-203, P-204, ...');
  });
});
