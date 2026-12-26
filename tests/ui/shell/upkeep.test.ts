// The pure parts of the upkeep of the shell: where a control of the command
// surface leads, the line a gesture writes to the activity log, the report
// of a failure.
import { describe, expect, it } from 'vitest';
import { listRoute } from '../../../src/ui/shell/surface';
import { changeLine, failureReport, updateNotices } from '../../../src/ui/shell/upkeep';

describe('command surface: where a list control leads', () => {
  it('F-APP-06 F-APP-38 the projects on their page, a reference list in the referentials, any other table in the records of the settings', () => {
    const facts = { projectEntity: 'project', reference: false, referentials: true };
    expect(listRoute('project', facts)).toEqual({ page: 'projects' });
    expect(listRoute('stage', { ...facts, reference: true })).toEqual({ page: 'referentials', entity: 'stage' });
    expect(listRoute('activity', facts)).toEqual({ page: 'settings', section: 'records', entity: 'activity' });
    // Without the referentials feature, a reference list is still reached.
    expect(listRoute('stage', { ...facts, reference: true, referentials: false })).toEqual({ page: 'settings', section: 'records', entity: 'stage' });
  });
});

describe('R-APP-61 the updates of the delivered data are said at the opening', () => {
  it('one note of what was done and the warnings apart; nothing in a workspace just created', () => {
    const updates = { summary: 'Tracker data updated: 1 activity type(s) renamed as in the eSync list.', warnings: ['WARNING: P-100 holds two lines.'] };
    expect(updateNotices(updates, false)).toEqual({ note: updates.summary, warnings: updates.warnings });
    expect(updateNotices(updates, true).note).toBeUndefined();
    expect(updateNotices({ summary: '', warnings: [] }, false)).toEqual({ warnings: [] });
  });
});

describe('activity log: one line a gesture', () => {
  it('R-APP-40 a gesture is written as it is named in the history; undo and redo say so; what is not a gesture writes nothing', () => {
    const gesture = { label: 'Edit: Task' };
    expect(changeLine({ kind: 'tx', gesture })).toBe('Edit: Task');
    expect(changeLine({ kind: 'undo', gesture })).toBe('Undo: Edit: Task');
    expect(changeLine({ kind: 'redo', gesture })).toBe('Redo: Edit: Task');
    expect(changeLine({ kind: 'load', gesture: { label: 'Import' } })).toBe('Load: Import');
    expect(changeLine({ kind: 'meta', gesture })).toBe('');
    expect(changeLine({ kind: 'history', gesture })).toBe('');
  });
});

describe('error boundary: the report', () => {
  it('F-APP-35 C-APP-26 the report says where, what and the code, then the version, the pack, the moment and the screen', () => {
    const report = failureReport({ name: 'TypeError', message: 'x is undefined', stack: 'TypeError: x is undefined\n    at draw (app.js:1:2)\n    at render (app.js:3:4)' }, {
      source: 'the screen', version: 'Tracker 2.4.2 (2026-12-01)', pack: 'tracker v7', at: '2026-12-24T10:00:00.000Z', route: '#/projects/p1/gantt',
      wrong: 'Something went wrong in {source}.', code: '(error {code})',
    });
    expect(report.split('\n').slice(0, 5)).toEqual(['Something went wrong in the screen.', '', 'x is undefined', '', '(error TypeError)']);
    expect(report).toContain('Tracker 2.4.2 (2026-12-01) - tracker v7');
    expect(report).toContain('2026-12-24T10:00:00.000Z - #/projects/p1/gantt');
    expect(report).toContain('at draw (app.js:1:2)');
    // A failure without a name or a stack still reads.
    expect(failureReport({ message: 'boom' }, { source: 's', version: 'v', pack: 'p', at: 'a', route: 'r', wrong: 'Wrong in {source}.', code: '({code})' }).split('\n')[0]).toBe('Wrong in s.');
  });
});
