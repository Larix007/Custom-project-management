// The notice and the summary of filters of a pivot view (Tracker Bmx_Text:
// NoticeText, FilterLines; Dom_BudgetFilters.FilterPart, FilterText;
// R-BUD-74, R-BUD-75). The rules say WHICH sentences make the notice, in
// which order, by key; the interface words them (the Tracker pack keeps its
// exact sentences). Pure.
import type { StatusClass } from './pivot-state';

/** R-BUD-75: the parts of a line of filters are joined by a bar between two spaces on each side. */
export const PART_SEPARATOR = '  |  ';
/** R-BUD-75: the parts of the notice are joined by two hyphens. */
export const NOTICE_SEPARATOR = ' -- ';

/** R-BUD-75 (Dom_BudgetFilters.FilterPart): "Label: value"; a blank value shows "(none)". */
export const filterPart = (label: string, value: string, none = '(none)'): string => `${label}: ${value.trim() === '' ? none : value}`;

/** R-BUD-75 (Dom_BudgetFilters.FilterText): the parts that say something, joined. */
export const filterText = (parts: readonly (string | undefined | null)[]): string => parts.filter((part): part is string => !!part && part.trim() !== '').join(PART_SEPARATOR);

/** C-BUD-33: a summary too long for its line is cut with an ellipsis; the whole text stays available (a tooltip). */
export function cutSummary(text: string, max: number): { text: string; cut: boolean } {
  if (max < 4 || text.length <= max) return { text, cut: false };
  return { text: `${text.slice(0, max - 3).trimEnd()}...`, cut: true };
}

/** A sentence of the notice: the key of its text and its parameters. */
export interface NoticePart { key: string; params?: Record<string, unknown> }

export interface NoticeFacts {
  hasProject: boolean;
  currency: string;
  /** The scenarios the layout shows, by nature. */
  shows: { computed: boolean; snapshot: boolean; typed: boolean };
  /** Several scenarios side by side. */
  multi: boolean;
  /** The snapshot version on display ('' = the active one). */
  version: string;
  /** Set when the amounts are shown converted: the view is read-only (R-BUD-74). */
  converted?: { from: string; to: string; factor: string };
  /** The filter by work item (R-BUD-73). */
  itemFiltered: boolean;
  status: StatusClass;
  /** The items left out for want of a rate, already worded (R-BUD-38); '' when none. */
  noRate: string;
  /** The total rows are hidden. */
  totalHidden: boolean;
  /**
   * The total of the computed scenario takes a month typed in this view once it is shown (a feature that
   * adjusts totals, a view that shows it, in the currency of the project, open for writing, without a
   * filter by work item - Bmx_View.m_canType): the notice says how, or where it is typed when hidden.
   */
  totalTyped?: boolean;
}

/**
 * R-BUD-75 (Bmx_Text.NoticeText, Bmx_View): the sentences of the notice, in
 * order. The basic notice depends on the layout: a version on display, every
 * nature shown, two natures, a scenario that is not typed, a typed scenario.
 * It is headed by the currency and closed by what the outside columns hold.
 */
export function noticeBase(facts: NoticeFacts): NoticePart[] {
  const parts: NoticePart[] = [];
  const all = facts.multi && facts.shows.computed && facts.shows.snapshot && facts.shows.typed;
  if (facts.converted) return [{ key: 'budget.pivot.notice.converted', params: facts.converted }];
  // A pack whose projects name no currency has nothing to say here.
  if (facts.hasProject && facts.currency !== '') parts.push({ key: 'budget.pivot.notice.amountsIn', params: { currency: facts.currency } });
  if (facts.version !== '' && facts.shows.snapshot) {
    parts.push({ key: 'budget.pivot.notice.version', params: { version: facts.version } });
    if (facts.multi && facts.shows.typed) parts.push({ key: 'budget.pivot.notice.versionTyped' });
  } else if (all) parts.push({ key: 'budget.pivot.notice.all' });
  else if (facts.multi) parts.push({ key: 'budget.pivot.notice.multi' });
  else if (!facts.shows.typed) parts.push({ key: 'budget.pivot.notice.locked' });
  else parts.push({ key: 'budget.pivot.notice.typed' });
  if (facts.shows.computed) parts.push({ key: 'budget.pivot.notice.computed' });
  if (facts.shows.snapshot && (all || !facts.multi)) parts.push({ key: 'budget.pivot.notice.snapshot' });
  if (facts.hasProject) parts.push({ key: 'budget.pivot.notice.outside' });
  return parts;
}

/**
 * R-BUD-75: the whole notice: what is not counted for want of a rate, the
 * notice of the filter by work item, the basic notice, the hint of the total
 * hidden. Each group is a list of sentences (joined by a space); the groups
 * are joined by " -- ".
 */
export function noticeGroups(facts: NoticeFacts): NoticePart[][] {
  const groups: NoticePart[][] = [];
  if (facts.noRate !== '') groups.push([{ key: 'budget.pivot.notice.text', params: { text: facts.noRate } }]);
  if (facts.itemFiltered) {
    const filter: NoticePart[] = [{ key: 'budget.pivot.notice.filtered' }];
    if (facts.status === 'cancelled') filter.push({ key: 'budget.pivot.notice.cancelled' });
    groups.push(filter);
  }
  const base = noticeBase(facts);
  // Bmx_View.NoticeLine (Dom_BudgetAdjust.NOTICE_HINT): how the total is typed, where it can be.
  if (facts.totalTyped && !facts.totalHidden) base.push({ key: 'budget.pivot.notice.totalTyped' });
  // Bmx_Text.TotalHiddenHint: said whatever the view, converted and read-only included; the typing is promised only where it would work.
  if (facts.totalHidden) base.push({ key: facts.totalTyped ? 'budget.pivot.notice.totalHiddenTyped' : 'budget.pivot.notice.totalHidden' });
  groups.push(base);
  return groups;
}

export const joinNotice = (groups: readonly (readonly NoticePart[])[], say: (part: NoticePart) => string): string =>
  groups.map((group) => group.map(say).filter((text) => text !== '').join(' ')).filter((text) => text !== '').join(NOTICE_SEPARATOR);
