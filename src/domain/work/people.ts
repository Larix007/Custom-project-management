// Roles and the people who hold them (port of Dom_Roles and of the role rules
// of Dom_Rules): the scope of a role, the level of an assignment, the primary
// holder of a role on a line, the people themselves.
import type { Refusal } from '../model/records';
import { clean, normalizeCode } from '../util/text';
import { workRefusal } from './messages';

const PLACES_NAMED = 5;

/** R-SCH-11: a scope as stored: empty reads `anyScope`; null when it is no known scope. */
export function resolveScope(value: unknown, levels: readonly string[], anyScope: string): string | null {
  const scope = normalizeCode(value);
  if (scope === '') return anyScope;
  return scope === normalizeCode(anyScope) ? anyScope : levels.find((level) => normalizeCode(level) === scope) ?? null;
}

/** R-SCH-11: a role accepts an assignment of a level when its scope is "any" or that level (an unknown scope accepts none). */
export function roleAccepts(scope: unknown, level: string, levels: readonly string[], anyScope: string): boolean {
  const resolved = resolveScope(scope, levels, anyScope);
  return resolved !== null && (resolved === anyScope || resolved === level);
}

/** R-SCH-47: an assignment loses its role when the stored scope accepted its level and the wanted one does not. */
export function scopeLoses(stored: unknown, wanted: unknown, level: string, levels: readonly string[], anyScope: string): boolean {
  return roleAccepts(stored, level, levels, anyScope) && !roleAccepts(wanted, level, levels, anyScope);
}

/** R-SCH-47: a place where a role is held: "P1 / 0123", "P1 (deleted)". */
export const placeText = (label: string, deleted: boolean): string => `${clean(label)}${deleted ? ' (deleted)' : ''}`;

export interface Place { label: string; deleted: boolean }

/** R-SCH-47: the refusal that names at most five places, the living ones first, then counts the others. */
export function scopeRefusal(role: string, scopeLabel: string, kind: string, places: readonly Place[], restoreHint = ''): Refusal | null {
  if (places.length === 0) return null;
  const ordered = [...places.filter((place) => !place.deleted), ...places.filter((place) => place.deleted)];
  const named = ordered.slice(0, PLACES_NAMED).map((place) => `- ${place.label}`);
  const unnamed = ordered.slice(PLACES_NAMED);
  if (unnamed.length > 0) {
    const deletedUnnamed = unnamed.filter((place) => place.deleted).length;
    named.push(`- and ${unnamed.length} more${deletedUnnamed > 0 ? ` (${deletedUnnamed} deleted)` : ''}`);
  }
  const anyDeleted = places.some((place) => place.deleted);
  return workRefusal('WORK_ROLE_SCOPE_IN_USE', {
    role, scope: scopeLabel, count: places.length, kind, places: named.join('\n'), deleted: anyDeleted ? restoreHint : '', anyDeleted,
  });
}

export interface Holding { id: string; primary: boolean }

/**
 * The primary holder of a role on a line once `written` is saved (Ref_Roles): ticking Primary
 * unticks the others; the first holder becomes primary by itself. Returns the primary flag of
 * every holding that must change.
 */
export function primaryAfterWrite(holdings: readonly Holding[], written: Holding): Map<string, boolean> {
  const out = new Map<string, boolean>();
  const others = holdings.filter((holding) => holding.id !== written.id);
  if (written.primary) {
    for (const other of others) if (other.primary) out.set(other.id, false);
  } else if (!others.some((other) => other.primary)) {
    out.set(written.id, true);
  }
  return out;
}

/** When the primary holder leaves a line, the first holder left there becomes primary. */
export function primaryAfterLeave(left: readonly Holding[]): string | null {
  if (left.length === 0 || left.some((holding) => holding.primary)) return null;
  return left[0]!.id;
}

/** R-SCH-12: a person has a first name or a last name; an e-mail is empty or holds an @. */
export function personProblem(firstName: unknown, lastName: unknown, email: unknown): Refusal | null {
  if (clean(firstName) === '' && clean(lastName) === '') return workRefusal('WORK_EMPLOYEE_NAME');
  if (clean(email) !== '' && !clean(email).includes('@')) return workRefusal('WORK_EMAIL', { email: clean(email), field: 'Email' });
  return null;
}

/** R-SCH-12: "Last, First", or the one of the two that is filled. */
export function personName(firstName: unknown, lastName: unknown): string {
  const first = clean(firstName);
  const last = clean(lastName);
  return first !== '' && last !== '' ? `${last}, ${first}` : last || first;
}
