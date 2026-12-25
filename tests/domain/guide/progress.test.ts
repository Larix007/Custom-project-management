// GUIDE-WIDGET-PERCENT: the bar of the setup widget takes a percentage (0..100), as every ProgressBar does.
import { describe, expect, it } from 'vitest';
import { progressPercent } from '../../../src/domain/guide/model';

describe('the progress of the setup as a percentage', () => {
  it('GUIDE-WIDGET-PERCENT 3 steps of 6 read 50 (not 0.5), all of them 100, none 0; a guide with nothing to judge is done', () => {
    expect(progressPercent({ done: 3, total: 6 })).toBe(50);
    expect(progressPercent({ done: 6, total: 6 })).toBe(100);
    expect(progressPercent({ done: 0, total: 6 })).toBe(0);
    expect(progressPercent({ done: 1, total: 3 })).toBeCloseTo(33.33, 1);
    expect(progressPercent({ done: 0, total: 0 })).toBe(100);
    expect(progressPercent({ done: 9, total: 6 })).toBe(100);
  });
});
