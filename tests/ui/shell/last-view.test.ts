import { describe, expect, it } from 'vitest';
import { lastView, rememberView } from '../../../src/ui/shell/last-view';

describe('the tab a project was left on (§ 8 bis C)', () => {
  it('is found again for each project, while it is offered', () => {
    const held = new Map<string, string>();
    const memory = { get: (key: string) => held.get(key) ?? null, set: (key: string, value: string) => void held.set(key, value) };
    expect(lastView(memory, 'P1', ['tasks', 'gantt'])).toBeUndefined();
    rememberView(memory, 'P1', 'gantt');
    rememberView(memory, 'P2', 'tasks');
    expect(lastView(memory, 'P1', ['tasks', 'gantt'])).toBe('gantt');
    expect(lastView(memory, 'P1', ['tasks'])).toBeUndefined();
    rememberView(memory, 'P1', 'tasks');
    expect(lastView(memory, 'P1', ['tasks', 'gantt'])).toBe('tasks');
    for (let n = 0; n < 100; n++) rememberView(memory, `X${n}`, 'tasks');
    expect(JSON.parse([...held.values()][0]!)).toHaveLength(60);
    held.set([...held.keys()][0]!, '{broken');
    expect(lastView(memory, 'P1', ['tasks'])).toBeUndefined();
  });
});
