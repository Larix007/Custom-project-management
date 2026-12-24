import { describe, expect, it } from 'vitest';
import { isUuid } from '../../../src/domain/util/ids';
import { systemClock } from '../../../src/infrastructure/system/clock';
import { systemRandomBytes, systemUuid } from '../../../src/infrastructure/system/uuid';

describe('the clock of the machine', () => {
  it('gives the present time in ISO-8601, UTC, to the second', () => {
    const before = Math.floor(Date.now() / 1000) * 1000;
    const now = systemClock();
    expect(now).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
    expect(Date.parse(now)).toBeGreaterThanOrEqual(before);
    expect(Date.parse(now)).toBeLessThanOrEqual(Date.now());
  });
});

describe('the identifiers of the machine — R-DAT-04', () => {
  it('draws as many random bytes as asked', () => {
    expect(systemRandomBytes(16)).toHaveLength(16);
    expect(systemRandomBytes(0)).toHaveLength(0);
    expect(Array.from(systemRandomBytes(32))).not.toEqual(Array.from(systemRandomBytes(32)));
  });

  it('gives version 4 identifiers that do not repeat', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const id = systemUuid();
      expect(isUuid(id)).toBe(true);
      seen.add(id);
    }
    expect(seen.size).toBe(500);
  });

  it('still gives identifiers where the platform has no cryptography', () => {
    const holder = globalThis as { crypto?: unknown };
    const descriptor = Object.getOwnPropertyDescriptor(holder, 'crypto');
    Object.defineProperty(holder, 'crypto', { value: undefined, configurable: true });
    try {
      expect(isUuid(systemUuid())).toBe(true);
      expect(systemUuid()).not.toBe(systemUuid());
    } finally {
      if (descriptor) Object.defineProperty(holder, 'crypto', descriptor);
      else delete holder.crypto;
    }
  });
});
