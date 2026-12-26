// A greyed entry of a menu says why (architecture § 5.2; F-PLN-58): no screen builds a menu line that can be
// disabled without a reason. Lines of the registry carry the reason of their command; a line a screen adds itself
// goes through `menuLine`, or names its `reason` beside `enabled`.
import { describe, expect, it } from 'vitest';
import { firstReason, menuLine } from '../../src/application/commands';

const SOURCES = import.meta.glob('../../src/ui/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

describe('greyed menu entries', () => {
  it('F-PLN-58 menuLine greys with its reason; firstReason gives the first reason that holds', () => {
    expect(menuLine('a', 'Open', true)).toEqual({ kind: 'command', id: 'a', label: 'Open', enabled: true });
    expect(menuLine('a', 'Open', 'Select a line first.')).toEqual({ kind: 'command', id: 'a', label: 'Open', enabled: false, reason: 'Select a line first.' });
    expect(firstReason([false, 'no line'], [true, 'read-only'], [true, 'other'])).toBe('read-only');
    expect(firstReason([false, 'no line'])).toBe(true);
  });

  it('F-PLN-58 no screen writes a menu line that can be greyed without a reason', () => {
    const silent: string[] = [];
    for (const [path, text] of Object.entries(SOURCES)) {
      const lines = text.split('\n');
      lines.forEach((line, index) => {
        if (!/kind: 'command'/.test(line) || !/\benabled\b/.test(line)) return;
        // The reason is on the line, or on the next one of the same literal.
        if (/enabled: true\b/.test(line) || /\breason\b/.test(line) || /^\s*reason\b/.test(lines[index + 1] ?? '')) return;
        silent.push(`${path.replace('../../', '')}:${index + 1}`);
      });
    }
    expect(silent).toEqual([]);
  });
});
