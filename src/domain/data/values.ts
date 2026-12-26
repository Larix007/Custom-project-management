// Comparison and validation of stored values.
import type { FieldDef } from '../model/schema';
import { isIsoDate, isMonthKey } from '../util/dates';
import { textOf } from '../util/text';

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

/** What is wrong with a value, by code; the English wording below, the interface words it in its language ("problem.<code>"). */
type ProblemCode = 'text' | 'integer' | 'cents' | 'number' | 'date' | 'month' | 'bool' | 'texts' | 'belowMin' | 'aboveMax';
interface ValueProblem { code: ProblemCode; limit?: number }

const PROBLEM_TEXTS: Record<ProblemCode, string> = {
  text: 'a text is expected', integer: 'a whole number is expected', cents: 'an amount in whole cents is expected', number: 'a number is expected',
  date: 'a date written yyyy-mm-dd is expected', month: 'a month written yyyy-mm is expected', bool: 'true or false is expected',
  texts: 'a list of texts is expected', belowMin: 'the value cannot be below {limit}', aboveMax: 'the value cannot be above {limit}',
};

function valueProblem(field: FieldDef, value: unknown): ValueProblem | null {
  if (value === null || value === undefined) return null;
  const no = (code: ProblemCode): ValueProblem => ({ code });
  switch (field.kind) {
    case 'text': case 'longtext': case 'code': case 'list': case 'ref': case 'color': case 'timestamp': case 'user':
      return typeof value === 'string' ? null : no('text');
    case 'integer':
      return typeof value === 'number' && Number.isSafeInteger(value) ? rangeProblem(field, value) : no('integer');
    case 'money':
      return typeof value === 'number' && Number.isSafeInteger(value) ? rangeProblem(field, value) : no('cents');
    case 'number': case 'percent':
      return typeof value === 'number' && Number.isFinite(value) ? rangeProblem(field, value) : no('number');
    case 'date':
      return value === '' || isIsoDate(value) ? null : no('date');
    case 'month':
      return value === '' || isMonthKey(value) ? null : no('month');
    case 'bool':
      return typeof value === 'boolean' ? null : no('bool');
    case 'multilist': case 'multiref':
      return isStringArray(value) ? null : no('texts');
    case 'json':
      return null;
  }
}

function rangeProblem(field: FieldDef, value: number): ValueProblem | null {
  if (field.min !== undefined && value < field.min) return { code: 'belowMin', limit: field.min };
  if (field.max !== undefined && value > field.max) return { code: 'aboveMax', limit: field.max };
  return null;
}

const problemText = (problem: ValueProblem): string => PROBLEM_TEXTS[problem.code].replace('{limit}', String(problem.limit ?? ''));

/**
 * "" when the value fits the kind of the field, else what is wrong. An empty
 * value always fits: `required` is another rule; null is not 0 for amounts.
 */
export function kindProblem(field: FieldDef, value: unknown): string {
  const problem = valueProblem(field, value);
  return problem ? problemText(problem) : '';
}

/**
 * The same verdict as the parameters of a refusal: the English text (`problem`), and its key with
 * what it counts (`problemKey`, `limit`, the `value` refused) so that an interface in another language words it itself.
 */
export function kindProblemParams(field: FieldDef, value: unknown): { problem: string; problemKey: string; value: string; limit?: number } | null {
  const problem = valueProblem(field, value);
  return problem ? { problem: problemText(problem), problemKey: `problem.${problem.code}`, value: textOf(value), ...(problem.limit === undefined ? {} : { limit: problem.limit }) } : null;
}
