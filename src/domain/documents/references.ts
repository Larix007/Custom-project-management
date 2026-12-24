// The rules of a document that has a type (R-IMP-55..59), ported from the
// Tracker's Doc_Rules: one parent exactly, a type of the right level, the
// approval date, the catalogue of the types. A problem is a code and its
// parameters; the application turns it into a refusal the pack words.
import type { IsoDate } from '../util/dates';
import { clean, isBlank, sameText } from '../util/text';
import type { ScopeDef } from './options';
import { segmentRefusal } from './paths';

export interface Problem {
  code: string;
  params?: Record<string, unknown>;
}

/** R-IMP-55, R-IMP-56: a type, a number, and exactly one parent. */
export function referenceProblem(typeCode: unknown, number: unknown, parents: readonly unknown[], exactlyOne = true): Problem | null {
  if (isBlank(typeCode)) return { code: 'DOC_TYPE_REQUIRED' };
  if (isBlank(number)) return { code: 'DOC_NUMBER_REQUIRED' };
  const filled = parents.filter((parent) => !isBlank(parent)).length;
  if (filled === 0) return { code: 'DOC_PARENT_REQUIRED' };
  if (exactlyOne && filled > 1) return { code: 'DOC_PARENT_BOTH' };
  return null;
}

/** The stored code of a scope, typed as its code or as the word shown ("PN Level" = TRANSITION). */
export function scopeFromLabel(raw: unknown, scopes: readonly ScopeDef[]): string {
  const shown = scopes.find((scope) => scope.label !== undefined && sameText(scope.label, raw));
  return shown ? shown.code : clean(raw).toUpperCase();
}

export function resolveScope(raw: unknown, scopes: readonly ScopeDef[]): string | null {
  const code = scopeFromLabel(raw, scopes);
  return scopes.some((scope) => scope.code === code) ? code : null;
}

/** The word shown for a scope: its label, else the value as stored. */
export function scopeLabel(scope: unknown, scopes: readonly ScopeDef[]): string {
  const found = scopes.find((item) => sameText(item.code, scope));
  return found?.label ?? clean(scope);
}

const acceptedScopes = (scopes: readonly ScopeDef[]): string => scopes.map((scope) => scope.label ?? scope.code).join(', ');

export interface TypeFacts {
  found: boolean;
  code: unknown;
  name: unknown;
  scope: unknown;
  active: boolean;
}

/**
 * R-IMP-55, R-IMP-56: the type exists, is active for a NEW document, and its level is the one
 * of the parent. `filledScopes`: the scopes of the parents the document names.
 */
export function referenceTypeProblem(type: TypeFacts, isNew: boolean, scopes: readonly ScopeDef[], filledScopes: readonly string[]): Problem | null {
  if (!type.found) return { code: 'DOC_TYPE_UNKNOWN', params: { code: clean(type.code) } };
  if (isNew && !type.active) return { code: 'DOC_TYPE_INACTIVE', params: { name: clean(type.name) } };
  const scope = resolveScope(type.scope, scopes);
  if (scope === null) return { code: 'DOC_SCOPE_UNKNOWN', params: { scope: clean(type.scope), accepted: acceptedScopes(scopes) } };
  if (filledScopes.length !== 1 || filledScopes[0] !== scope) {
    return { code: 'DOC_SCOPE_MISMATCH', params: { name: clean(type.name), variant: scope, level: scopeLabel(scope, scopes) } };
  }
  return null;
}

/** R-IMP-57: a document that becomes approved without a date gets today; an approved one keeps its blank. */
export function approvedOnOnSave(previousStatus: unknown, status: unknown, approvedOn: unknown, today: IsoDate, approved = 'APPROVED'): unknown {
  if (clean(previousStatus).toUpperCase() === approved) return approvedOn;
  return approvedOnDefault(status, approvedOn, today, approved);
}

export function approvedOnDefault(status: unknown, approvedOn: unknown, today: IsoDate, approved = 'APPROVED'): unknown {
  return clean(status).toUpperCase() === approved && isBlank(approvedOn) ? today : approvedOn;
}

/** "Form 5012 (5012)": the name of a type with its form number. */
export function typeDisplayLabel(name: unknown, form: unknown): string {
  return isBlank(form) ? clean(name) : `${clean(name)} (${clean(form)})`;
}

/** R-IMP-58: the code of a type is upper case; it names the folder of its documents. */
export function normalizeTypeCode(raw: unknown): string {
  return clean(raw).toUpperCase();
}

/** R-IMP-58: a code that can name a folder, not taken, a name, a known scope. */
export function typeDefinitionProblem(code: unknown, name: unknown, scope: unknown, codeTaken: boolean, scopes: readonly ScopeDef[]): Problem | null {
  if (isBlank(code)) return { code: 'DOC_TYPE_CODE_REQUIRED' };
  const refusal = segmentRefusal(normalizeTypeCode(code));
  if (refusal.length > 0) return { code: 'DOC_TYPE_CODE_FOLDER', params: { refusal } };
  if (codeTaken) return { code: 'DOC_TYPE_CODE_TAKEN', params: { code: normalizeTypeCode(code) } };
  if (isBlank(name)) return { code: 'DOC_TYPE_NAME_REQUIRED' };
  if (scopes.length > 0 && resolveScope(scope, scopes) === null) {
    return { code: 'DOC_SCOPE_UNKNOWN', params: { scope: clean(scope), accepted: acceptedScopes(scopes) } };
  }
  return null;
}
