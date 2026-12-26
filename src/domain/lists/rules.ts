// Pure rules of the value lists (R-SCH-01..03, R-SCH-84, R-DAT-98, R-CFG-15,
// R-CFG-46) and of their semantic roles (architecture § 4, principle 2).
import type { Refusal } from '../model/records';
import type { ListValueDef, SemanticRole } from '../model/schema';
import { clean, listKey } from '../util/text';

/** What the rules need of a value: its spelling, its state and its roles. */
export type ListItem = Pick<ListValueDef, 'value' | 'label' | 'active' | 'sort' | 'roles' | 'aliases'>;

/** Absent = active (R-SCH-84). */
export function isActive(item: ListItem): boolean {
  return item.active !== false;
}

/** Sorted by sort order, then by value. */
export function sortValues<T extends ListItem>(values: readonly T[]): T[] {
  return values
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const bySort = (a.item.sort ?? Number.MAX_SAFE_INTEGER) - (b.item.sort ?? Number.MAX_SAFE_INTEGER);
      if (bySort !== 0) return bySort;
      if (a.item.sort === undefined && b.item.sort === undefined) return a.index - b.index;
      return a.item.value < b.item.value ? -1 : a.item.value > b.item.value ? 1 : a.index - b.index;
    })
    .map((entry) => entry.item);
}

/**
 * The value of the list a candidate spells, case, spaces, hyphens and
 * underscores aside (MDCRAM = MD-CRAM); a former spelling (alias) matches too.
 */
export function matchValue<T extends ListItem>(candidate: unknown, values: readonly T[]): T | undefined {
  const wanted = listKey(candidate);
  if (wanted.length === 0) return undefined;
  return values.find((item) => listKey(item.value) === wanted)
    ?? values.find((item) => (item.aliases ?? []).some((alias) => listKey(alias) === wanted));
}

/**
 * The value a candidate names by its display label — what a cell shows, hence
 * what a copy carries and a paste brings back — case and outer spaces aside.
 * Undefined when no value, or more than one, is shown under that label.
 */
export function matchLabel<T extends ListItem>(candidate: unknown, values: readonly T[]): T | undefined {
  const wanted = clean(candidate).toLowerCase();
  if (wanted.length === 0) return undefined;
  const shown = values.filter((item) => clean(item.label ?? item.value).toLowerCase() === wanted);
  return shown.length === 1 ? shown[0] : undefined;
}

/** The list's own spelling of a candidate, undefined when it is not one of the values. */
export function resolveValue(candidate: unknown, values: readonly ListItem[]): string | undefined {
  return matchValue(candidate, values)?.value;
}

export function isAmong(candidate: unknown, values: readonly ListItem[]): boolean {
  return matchValue(candidate, values) !== undefined;
}

/** A closed vocabulary: blank gives the first value, a known value its spelling; undefined otherwise. */
export function resolveClosed(candidate: unknown, values: readonly ListItem[]): string | undefined {
  if (listKey(candidate).length === 0) return values[0]?.value;
  return resolveValue(candidate, values);
}

/**
 * What the forms offer (R-SCH-84): the active values in order; every value
 * when none is active, so that a list never offers nothing.
 */
export function activeValues<T extends ListItem>(values: readonly T[]): T[] {
  const sorted = sortValues(values);
  const active = sorted.filter(isActive);
  return active.length > 0 ? active : sorted;
}

/** The values a user may choose: active, and not reserved to the engine. */
export function selectableValues<T extends ListItem>(values: readonly T[]): T[] {
  const offered = activeValues(values);
  const open = offered.filter((item) => !hasRoleIn(item, 'reserved'));
  return open.length > 0 ? open : offered;
}

export interface OfferedValue<T extends ListItem> {
  item: T;
  /** The value is carried by the record but no longer offered: shown, selected and kept (R-CFG-46). */
  held: boolean;
}

/**
 * The choices of a form for a record that carries `held`: the selectable
 * values, plus the held one at the end when the list no longer offers it
 * (inactive, reserved or unknown).
 */
export function offeredValues<T extends ListItem>(
  values: readonly T[], held: unknown, make: (value: string) => T,
): OfferedValue<T>[] {
  const offered: OfferedValue<T>[] = selectableValues(values).map((item) => ({ item, held: false }));
  if (listKey(held).length === 0) return offered;
  if (matchValue(held, offered.map((o) => o.item))) return offered;
  const known = matchValue(held, values);
  offered.push({ item: known ?? make(clean(held)), held: true });
  return offered;
}

/** "CRAM (inactive)" for a value that is carried but no longer offered (R-DAT-98). */
export function displayLabel(item: ListItem, inactiveSuffix = ' (inactive)'): string {
  const label = item.label && item.label.length > 0 ? item.label : item.value;
  return isActive(item) ? label : label + inactiveSuffix;
}

// --------------------------------------------------------------------------
// Editing a list
// --------------------------------------------------------------------------

function refusal(code: string, message: string, params?: Record<string, unknown>): Refusal {
  return { code, message, ...(params ? { params } : {}) };
}

