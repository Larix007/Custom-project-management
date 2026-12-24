// The texts of the adjustments, composed as the Tracker composes them
// (Dom_BudgetAdjust and Dom_GroupAdjust texts, Bmx_Adjust and Bmx_GroupAdjust
// windows): pure functions over a kit that words, formats an amount and names
// a month, a line and a scenario the way of the workspace.
import type { ScenarioNature } from '../budget/options';
import type { MonthKey } from '../util/dates';
import type { Cents } from '../util/money';
import { clean } from '../util/text';
import type { AdjNode, OffTarget } from './group';
import type { Say } from './messages';
import { isAdjustmentCategory, isAllScope, isTotalLine, same, type AdjEntry, type AdjustRules } from './model';
import { allScopeRecord, baseTotal, difference, isOffTarget, monthRecords, offTargets, pushedOff, recordOf, removes, scopeTotal, type AdjRecord } from './total';

export interface TextKit {
  say: Say;
  /** "1,300.00 USD". */
  money(cents: Cents): string;
  /** "Mar 2027". */
  month(month: MonthKey | null): string;
  /** "P/N 123", "Project level", the name of the group of the totals. */
  lineLabel(line: string): string;
  /** "ACTUAL". */
  scenario(nature: ScenarioNature): string;
  /** How a type or a category is written in a text (its value, in capitals in the Tracker). */
  value(value: string): string;
}

/** C-BUD-33: how many adjustments off target a notice names. */
export const OFF_TARGET_SHOWN = 4;

// ---- Tier 1 --------------------------------------------------------------

export const scopeCaption = (kit: TextKit, rules: AdjustRules, scope: unknown): string =>
  (isAllScope(rules, scope) ? kit.say('ADJ_CAPTION_ALL') : kit.say('ADJ_CAPTION', { scope: clean(scope).toUpperCase() }));
export const totalName = (kit: TextKit, rules: AdjustRules, scope: unknown): string =>
  kit.say('ADJ_TOTAL_NAME', { scope: isAllScope(rules, scope) ? rules.scopes.all : clean(scope).toUpperCase() });

/** ", by Jane Doe on 2026-11-20". */
export function authorText(kit: TextKit, record: Pick<AdjRecord, 'updatedBy' | 'updatedOn'>): string {
  return (clean(record.updatedBy) !== '' ? kit.say('ADJ_BY', { author: clean(record.updatedBy) }) : '') + (record.updatedOn !== '' ? kit.say('ADJ_ON', { date: record.updatedOn.slice(0, 10) }) : '');
}

/** "200.00 USD, MANAGED, by Jane Doe on 2026-11-20". */
export const recordText = (kit: TextKit, record: AdjRecord): string =>
  (record.type === '' ? kit.say('ADJ_RECORD_PLAIN', { amount: kit.money(record.amount) }) : kit.say('ADJ_RECORD', { amount: kit.money(record.amount), type: record.type })) + authorText(kit, record);

/** R-BUD-51: "ADJUSTMENT OFF TARGET: Mar 2027 ALL total (2,050.00 USD, typed 2,000.00 USD); ..." ('' when none). */
export function offTargetText(kit: TextKit, rules: AdjustRules, records: readonly AdjRecord[], entries: readonly AdjEntry[], max = OFF_TARGET_SHOWN): string {
  const off = offTargets(rules, records, entries);
  if (off.length === 0) return '';
  const parts = off.slice(0, max).map((record) => kit.say('ADJ_OFF_ITEM', {
    month: kit.month(record.month), name: totalName(kit, rules, record.scope), now: kit.money(scopeTotal(rules, entries, record.month, record.scope)), target: kit.money(record.target ?? 0),
  }));
  return kit.say('ADJ_OFF_LEAD') + parts.join('; ') + (off.length > max ? kit.say('ADJ_OFF_MORE', { count: off.length - max }) : '');
}

