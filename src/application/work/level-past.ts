// R-SCH-57, R-SCH-58: what another feature knows of the PAST of the items a
// change of level converts. The work items know nothing of the amounts a
// budget keeps on them: the feature that does (the budget) plugs this in at
// installation, and the conversion then cuts each old item at the current
// month: its past stays on it, closed; the rest goes to the new level.
import type { Rec } from '../../domain/model/records';
import type { WorkContext } from '../../domain/work/model';

/** The past of one old item, in the unit of its cost field. */
export interface ItemPast {
  /** What its months before the current month carry. */
  past: number;
  /** The rest: what goes to the new item(s). */
  converted: number;
  /** Its typed entries of the actual, and of the baseline shown. */
  actual: number;
  baseline: number;
  /** It has a recorded amount of its own (an actual, a baseline), whatever their sum. */
  recorded?: boolean;
  /** True when it has a past: it is kept and closed, never deleted. */
  kept: boolean;
}

export interface PastSums { kept: number; actual: number; baseline: number; past: number; converted: number }

/** The amounts of a type in one project, as the feature that keeps them computes its totals. */
export interface LevelTotals { forecast: number; actual: number; baseline: number }

export interface LevelPastHook {
  /** The amount field the cut is about. */
  costField: string;
  /** True for an item an earlier change of level kept closed with its past: it is not left over. */
  isKept(ctx: WorkContext, item: Rec): boolean;
  /** True when the amounts of an item are typed by hand, month by month: they cannot be added up nor shared. */
  isManual(ctx: WorkContext, item: Rec): boolean;
  pastOf(ctx: WorkContext, item: Rec): ItemPast;
  /** What the forecast of an item already in place puts in the past months. */
  ownPast(ctx: WorkContext, item: Rec): number;
  /** Why an old item cannot be cut ('' when it can): a manual spread, a lead time that is a text. */
  sourceRefusal(ctx: WorkContext, item: Rec, place: string, past: ItemPast, splitting: boolean): string;
  /** Why the item already in place cannot take a part ('' when it can). */
  targetRefusal(ctx: WorkContext, target: Rec, place: string, converted: number, splitting: boolean, fillFrom?: Rec): string;
  /** The values that keep an old item, closed, with its past. `targets`: where the rest went. */
  keepSource(ctx: WorkContext, item: Rec, past: ItemPast, targets: string): Record<string, unknown>;
  /** The values that start the window of a new item at the current month. */
  startAtMonth(ctx: WorkContext, target: Record<string, unknown>, laterEnd: unknown): Record<string, unknown>;
  /** The values that reopen an item kept by an earlier change of level, once it takes a part again. */
  reopen(ctx: WorkContext, target: Rec, statusText: string): Record<string, unknown>;
  targetNote(sources: string, count: number, sums: Pick<PastSums, 'actual' | 'baseline'>): string;
  /** What the new item takes: "forecast 800.00 from 2026-12". */
  taken(converted: number): string;
  /** What the old items keep; '' when none is kept. `places`: where they stay, in words. */
  stays(sums: PastSums, merging: boolean, places: { lower: string; upper: string }): string;
  /** What the change does not touch (the baseline), said once. */
  untouched(): string;
  /** The totals of the living items of a type under a root: the same before and after a conversion, or it is not done. */
  totals(ctx: WorkContext, items: readonly Rec[]): LevelTotals;
  totalsText(totals: LevelTotals): string;
}

const HOOKS = new WeakMap<object, LevelPastHook>();

/** Plugged by the feature that keeps amounts on the work items, for the workspace of `store`. */
export function setLevelPastHook(store: object, hook: LevelPastHook): void { HOOKS.set(store, hook); }

export function levelPastHook(store: object): LevelPastHook | undefined { return HOOKS.get(store); }

export function sumPasts(pasts: readonly ItemPast[]): PastSums {
  const sums: PastSums = { kept: 0, actual: 0, baseline: 0, past: 0, converted: 0 };
  for (const item of pasts) {
    if (item.kept) { sums.kept++; sums.past += item.past; }
    sums.actual += item.actual;
    sums.baseline += item.baseline;
    sums.converted += item.converted;
  }
  return sums;
}
