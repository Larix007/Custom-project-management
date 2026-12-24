// The revisions of an approved baseline (Dom_Baseline: versions, gestures, refusals) and the question of a calculation (Dom_Cpm.QuestionText).
import { describe, expect, it } from 'vitest';
import { choiceOf, withChoice, baselineSpan, describeBar } from '../../../src/domain/planning/gantt';
import { sayPlan, type PlanCode, type PlanMessage } from '../../../src/domain/planning/messages';
import {
  activeNumber, applyProblem, approverProblem, chosenVersionProblem, currentNumber, discardProblem, draftNumber, latestPair, nextNumber, nothingToCompare, startProblem,
  startQuestion, updateProblem, writeVersion, type Version,
} from '../../../src/domain/planning/revision';
import { questionOf } from '../../../src/domain/planning/run';
import { TRACKER_PLAN_MESSAGES } from '../../../src/packs/tracker/features/planning-messages';

const tracker = (message: PlanMessage | null): string => (message ? sayPlan(message, (code: PlanCode) => (TRACKER_PLAN_MESSAGES as Partial<Record<PlanCode, string>>)[code]) : '');
const v = (number: number, state: Version['state']): Version => ({ number, state });
const NONE: Version[] = [];
const APPROVED = [v(1, 'superseded'), v(2, 'current')];
const OPEN = [...APPROVED, v(3, 'draft')];

describe('the versions of a baseline (Dom_Baseline)', () => {
  it('R-PLN-34 C-PLN-25 numbers above the highest ever given; the active version is the draft, else the one in force', () => {
    expect(nextNumber(NONE)).toBe(1);
    expect(nextNumber(APPROVED)).toBe(3);
    expect(nextNumber([v(1, 'current'), v(4, 'superseded')])).toBe(5);
    expect([draftNumber(OPEN), currentNumber(OPEN), activeNumber(OPEN)]).toEqual([3, 2, 3]);
    expect([draftNumber(APPROVED), activeNumber(APPROVED), activeNumber(NONE)]).toEqual([0, 2, 0]);
  });

  it('R-PLN-35 refuses a second revision, an update or a discard without a draft, an approval without an approver', () => {
    expect(tracker(startProblem(OPEN))).toBe('A revision is already open for this project.\n\nApply or discard it before starting another one.');
    expect(startProblem(APPROVED)).toBeNull();
    expect(tracker(updateProblem(APPROVED))).toBe('No revision is open for this project.\n\nStart Revision takes the forecast of today into a new draft.');
    expect(updateProblem(OPEN)).toBeNull();
    expect(tracker(applyProblem(NONE))).toBe('No revision is open for this project.');
    expect(tracker(applyProblem(APPROVED))).toBe('The version on display is already approved. Start a revision to change it.');
    expect(applyProblem(OPEN)).toBeNull();
    expect(tracker(approverProblem('  '))).toBe('State who approves this revision.');
    expect(approverProblem('Ann Smith')).toBeNull();
    expect(tracker(discardProblem(APPROVED))).toBe('No revision is open for this project.');
    expect(discardProblem(OPEN)).toBeNull();
    expect(tracker(chosenVersionProblem(2))).toBe('A chosen baseline version is on display, read-only.\nClear Baseline Version in Budget Filters... to work on the active version.');
    expect(chosenVersionProblem(0)).toBeNull();
    expect(chosenVersionProblem(2, false)).toBeNull();
  });

  it('R-PLN-35 says what Start Revision opens: the first version, or a revision of the version in force', () => {
    expect(tracker(startQuestion(NONE))).toContain('This project has no baseline yet. Its first version, draft v1, starts from the forecast of today');
    expect(tracker(startQuestion(NONE))).toContain('Apply Revision approves it.');
    expect(tracker(startQuestion(APPROVED))).toContain('Start a revision of version 2: the draft v3 takes the forecast of today');
    expect(tracker(startQuestion(APPROVED))).toContain('Version 2 stays in force until the revision is applied.');
  });

  it('R-PLN-36 sends a write to the draft, opens the first draft by itself, refuses an approved version', () => {
    expect(writeVersion(OPEN)).toEqual({ version: 3, needsDraft: false, problem: null });
    expect(writeVersion(NONE)).toEqual({ version: 1, needsDraft: true, problem: null });
    const refused = writeVersion(APPROVED);
    expect(tracker(refused.problem)).toBe('Baseline v2 is approved and cannot be modified. Start a baseline revision to change it.');
  });

  it('R-PLN-40 compares the two latest numbers, and says why there is nothing to compare', () => {
    expect(latestPair(OPEN)).toEqual({ previous: 2, current: 3 });
    expect(latestPair([v(4, 'current')])).toBeNull();
    expect(tracker(nothingToCompare(0))).toBe('This project has no baseline yet.\nStart Revision will create its first version.');
    expect(tracker(nothingToCompare(4))).toContain('This project has only one baseline version (v4): there is nothing to compare.');
  });
});