/** R-BUD-50: what typing the total of one type does to the adjustment typed under every type ('' when nothing). */
export function pushedOffText(kit: TextKit, rules: AdjustRules, records: readonly AdjRecord[], entries: readonly AdjEntry[], month: MonthKey, filter: unknown, newTotal: Cents): string {
  const pushed = pushedOff(rules, records, entries, month, filter, newTotal);
  if (!pushed) return '';
  return kit.say('ADJ_PUSHED_OFF', { name: totalName(kit, rules, rules.scopes.all), after: kit.money(pushed.afterAll), type: pushed.record.type, target: kit.money(pushed.record.target ?? 0), all: rules.scopes.all });
}

/** R-BUD-52: what the scope of an adjustment adds up to now, against the total typed. */
export function stateText(kit: TextKit, rules: AdjustRules, record: AdjRecord, entries: readonly AdjEntry[]): string {
  const params = { caption: scopeCaption(kit, rules, record.scope), total: kit.money(scopeTotal(rules, entries, record.month, record.scope)), target: kit.money(record.target ?? 0) };
  if (record.target === null) return kit.say('ADJ_STATE', params);
  return kit.say(isOffTarget(rules, record, entries) ? 'ADJ_STATE_OFF' : 'ADJ_STATE_ON', params);
}

/** "Total typed: 1,200.00 USD, the total of MANAGED." (or none read). */
export const targetText = (kit: TextKit, rules: AdjustRules, record: AdjRecord): string =>
  (record.target === null ? kit.say('ADJ_TARGET_NONE', { caption: scopeCaption(kit, rules, record.scope) })
    : kit.say('ADJ_TARGET', { target: kit.money(record.target), caption: scopeCaption(kit, rules, record.scope) }));

const figure = (kit: TextKit, caption: string, base: Cents, removing: boolean, typed: Cents): string =>
  (removing ? kit.say('ADJ_T1_FIGURE_REMOVED', { caption, base: kit.money(base) })
    : kit.say('ADJ_T1_FIGURE', { caption, base: kit.money(base), difference: kit.money(difference(typed, base)) }));

export interface TotalWindow {
  month: MonthKey;
  /** The filter the total was typed under: the "all" scope or a type. */
  filter: string;
  /** The type adjusted (under "all": the one proposed). */
  type: string;
  /** True when the type is still to choose (no adjustment typed under "all" that month). */
  chooses: boolean;
  removing: boolean;
  blank: boolean;
  typed: Cents;
}

/** R-BUD-50: the notes of the window of a total typed, in the order of the Tracker. */
export function totalNotes(kit: TextKit, rules: AdjustRules, entries: readonly AdjEntry[], records: readonly AdjRecord[], w: TotalWindow): string[] {
  const caption = scopeCaption(kit, rules, w.filter);
  const notes = [kit.say('ADJ_T1_TYPED_INTO', { caption, filter: isAllScope(rules, w.filter) ? rules.scopes.all : w.filter, month: kit.month(w.month) })];
  if (!w.blank) notes.push(kit.say('ADJ_T1_AMOUNT', { amount: kit.money(w.typed) }));
  if (w.chooses) {
    for (const type of rules.types) {
      const base = baseTotal(rules, entries, w.month, w.filter, type);
      notes.push(figure(kit, kit.say('ADJ_T1_IF', { type }), base, removes(false, w.typed, base), w.typed));
      const held = recordOf(records, type, w.month);
      if (held) notes.push(kit.say('ADJ_T1_REPLACES', { type, caption: scopeCaption(kit, rules, held.scope) }));
    }
  } else {
    const base = baseTotal(rules, entries, w.month, w.filter, w.type);
    const existing = recordOf(records, w.type, w.month);
    if (isAllScope(rules, w.filter)) {
      if (rules.types.length > 0) notes.push(kit.say(w.removing ? 'ADJ_T1_ONE_REMOVED' : 'ADJ_T1_ONE_CHANGED', { caption, type: w.type }));
      notes.push(figure(kit, rules.types.length > 0 ? kit.say('ADJ_T1_OF_TYPE', { type: w.type }) : kit.say('ADJ_T1_PLAIN'), base, w.removing, w.typed));
    } else {
      notes.push(figure(kit, kit.say('ADJ_T1_PLAIN'), base, w.removing, w.typed));
      if (existing && !same(existing.scope, w.filter)) {
        notes.push(w.removing ? kit.say('ADJ_T1_REMOVED_WAS', { type: w.type, caption: scopeCaption(kit, rules, existing.scope) })
          : kit.say('ADJ_T1_REPLACED_BY', { type: w.type, caption: scopeCaption(kit, rules, existing.scope), newCaption: caption }));
      }
      const pushed = pushedOffText(kit, rules, records, entries, w.month, w.filter, w.removing ? base : w.typed);
      if (pushed !== '') notes.push(pushed);
    }
  }
  for (const record of monthRecords(records, w.month)) {
    notes.push(kit.say('ADJ_T1_NOW', { record: recordText(kit, record), caption: scopeCaption(kit, rules, record.scope), reason: clean(record.reason) }));
  }
  return notes;
}

