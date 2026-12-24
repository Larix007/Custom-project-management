// Evaluation of the serialisable conditions of the schema (filters, partial
// uniqueness, derived rows).
import type { Condition, Normalize } from '../model/schema';
import { isBlank, normalizeWith } from './text';

function comparable(v: unknown, mode: Normalize): string | number | boolean {
  if (typeof v === 'number' || typeof v === 'boolean') return v;
  return normalizeWith(v, mode);
}

function order(a: unknown, b: unknown, mode: Normalize): number | null {
  if (isBlank(a) || isBlank(b)) return null;
  const left = comparable(a, mode);
  const right = comparable(b, mode);
  if (typeof left !== typeof right) return null;
  return left < right ? -1 : left > right ? 1 : 0;
}

function equal(a: unknown, b: unknown, mode: Normalize): boolean {
  if (isBlank(a) || isBlank(b)) return isBlank(a) && isBlank(b);
  return comparable(a, mode) === comparable(b, mode);
}

/** True when the record satisfies one condition. */
export function testCondition(rec: Record<string, unknown>, condition: Condition): boolean {
  const value = rec[condition.field];
  const mode = condition.normalize ?? 'text';
  switch (condition.op) {
    case 'empty': return isBlank(value);
    case 'notEmpty': return !isBlank(value);
    case 'eq': return equal(value, condition.value, mode);
    case 'ne': return !equal(value, condition.value, mode);
    case 'in':
      return Array.isArray(condition.value) && condition.value.some((item) => equal(value, item, mode));
    case 'notIn':
      return !(Array.isArray(condition.value) && condition.value.some((item) => equal(value, item, mode)));
    case 'gt': { const o = order(value, condition.value, mode); return o !== null && o > 0; }
    case 'gte': { const o = order(value, condition.value, mode); return o !== null && o >= 0; }
    case 'lt': { const o = order(value, condition.value, mode); return o !== null && o < 0; }
    case 'lte': { const o = order(value, condition.value, mode); return o !== null && o <= 0; }
  }
}

/** True when the record satisfies every condition (an empty list is always satisfied). */
export function matches(rec: Record<string, unknown>, conditions: readonly Condition[] | undefined): boolean {
  if (!conditions) return true;
  return conditions.every((condition) => testCondition(rec, condition));
}
