// Comparison and validation of stored values.
import type { FieldDef } from '../model/schema';
import { isIsoDate, isMonthKey } from '../util/dates';

/** True for an absent value, a blank text or an empty array (a stored "nothing"). */
export function isEmptyValue(v: unknown): boolean {
  if (v === null || v === undefined) return true;
  if (typeof v === 'string') return v.trim().length === 0;
  if (Array.isArray(v)) return v.length === 0;
  return false;
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, i) => deepEqual(item, b[i]));
  }
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = Object.keys(left);
  if (keys.length !== Object.keys(right).length) return false;
  return keys.every((key) => Object.prototype.hasOwnProperty.call(right, key) && deepEqual(left[key], right[key]));
}

/**
 * Two stored values are the same when both are empty, or equal by value:
 * numbers by value, texts exactly, lists and objects member by member (R-APP-21).
 */
export function sameValue(a: unknown, b: unknown): boolean {
  if (isEmptyValue(a) || isEmptyValue(b)) return isEmptyValue(a) && isEmptyValue(b);
  return deepEqual(a, b);
}

function isStringArray(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((item) => typeof item === 'string');
}

/**
 * "" when the value fits the kind of the field, else what is wrong. An empty
 * value always fits: `required` is another rule; null is not 0 for amounts.
 */
export function kindProblem(field: FieldDef, value: unknown): string {
  if (value === null || value === undefined) return '';
  switch (field.kind) {
    case 'text': case 'longtext': case 'code': case 'list': case 'ref': case 'color': case 'timestamp': case 'user':
      return typeof value === 'string' ? '' : 'a text is expected';
    case 'integer':
      return typeof value === 'number' && Number.isSafeInteger(value) ? rangeProblem(field, value) : 'a whole number is expected';
    case 'money':
      return typeof value === 'number' && Number.isSafeInteger(value)
        ? rangeProblem(field, value)
        : 'an amount in whole cents is expected';
    case 'number': case 'percent':
      return typeof value === 'number' && Number.isFinite(value) ? rangeProblem(field, value) : 'a number is expected';
    case 'date':
      return value === '' || isIsoDate(value) ? '' : 'a date written yyyy-mm-dd is expected';
    case 'month':
      return value === '' || isMonthKey(value) ? '' : 'a month written yyyy-mm is expected';
    case 'bool':
      return typeof value === 'boolean' ? '' : 'true or false is expected';
    case 'multilist': case 'multiref':
      return isStringArray(value) ? '' : 'a list of texts is expected';
    case 'json':
      return '';
  }
}

function rangeProblem(field: FieldDef, value: number): string {
  if (field.min !== undefined && value < field.min) return `the value cannot be below ${field.min}`;
  if (field.max !== undefined && value > field.max) return `the value cannot be above ${field.max}`;
  return '';
}
