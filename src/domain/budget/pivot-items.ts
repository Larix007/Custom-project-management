// The filter of a pivot view by work item (Tracker Dom_BudgetFilters V-238,
// V-253; R-BUD-73, C-BUD-12, C-BUD-13, C-BUD-41): the types ticked and a
// class of status keep the entries of the items that match; under a filter
// an entry without an item is left out, and only an amount on a line shown
// can be written. Pure: the facts of the items (type, class of status) are
// given by the caller, who reads them from the roles of the pack's lists.
import { clean } from '../util/text';
import type { StatusClass } from './pivot-state';

/** What the filter knows of a work item. */
export interface ItemFact {
  type: string;
  /** The class its status falls in: 'active' for an open (or blank) status. */
  status: Exclude<StatusClass, 'all'>;
}

/** C-BUD-41 (Dom_BudgetFilters.StatusClass): the class of a status from what its roles say; a blank or unknown status is active. */
export function statusClass(roles: { done: boolean; cancelled: boolean }): Exclude<StatusClass, 'all'> {
  if (roles.cancelled) return 'cancelled';
  return roles.done ? 'done' : 'active';
}

/** C-BUD-13 (Dom_BudgetFilters.StatusKept): "all" keeps every status; a class keeps its own. */
export const statusKept = (choice: StatusClass, status: Exclude<StatusClass, 'all'>): boolean => choice === 'all' || choice === status;

const normalized = (code: unknown): string => clean(code).toUpperCase();

/**
 * C-BUD-12 (Dom_BudgetFilters.TypeListText): the codes of a stored list, each
 * once, in order; a code the catalogue no longer holds is dropped (the
 * catalogue's own spelling is kept when it is given).
 */
export function typeList(codes: readonly unknown[], catalogue?: readonly string[]): string[] {
  const known = catalogue ? new Map(catalogue.map((code) => [normalized(code), code])) : undefined;
  const out: string[] = [];
  const seen = new Set<string>();
  for (const code of codes) {
    const key = normalized(code);
    if (key === '' || seen.has(key) || (known && !known.has(key))) continue;
    seen.add(key);
    out.push(known ? known.get(key)! : key);
  }
  return out;
}

/** R-BUD-72 (Dom_BudgetFilters.ChosenTypeListText): every type of the catalogue ticked is no filter, as none ticked. */
export function chosenTypes(codes: readonly unknown[], catalogue?: readonly string[]): string[] {
  const chosen = typeList(codes, catalogue && catalogue.length > 0 ? catalogue : undefined);
  return catalogue && catalogue.length > 0 && chosen.length === catalogue.length ? [] : chosen;
}

/** R-BUD-72 (Dom_BudgetFilters.TypesSettingChanged): the same codes, order and spelling aside, change nothing. */
export function typesChanged(next: readonly unknown[], stored: readonly unknown[]): boolean {
  const a = typeList(next).sort();
  const b = typeList(stored).sort();
  return a.length !== b.length || a.some((code, index) => code !== b[index]);
}

/** R-BUD-73 (Dom_BudgetFilters.IsActivityFiltered): a type ticked or a class of status chosen. */
export const isItemFiltered = (types: readonly string[], status: StatusClass): boolean => types.length > 0 || status !== 'all';

/** R-BUD-73 (Dom_BudgetFilters.ActivityKept). */
export function itemKept(fact: ItemFact, types: readonly string[] | null, status: StatusClass): boolean {
  if (types && types.length > 0 && !types.some((code) => normalized(code) === normalized(fact.type))) return false;
  return statusKept(status, fact.status);
}

/** The ids of the items a filter keeps; null when nothing is filtered (every entry is kept, with or without an item). */
export function keptItems(facts: ReadonlyMap<string, ItemFact>, types: readonly string[], status: StatusClass): Set<string> | null {
  if (!isItemFiltered(types, status)) return null;
  const kept = new Set<string>();
  for (const [id, fact] of facts) if (itemKept(fact, types, status)) kept.add(id);
  return kept;
}

/**
 * R-BUD-73 (Dom_BudgetFilters.FilteredEntries): the entries a filter keeps:
 * those of an item kept; never an entry without an item, nor one of an item
 * gone. No filter: the same entries.
 */
export function filteredEntries<E>(entries: readonly E[], itemOf: (entry: E) => string, kept: ReadonlySet<string> | null): readonly E[] {
  if (kept === null) return entries;
  return entries.filter((entry) => { const item = itemOf(entry); return item !== '' && kept.has(item); });
}

/**
 * R-BUD-73 (Dom_BudgetFilters.HidesWrite): under a filter, an amount that
 * would land on a line the filter hides — above the item, or on an item it
 * does not keep — is refused. No filter: no guard.
 */
export const hidesWrite = (kept: ReadonlySet<string> | null, item: string): boolean => kept !== null && (item === '' || !kept.has(item));

/** R-BUD-73 (Dom_BudgetFilters.FirstKeptFact): the position (from 1) of the first item of a line the filter keeps; 0 when none is. */
export function firstKept(facts: readonly ItemFact[] | null, types: readonly string[] | null, status: StatusClass): number {
  if (!facts) return 0;
  const index = facts.findIndex((fact) => itemKept(fact, types, status));
  return index + 1;
}

/** R-BUD-72 (Dom_BudgetFilters.TypeLabel): "Name (CODE)", the name alone when it is the code, " - inactive" said. */
export function typeLabel(code: unknown, name: unknown, active: boolean, inactiveWord = ' - inactive'): string {
  const codeText = clean(code);
  const nameText = clean(name);
  const label = nameText === '' ? codeText : normalized(nameText) === normalized(codeText) ? nameText : `${nameText} (${codeText})`;
  return active ? label : `${label}${inactiveWord}`;
}

export interface TypeChoice { code: string; label: string }

/** R-BUD-72 (Dom_BudgetFilters.TypeChoiceRows): the types of the window: by sort order, then by name; no order last. */
export function typeChoices(types: readonly { code: unknown; name: unknown; order: unknown; active: boolean }[], inactiveWord?: string): TypeChoice[] {
  const rank = (order: unknown): number => (typeof order === 'number' && Number.isFinite(order) ? order : Number.POSITIVE_INFINITY);
  return types
    .map((type, index) => ({ type, index, label: typeLabel(type.code, type.name, type.active, inactiveWord) }))
    .sort((a, b) => rank(a.type.order) - rank(b.type.order) || (a.label.toUpperCase() < b.label.toUpperCase() ? -1 : a.label.toUpperCase() > b.label.toUpperCase() ? 1 : a.index - b.index))
    .map(({ type, label }) => ({ code: normalized(type.code), label }));
}

/** C-BUD-33: how many types the line of filters names before it counts them. */
export const MAX_TYPES_NAMED = 3;

/** R-BUD-75 (Dom_BudgetFilters.TypesCaption): "all", the names, or "4 of 12" beyond three. */
export function typesCaption(names: readonly string[], catalogueCount: number, words: { all: string; of: string } = { all: 'all', of: '{count} of {total}' }, max = MAX_TYPES_NAMED): string {
  if (names.length === 0) return words.all;
  if (names.length > max) return words.of.replace('{count}', String(names.length)).replace('{total}', String(catalogueCount));
  return names.join(', ');
}
