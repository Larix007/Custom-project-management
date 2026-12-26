import { describe, expect, it } from 'vitest';
import { hiddenTabs, scrollToShow } from '../../../src/ui/kit/tab-overflow';

const ROW = { left: 100, right: 500 };
const TABS = [{ id: 'a', left: 100, right: 250 }, { id: 'b', left: 252, right: 400 }, { id: 'c', left: 402, right: 520 }, { id: 'd', left: 522, right: 600 }];

describe('a row of tabs too narrow for all of them (F-APP-39)', () => {
  it('names the tabs cut by an edge or beyond it, a pixel of rounding set aside', () => {
    expect(hiddenTabs(ROW, TABS)).toEqual(['c', 'd']);
    expect(hiddenTabs({ left: 100, right: 599 }, TABS)).toEqual([]);
    expect(hiddenTabs({ left: 180, right: 700 }, TABS)).toEqual(['a']);
  });
  it('scrolls just enough for the active tab to show whole, and never hides its start', () => {
    expect(scrollToShow(ROW, TABS[1]!)).toBe(0);
    expect(scrollToShow(ROW, TABS[2]!)).toBe(20);
    expect(scrollToShow({ left: 180, right: 700 }, TABS[0]!)).toBe(-80);
    expect(scrollToShow({ left: 100, right: 200 }, { id: 'wide', left: 150, right: 400 })).toBe(50);
  });
});
