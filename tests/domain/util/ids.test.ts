import { describe, expect, it } from 'vitest';
import {
  freeName, isUuid, MAX_ID_ATTEMPTS, nextDerivedId, nextSequenceId, uniqueUuid, uuid,
} from '../../../src/domain/util/ids';
import { systemRandomBytes, systemUuid } from '../../../src/infrastructure/system/uuid';

describe('uuid — R-DAT-04', () => {
  it('is a version 4 UUID of 36 characters in lower case', () => {
    for (let i = 0; i < 50; i++) {
      const id = uuid(systemRandomBytes);
      expect(id).toHaveLength(36);
      expect(id).toBe(id.toLowerCase());
      expect(isUuid(id)).toBe(true);
    }
  });

  it('sets the version and variant bits whatever the random bytes', () => {
    expect(uuid(() => new Uint8Array(16).fill(0xff))).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff');
    expect(uuid(() => new Uint8Array(16))).toBe('00000000-0000-4000-8000-000000000000');
  });

  it('does not repeat', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 2000; i++) seen.add(systemUuid());
    expect(seen.size).toBe(2000);
  });

  it('recognises only well-formed version 4 ids', () => {
    expect(isUuid('00000000-0000-4000-8000-000000000000')).toBe(true);
    expect(isUuid('00000000-0000-1000-8000-000000000000')).toBe(false);
    expect(isUuid('00000000-0000-4000-C000-000000000000')).toBe(false);
    expect(isUuid('FFFFFFFF-FFFF-4FFF-BFFF-FFFFFFFFFFFF')).toBe(false);
    expect(isUuid('nope')).toBe(false);
    expect(isUuid(42)).toBe(false);
  });

  it('tries 20 times to find an unused id, then gives up with the table named', () => {
    expect(MAX_ID_ATTEMPTS).toBe(20);
    let calls = 0;
    const generate = () => `id-${++calls}`;
    expect(uniqueUuid((id) => id !== 'id-3', 'Tasks', generate)).toBe('id-3');
    calls = 0;
    expect(() => uniqueUuid(() => true, 'Tasks', generate)).toThrow('No unique id could be generated for Tasks.');
    expect(calls).toBe(20);
    calls = 0;
    expect(uniqueUuid((id) => id !== 'id-20', 'Tasks', generate)).toBe('id-20');
  });
});

describe('nextSequenceId — R-DAT-05', () => {
  it('gives prefix + highest + 1, never reusing a number (Tst_Rules)', () => {
    expect(nextSequenceId('TPL-', ['DEFAULT', 'TPL-03', 'tpl-x'])).toBe('TPL-04');
    expect(nextSequenceId('DEFAULT-', [])).toBe('DEFAULT-01');
    expect(nextSequenceId('TPL-', ['TPL-01', 'TPL-05'])).toBe('TPL-06'); // the gap is not filled
    expect(nextSequenceId('tpl-', ['TPL-07'])).toBe('tpl-08');
    expect(nextSequenceId('VW-', ['VW-99'])).toBe('VW-100');
    expect(nextSequenceId('VW-', ['VW-9'], { pad: 3 })).toBe('VW-010');
    expect(nextSequenceId('A', ['A1B', 'A-2', 'A 3', 'A2.5'])).toBe('A01');
  });

  it('respects a floor: stage ids never go under S07', () => {
    expect(nextSequenceId('S', [], { floor: 7 })).toBe('S07');
    expect(nextSequenceId('S', ['S01', 's12', 'X99'], { floor: 7 })).toBe('S13');
    expect(nextSequenceId('S', ['S03'], { floor: 7 })).toBe('S07');
  });

  it('derives ids from a parent id', () => {
    expect(nextDerivedId('DEFAULT', [])).toBe('DEFAULT-01');
    expect(nextDerivedId('TPL-02', ['TPL-02-01', 'TPL-02-04', 'TPL-03-09'])).toBe('TPL-02-05');
  });
});

describe('freeName — Dom_Rules.FreeName', () => {
  it('adds (2), (3)… to a taken name, case and edge spaces aside', () => {
    expect(freeName('New Template', ['New Template', 'new template (2)'])).toBe('New Template (3)');
    expect(freeName('Other', ['New Template'])).toBe('Other');
    expect(freeName(' Plan ', ['plan'])).toBe('Plan (2)');
    expect(freeName('Plan', [])).toBe('Plan');
    expect(freeName('Plan', ['Plan', 'Plan (3)'])).toBe('Plan (2)');
  });
});