/** True when the month holds an adjustment typed under every type. */
export const hasAllScope = (rules: AdjustRules, records: readonly AdjRecord[], month: MonthKey): boolean => allScopeRecord(rules, records, month) !== undefined;

// ---- Tiers 2 and 3 -------------------------------------------------------

/** "TOTAL ACTUAL", "All PN Levels / MANAGED / TOOLING", else the path of the row. */
export function nodeText(kit: TextKit, node: AdjNode, path: string, allLines: string): string {
  if (node.role === 'total') return kit.say('GRP_TOTAL_OF', { scenario: kit.scenario(node.nature) });
  if (node.role !== 'grouped') return path;
  return [allLines, kit.value(node.type), ...(clean(node.category) !== '' ? [kit.value(node.category)] : [])].join(' / ');
}

/** R-BUD-59: what is said when the line or the type is not told by the cell ('' when both are). */
export function unknownText(kit: TextKit, rules: AdjustRules, line: string, type: string): string {
  const parts: string[] = [];
  if (isTotalLine(line)) parts.push(kit.say('GRP_UNKNOWN_LINE'));
  if (rules.unknown !== '' && same(type, rules.unknown)) parts.push(kit.say('GRP_UNKNOWN_TYPE'));
  return parts.join('\n');
}

/** "P/N PN1 / CAPITAL / TOOLING / Adjustment", "Project level / MANAGED / Adjustment". */
export function placeText(kit: TextKit, rules: AdjustRules, line: string, type: string, category: string): string {
  const parts = [kit.lineLabel(line)];
  if (clean(type) !== '') parts.push(kit.value(type));
  if (clean(category) !== '' && !isAdjustmentCategory(rules, category)) parts.push(kit.value(category));
  parts.push(kit.say('GRP_PLACE_LINE'));
  return parts.join(' / ');
}

export function figureText(kit: TextKit, removing: boolean, amount: Cents, exists: boolean, old: Cents): string {
  if (removing) return kit.say('GRP_FIGURE_REMOVED', { old: kit.money(old) });
  return exists ? kit.say('GRP_FIGURE_NOW', { amount: kit.money(amount), old: kit.money(old) }) : kit.say('GRP_FIGURE', { amount: kit.money(amount) });
}

export interface AdjustmentFacts {
  nature: ScenarioNature;
  line: string;
  type: string;
  category: string;
  month: MonthKey;
  amount: Cents;
  target: Cents | null;
  reason: string;
  author: string;
  /** "2026-11-20 14:05", '' when unknown. */
  stamp: string;
}

