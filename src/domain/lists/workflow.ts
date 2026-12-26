// The workflow of a value list (architecture § 8 bis D, "maximum
// configuration"): which value may follow which, where each value is in use,
// and what protects a role the engine reads. The transitions are stored with
// the list (`ListDef.options.transitions`, in the overrides of the
// workspace); the same rule serves the form, the grid, a paste and an import
// because the store applies it. Pure.
import type { Reader } from '../model/reading';
import type { Refusal } from '../model/records';
import type { EntityDef, ListDef } from '../model/schema';
import { listKey } from '../util/text';

/** By value (list key), the values it may become; a value without an entry may become any other. */
export type Transitions = Record<string, string[]>;

export function transitionsOf(def: Pick<ListDef, 'options'> | undefined): Transitions {
  const held = def?.options?.transitions;
  if (typeof held !== 'object' || held === null || Array.isArray(held)) return {};
  const result: Transitions = {};
  for (const [from, to] of Object.entries(held as Record<string, unknown>)) {
    if (Array.isArray(to)) result[listKey(from)] = to.map((value) => String(value));
  }
  return result;
}

/** The values `from` may become, or undefined when nothing restricts it. */
export function allowedAfter(transitions: Transitions, from: unknown): string[] | undefined {
  return transitions[listKey(from)];
}

/** Null when the value may change from `from` to `to`: a creation, no change and an unrestricted value always may. */
export function transitionProblem(def: ListDef, fieldLabel: string, from: unknown, to: unknown): Refusal | null {
  if (listKey(from).length === 0 || listKey(to).length === 0 || listKey(from) === listKey(to)) return null;
  const allowed = allowedAfter(transitionsOf(def), from);
  if (!allowed || allowed.some((value) => listKey(value) === listKey(to))) return null;
  const list = allowed.length > 0 ? allowed.join(', ') : '-';
  return {
    code: allowed.length > 0 ? 'LIST_TRANSITION' : 'LIST_TRANSITION_FINAL',
    message: allowed.length > 0
      ? `${fieldLabel}: '${String(from)}' cannot become '${String(to)}'. It may become: ${list}.`
      : `${fieldLabel}: '${String(from)}' is final, it cannot become '${String(to)}'.`,
    params: { field: fieldLabel, from: String(from), to: String(to), allowed: list },
  };
}

/** The options of a list with the transitions of one value set (`undefined`: unrestricted again). */
export function withTransitions(options: Record<string, unknown> | undefined, from: string, allowed: readonly string[] | undefined): Record<string, unknown> {
  const transitions: Transitions = { ...transitionsOf({ options }) };
  if (allowed === undefined) delete transitions[listKey(from)];
  else transitions[listKey(from)] = Array.from(new Set(allowed));
  const next: Record<string, unknown> = { ...options };
  if (Object.keys(transitions).length > 0) next.transitions = transitions;
  else delete next.transitions;
  return next;
}

/** What is wrong with transitions written for a list: a value that is not in it. */
export function transitionsProblem(def: ListDef, values: readonly { value: string }[], transitions: Transitions): Refusal | null {
  const known = new Set(values.map((item) => listKey(item.value)));
  for (const [from, allowed] of Object.entries(transitions)) {
    for (const value of [from, ...allowed]) {
      if (!known.has(listKey(value))) {
        return { code: 'LIST_TRANSITION_UNKNOWN', message: `${def.label}: '${value}' is not a value of the list.`, params: { list: def.label, value } };
      }
    }
  }
  return null;
}

/** How many living records hold each value of a list, by list key: what a change of the value touches. */
export function listUsage(reader: Reader, entities: readonly EntityDef[], listId: string): Map<string, number> {
  const usage = new Map<string, number>();
  for (const def of entities) {
    const fields = def.fields.filter((field) => (field.kind === 'list' || field.kind === 'multilist') && listKey(field.list) === listKey(listId));
    if (fields.length === 0) continue;
    for (const rec of reader.table(def.key).all()) {
      for (const field of fields) {
        const held = rec[field.key];
        if (held === null || held === undefined || held === '') continue;
        for (const value of Array.isArray(held) ? held : [held]) usage.set(listKey(value), (usage.get(listKey(value)) ?? 0) + 1);
      }
    }
  }
  return usage;
}

/**
 * A role the engine reads is never left without a value: the last active
 * value that carries a role the list was delivered with keeps it.
 */
export function roleChangeProblem(
  def: ListDef, values: readonly { value: string; active: boolean; roles: readonly string[] }[], value: string, nextRoles: readonly string[],
): Refusal | null {
  const delivered = new Set(def.values.flatMap((item) => item.roles ?? []));
  const current = values.find((item) => listKey(item.value) === listKey(value));
  if (!current) return null;
  for (const role of current.roles) {
    if (nextRoles.includes(role) || !delivered.has(role)) continue;
    const others = values.some((item) => item !== current && item.active && item.roles.includes(role));
    if (!others) {
      return {
        code: 'LIST_ROLE_LAST',
        message: `${def.label}: '${current.value}' is the last value with the role '${role}'. Give this role to another value first.`,
        params: { list: def.label, value: current.value, role },
      };
    }
  }
  return null;
}