/** Null when `newValue` can join the list, else why not (R-SCH-02). */
export function checkAddValue(values: readonly ListItem[], newValue: string): Refusal | null {
  if (listKey(newValue).length === 0) return refusal('LIST_VALUE_BLANK', 'Type the value to add.');
  const existing = values.find((item) => listKey(item.value) === listKey(newValue));
  if (!existing) return null;
  if (!isActive(existing)) {
    return refusal(
      'LIST_VALUE_INACTIVE',
      `'${existing.value}' is already in the list, inactive: select it and click Activate to offer it again.`,
      { existing: existing.value },
    );
  }
  return refusal(
    'LIST_VALUE_EXISTS',
    `'${newValue.trim()}' is already in the list, as '${existing.value}'. Case, spaces and hyphens do not count.`,
    { value: newValue.trim(), existing: existing.value },
  );
}

/** Null when the value can be deactivated; refused for the last active value (R-SCH-02). */
export function checkDeactivateValue(values: readonly ListItem[], value: string): Refusal | null {
  if (values.length === 0) return null;
  const others = values.filter((item) => listKey(item.value) !== listKey(value));
  if (others.some(isActive)) return null;
  return refusal(
    'LIST_LAST_ACTIVE',
    `'${value.trim()}' is the last active value of the list: the forms would have nothing to offer. ` +
      'Activate another value first.',
    { value: value.trim() },
  );
}

/**
 * A value typed for a closed list (R-SCH-03): blank is no problem (the caller
 * decides); a known value gives the list's spelling; else the refusal.
 */
export function listValueProblem(
  fieldLabel: string, candidate: unknown, values: readonly ListItem[],
): { resolved?: string; refusal?: Refusal } {
  if (listKey(candidate).length === 0) return {};
  const resolved = resolveValue(candidate, values);
  if (resolved !== undefined) return { resolved };
  const typed = clean(candidate);
  const accepted = values.length === 0
    ? 'the list is empty'
    : `accepted: ${values.map((item) => item.value).join(', ')}`;
  return {
    refusal: refusal('LIST_VALUE_UNKNOWN', `Unknown ${fieldLabel}: '${typed}' (${accepted}).`, {
      label: fieldLabel, value: typed, accepted: values.map((item) => item.value).join(', '),
    }),
  };
}

/**
 * R-SCH-65: the values one text gives to a field of several values: separated by ";" or a line, and by "," too unless the
 * piece is itself a value of the list (`known`). Each value once.
 */
export function splitListEntry(text: string, known: (piece: string) => boolean): string[] {
  const pieces = text.split(/[;\n]+/).flatMap((piece) => (piece.includes(',') && !known(piece.trim()) ? piece.split(',') : [piece]));
  const out: string[] = [];
  for (const piece of pieces.map((item) => item.trim())) if (listKey(piece) !== '' && !out.some((other) => listKey(other) === listKey(piece))) out.push(piece);
  return out;
}

/** Sort orders rewritten 10, 20, 30… in the order given (R-DAT-98). */
export function renumber<T extends ListItem>(values: readonly T[]): T[] {
  return values.map((item, index) => ({ ...item, sort: (index + 1) * 10 }));
}

/** The checks of a whole edited list, before anything is written (R-CFG-15). */
export function validateList(listLabel: string, values: readonly ListItem[]): Refusal | null {
  // `variant`: the same code as a value typed blank, which is worded for the one typing it.
  const fail = (code: string, problem: string, params: Record<string, unknown> = {}): Refusal =>
    refusal(code, `${listLabel}: ${problem}`, { list: listLabel, variant: 'check', ...params });
  if (values.length === 0) return fail('LIST_EMPTY', 'a list needs at least one value.');
  const seen = new Map<string, string>();
  for (const item of values) {
    const key = listKey(item.value);
    if (key.length === 0) return fail('LIST_VALUE_BLANK', 'a value cannot be blank.');
    const twin = seen.get(key);
    if (twin !== undefined) return fail('LIST_VALUE_TWICE', `'${twin}' and '${item.value}' are the same value.`, { first: twin, second: item.value });
    seen.set(key, item.value);
  }
  if (!values.some(isActive)) {
    return fail('LIST_NONE_ACTIVE', 'at least one value must stay active, or the forms would have nothing to offer.');
  }
  return null;
}

// --------------------------------------------------------------------------
// Semantic roles
// --------------------------------------------------------------------------

function hasRoleIn(item: ListItem, role: SemanticRole): boolean {
  return (item.roles ?? []).includes(role);
}

/**
 * True when the value of the list carries the role. A rule tests a role,
 * never a literal value: `hasRole(statuses, status, 'closed')`.
 */
export function hasRole(values: readonly ListItem[], value: unknown, role: SemanticRole): boolean {
  const item = matchValue(value, values);
  return item !== undefined && hasRoleIn(item, role);
}

/** The values that carry the role, in order. */
export function valuesWithRole<T extends ListItem>(values: readonly T[], role: SemanticRole): T[] {
  return sortValues(values).filter((item) => hasRoleIn(item, role));
}

/** The default value of a list: the active one with the `default` role, else the first selectable one. */
export function defaultValue(values: readonly ListItem[]): string | undefined {
  const selectable = selectableValues(values);
  return (selectable.find((item) => hasRoleIn(item, 'default')) ?? selectable[0])?.value;
}