/** F-BUD-30: the facts of the adjustment of a subtotal, and how to change it. */
export function factsText(kit: TextKit, rules: AdjustRules, facts: AdjustmentFacts): string {
  const lines = [kit.say('GRP_FACTS', { place: placeText(kit, rules, facts.line, facts.type, facts.category), scenario: kit.scenario(facts.nature), month: kit.month(facts.month), amount: kit.money(facts.amount) })];
  if (facts.target !== null) lines.push(kit.say('GRP_FACTS_TARGET', { target: kit.money(facts.target) }));
  if (clean(facts.author) !== '' || facts.stamp !== '') {
    const author = clean(facts.author) !== '' ? clean(facts.author) : kit.say('GRP_FACTS_UNKNOWN_AUTHOR');
    lines.push(facts.stamp !== '' ? kit.say('GRP_FACTS_BY_ON', { author, stamp: facts.stamp }) : kit.say('GRP_FACTS_BY', { author }));
  }
  lines.push(kit.say('GRP_FACTS_REASON', { reason: clean(facts.reason) }), '', kit.say(isTotalLine(facts.line) ? 'GRP_FACTS_HOW_TOTAL' : 'GRP_FACTS_HOW'));
  return lines.join('\n');
}

/** How a notice names the place of an adjustment off target: "ACTUAL P/N PN1 / MANAGED / TOOLING", "TOTAL ACTUAL", "ACTUAL All PN Levels / MANAGED". */
export function targetName(kit: TextKit, rules: AdjustRules, off: OffTarget, allLines: string): string {
  const category = isAdjustmentCategory(rules, off.category) ? '' : clean(off.category);
  const type = category === '' && rules.unknown !== '' && same(off.type, rules.unknown) ? '' : clean(off.type);
  const scenario = kit.scenario(off.nature);
  let name: string;
  if (!isTotalLine(off.line)) name = `${scenario} ${kit.lineLabel(off.line)}`;
  else if (type === '') name = kit.say('GRP_TOTAL_OF', { scenario });
  else name = `${scenario} ${allLines}`;
  return [name, ...(type !== '' ? [kit.value(type)] : []), ...(category !== '' ? [kit.value(category)] : [])].join(' / ');
}

/**
 * R-BUD-61, F-BUD-31: the notice of the adjustments off target, after the one
 * of the computed total (`lead`): 4 named at most among the scenarios the
 * view shows, then "; ... and N other(s)".
 */
export function offTargetNotice(kit: TextKit, rules: AdjustRules, lead: string, off: readonly OffTarget[], shows: (nature: ScenarioNature) => boolean, allLines: string, max = OFF_TARGET_SHOWN): string {
  let notice = lead;
  let count = 0;
  for (const one of off) {
    if (!shows(one.nature)) continue;
    count += 1;
    if (count > max) continue;
    notice += notice === '' ? kit.say('ADJ_OFF_LEAD') : '; ';
    const params = { month: kit.month(one.month), name: targetName(kit, rules, one, allLines), now: kit.money(one.total), target: kit.money(one.target) };
    notice += one.lineTotal === null ? kit.say('ADJ_OFF_ITEM', params) : kit.say('ADJ_OFF_ITEM_EITHER', { ...params, line: kit.lineLabel(one.line), lineNow: kit.money(one.lineTotal) });
  }
  return count > max ? notice + kit.say('ADJ_OFF_MORE', { count: count - max }) : notice;
}

/**
 * R-BUD-51 (Dom_BudgetFilters.FilteredOffTargetText): the notice of the
 * adjustments off target under a filter by work item: it speaks of the whole
 * budget, which the filter hides (the rows shown carry no mark). '' stays ''.
 */
export function filteredOffTargetText(kit: TextKit, notice: string): string {
  if (notice === '') return '';
  const lead = kit.say('ADJ_OFF_LEAD');
  return kit.say('ADJ_OFF_FILTERED_LEAD') + (notice.startsWith(lead) ? notice.slice(lead.length) : notice);
}
