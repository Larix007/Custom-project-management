// The stamp of a deletion — port of Tst_Deleted.TestSameStamp (Dom_Deleted.SameStamp), same values.
import { describe, expect, it } from 'vitest';
import { SAME_STAMP_MS, sameStamp, stampBatches, stampMs } from '../../../src/domain/archive/stamps';

/** The serial a workbook keeps for 2026-11-23 14:05:09 (DateSerial + TimeSerial). */
const STAMP = 46349 + (14 * 3600 + 5 * 60 + 9) / 86400;
const SECOND = 1 / 86400;

describe('the stamp of a deletion (Dom_Deleted)', () => {
  it('R-IMP-89 C-IMP-54: two stamps are the same deletion when less than half a second apart; a blank or an unreadable text matches nothing', () => {
    expect(SAME_STAMP_MS).toBe(500);
    expect(stampMs(STAMP)).toBe(Date.UTC(2026, 10, 23, 14, 5, 9));
    expect(sameStamp(STAMP, STAMP)).toBe(true); // a stamp is its own
    expect(sameStamp(STAMP, STAMP + 0.2 * SECOND)).toBe(true); // the last bits of a round trip
    expect(sameStamp(STAMP, STAMP + 1 * SECOND)).toBe(false); // one second later: another deletion
    expect(sameStamp(STAMP, '2026-11-23 14:05:09')).toBe(true); // the text of the same second
    expect(sameStamp('2026-11-23T14:05:09', STAMP)).toBe(true); // a date
    expect(sameStamp('', '')).toBe(false); // blanks match nothing
    expect(sameStamp(undefined, undefined)).toBe(false);
    expect(sameStamp('someday', 'someday')).toBe(false); // unreadable texts match nothing
  });

  it('R-IMP-89 C-IMP-54: the rows a file holds deleted at the same moment form one batch, the others their own', () => {
    const stamps = ['2026-11-23 14:05:09', '2026-11-23T14:05:09.200', STAMP + 1 * SECOND, 'someday', ''];
    const batchOf = stampBatches(stamps);
    expect(batchOf(stamps[0])).toBe(batchOf(stamps[1]));
    expect(batchOf(STAMP)).toBe(batchOf(stamps[0]));
    expect(batchOf(stamps[2])).not.toBe(batchOf(stamps[0]));
    expect(batchOf('someday')).toBe('?someday');
    expect(batchOf('')).toBe('?');
  });
});
