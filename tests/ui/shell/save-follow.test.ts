// What the shell says about a save the storage refuses (architecture § 6, § 10.4).
import { describe, expect, it } from 'vitest';
import { leavingLosesWork, problemText, saveFollower } from '../../../src/ui/shell/save-follow';

describe('the saving of the workspace, as the shell tells it', () => {
  it('a failed save is told once with its reason and a way to save now, not at each retry; the recovery is told once (architecture § 10.4)', () => {
    const shown: [string, string | undefined][] = [];
    const notes: { text: string; level: string; action?: string }[] = [];
    let retried = 0;
    const follow = saveFollower({
      show: (state, problem) => shown.push([state, problem]),
      note: (text, options) => { notes.push({ text, level: options.level, action: options.action?.label }); options.action?.run(); },
      t: (key, params) => `${key}${params?.problem ? `(${params.problem})` : ''}`,
      retry: () => { retried += 1; },
    });
    follow('pending');
    follow('saving');
    follow('error', new Error('remote: ws.save failed (503)'));
    follow('saving');
    follow('error', new Error('remote: ws.save failed (503)'));
    expect(notes).toEqual([{ text: 'save.failed(remote: ws.save failed (503))', level: 'warning', action: 'save.retry' }]);
    expect(retried).toBe(1);
    expect(shown.at(-1)).toEqual(['error', 'remote: ws.save failed (503)']);
    follow('saving');
    follow('saved');
    expect(notes.at(-1)).toEqual({ text: 'save.recovered', level: 'info', action: undefined });
    expect(shown.at(-1)).toEqual(['saved', undefined]);
    // A later failure is told again.
    follow('error', 'quota');
    expect(notes).toHaveLength(3);
    expect(notes.at(-1)!.text).toBe('save.failed(quota)');
  });

  it('the reason is the message of what the storage threw; leaving is guarded while something is not stored', () => {
    expect(problemText(new Error('disk full'))).toBe('disk full');
    expect(problemText('offline')).toBe('offline');
    expect(problemText(undefined)).toBe('');
    expect(['saved', 'pending', 'saving', 'error'].map((state) => leavingLosesWork(state as 'saved'))).toEqual([false, true, true, true]);
  });
});
