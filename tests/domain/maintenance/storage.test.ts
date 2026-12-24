// The room left in the storage of the device: when the user is warned.
import { describe, expect, it } from 'vitest';
import { formatBytes, quotaLevel, quotaShare, quotaToTell } from '../../../src/domain/maintenance/storage';

describe('storage-quota warnings', () => {
  it('warns from 80 % of the quota and says it is critical from 95 %; a device that gives no quota never warns', () => {
    expect(quotaLevel(10, 100)).toBe('ok');
    expect(quotaLevel(79, 100)).toBe('ok');
    expect(quotaLevel(80, 100)).toBe('warning');
    expect(quotaLevel(94, 100)).toBe('warning');
    expect(quotaLevel(95, 100)).toBe('critical');
    expect(quotaLevel(500, 100)).toBe('critical');
    expect(quotaLevel(500, 0)).toBe('ok');
    expect(quotaShare(500, 100)).toBe(1);
    expect(quotaShare(-1, 100)).toBe(0);
  });

  it('a warning is said once per level reached, a critical level at every opening', () => {
    expect(quotaToTell('ok', null)).toBe(false);
    expect(quotaToTell('warning', null)).toBe(true);
    expect(quotaToTell('warning', 'warning')).toBe(false);
    expect(quotaToTell('warning', 'critical')).toBe(false);
    expect(quotaToTell('critical', 'critical')).toBe(true);
    expect(quotaToTell('warning', 'ok')).toBe(true);
  });

  it('sizes are written in the unit that reads best, with the decimal sign of the user', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(1536, ',')).toBe('1,5 KB');
    expect(formatBytes(2048)).toBe('2 KB');
    expect(formatBytes(12.4 * 1024 * 1024)).toBe('12 MB');
    expect(formatBytes(3 * 1024 ** 3)).toBe('3 GB');
    expect(formatBytes(Number.NaN)).toBe('0 B');
  });
});