describe('the question of a calculation (Dom_Cpm.QuestionText)', () => {
  const question = (upper: number, lower: number, lines: number, projects: number, everyProject: boolean, undoable: boolean): string =>
    questionOf(upper, lower, lines, projects, everyProject, undoable).map(tracker).join(' ');

  it('R-PLN-21 counts the dates of each level, the projects of Update All, and warns when the gesture cannot be undone', () => {
    expect(question(2, 3, 2, 1, false, false)).toBe('5 forecast date(s) will be replaced. Both levels change: 2 project step date(s) and 3 date(s) in 2 PN Level(s). This calculation cannot be undone. Continue?');
    expect(question(2, 0, 0, 1, false, false)).toBe('2 forecast date(s) will be replaced. 2 project step date(s) change; no PN Level date changes. This calculation cannot be undone. Continue?');
    expect(question(0, 3, 1, 2, true, false)).toBe('3 forecast date(s) will be replaced. 3 date(s) change in 1 PN Level(s); no project step date changes. Across 2 project(s). This calculation cannot be undone. Continue?');
    expect(question(0, 3, 1, 1, false, true)).toBe('3 forecast date(s) will be replaced. 3 date(s) change in 1 PN Level(s); no project step date changes. Continue?');
  });
});

describe('what the Gantt reads of the planning (Dom_GanttBaseline, Dom_GanttBar)', () => {
  it('R-PLN-51 keeps one baseline per project in a setting of pairs', () => {
    expect(choiceOf('', 'P1')).toBe('');
    expect(choiceOf('P1=B-7;P2=B-9', 'P1')).toBe('B-7');
    expect(choiceOf('P1=B-7;P2=B-9', 'p 2')).toBe('B-9');
    expect(choiceOf('P1=B-7;P2=B-9', 'P3')).toBe('');
    expect(choiceOf('P1=B-7', '')).toBe('');
    expect(choiceOf(';broken;=B-1;P2=;P2=B-9', 'P2')).toBe('B-9');
    expect(withChoice('', 'P1', 'B-7')).toBe('P1=B-7');
    expect(withChoice('P1=B-7', 'P2', 'B-9')).toBe('P1=B-7;P2=B-9');
    expect(withChoice('P1=B-7;P2=B-9', 'p1', 'B-8')).toBe('P2=B-9;p1=B-8');
    expect(withChoice('P1=B-7;P2=B-9', 'P1', '')).toBe('P2=B-9');
    expect(withChoice('P1=B-7', 'P1', ' ')).toBe('');
    expect(withChoice('P1=B-7;broken', 'P2', '')).toBe('P1=B-7');
    expect(withChoice('P1=B-7', 'P;2', 'B-9')).toBe('P1=B-7');
    expect(choiceOf(withChoice('P1=B-7', 'P1', 'B-8'), 'P1')).toBe('B-8');
  });

  it('R-PLN-51 draws the bar of a baseline as long as the current bar, ending on the frozen day', () => {
    expect(baselineSpan(46010, true, 46000, 46020)).toEqual({ start: 45990, end: 46010 });
    expect(baselineSpan(46010, false, 0, 0)).toEqual({ start: 46010, end: 46010 });
    expect(baselineSpan(46010, true, 46020, 46020)).toEqual({ start: 46010, end: 46010 });
    expect(baselineSpan(0, true, 46000, 46020)).toBeNull();
  });

  it('R-PLN-41 R-PLN-42 describes the bar of an item: bar, milestone or nothing; overdue, near, normal', () => {
    const base = { done: false, cancelled: false, today: 46000, nearDays: 14 };
    expect(describeBar({ ...base, end: 46030, lead: 10 })).toEqual({ kind: 'bar', state: 'normal', start: 46020, end: 46030 });
    expect(describeBar({ ...base, end: 46014, lead: null })).toEqual({ kind: 'milestone', state: 'near', start: 46014, end: 46014 });
    expect(describeBar({ ...base, end: 45999, lead: 0 })).toEqual({ kind: 'bar', state: 'overdue', start: 45999, end: 45999 });
    expect(describeBar({ ...base, end: 0, lead: 10 })).toEqual({ kind: 'none', state: 'normal', start: 0, end: 0 });
    expect(describeBar({ ...base, done: true, end: 45000, lead: 5 }).state).toBe('completed');
    expect(describeBar({ ...base, cancelled: true, end: 45000, lead: 5 }).state).toBe('cancelled');
  });
});
