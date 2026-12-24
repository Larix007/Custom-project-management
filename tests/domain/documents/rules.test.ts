// Port of tracker-v2 Tst_Documents (TestQuoteState, TestQuoteProblems, TestQuoteLabel, TestDesignation,
// TestReferences, TestReferenceTypes, TestCatalogue): the same inputs, the same expected values,
// the messages worded by the Tracker pack (else by the engine, in English).
import { describe, expect, it } from 'vitest';
import { DOCUMENT_TEXTS } from '../../../src/application/documents/texts';
import { segmentRefusal } from '../../../src/domain/documents/paths';
import {
  DESIGNATION_LABEL, QUOTE_STATE_LABEL, compareReceipt, designationDetail, designationDifferences, designationStatus, isQuoteForSupplier, quoteLabelOf,
  quoteProblems, quoteStateOf,
} from '../../../src/domain/documents/quotes';
import {
  approvedOnDefault, approvedOnOnSave, normalizeTypeCode, referenceProblem, referenceTypeProblem, resolveScope, scopeFromLabel, scopeLabel,
  typeDefinitionProblem, typeDisplayLabel, type Problem,
} from '../../../src/domain/documents/references';
import { fillTemplate, parseBool } from '../../../src/domain/util/text';
import { documentsFeature } from '../../../src/packs/tracker/features/documents';
import { documentLabels } from '../../../src/packs/tracker/features/documents-messages';

const SCOPES = documentsFeature.types!.scopes;
const CURRENCIES = ['USD', 'CAD', 'EUR'];

/** The message of a problem as the Tracker pack words it. */
function text(problem: Problem | null | undefined): string {
  if (!problem) return '';
  const params = problem.params ?? {};
  const keys = [`refusal.${problem.code}.${String(params.variant ?? '')}`, `refusal.${problem.code}`];
  const template = keys.map((key) => documentLabels[key] ?? DOCUMENT_TEXTS.en[key]).find((found) => found !== undefined);
  return fillTemplate(template ?? problem.code, params);
}
const quote = (input: Parameters<typeof quoteProblems>[0]) => quoteProblems(input, CURRENCIES);
const names = (fields: string[]): string[] => fields.map((field) => ({ unit: 'Unit Cost', nre: 'NRE', currency: 'Currency' })[field]!);

describe('quotes (Doc_Rules)', () => {
  it('R-IMP-65 C-IMP-39: the state of a quote is computed against today: No expiry, Valid on its expiry day, Expired after', () => {
    const today = '2026-11-07';
    expect(QUOTE_STATE_LABEL[quoteStateOf(null, today)]).toBe('No expiry');
    expect(QUOTE_STATE_LABEL[quoteStateOf('not a date', today)]).toBe('No expiry');
    expect(QUOTE_STATE_LABEL[quoteStateOf(today, today)]).toBe('Valid');
    expect(QUOTE_STATE_LABEL[quoteStateOf('2026-11-06', today)]).toBe('Expired');
    expect(QUOTE_STATE_LABEL[quoteStateOf('2026-12-31', today)]).toBe('Valid');
  });

  it('R-IMP-64 C-IMP-38: a quote needs one piece of information; dates, amounts and currency are checked', () => {
    expect(text(quote({ currency: 'USD' }).problems[0])).toContain('at least one piece of information');
    const draft = quote({ number: 'Q-1' });
    expect(draft.problems).toEqual([]);
    expect(draft.unit).toBeUndefined();
    expect(text(quote({ supplier: 'S1', receivedOn: '2026-05-02', expiresOn: '2026-05-01', currency: 'USD' }).problems[0])).toContain('is before Received On');
    const amounts = quote({ supplier: 'S1', unit: '12,5', nre: 'x', currency: 'USD' });
    expect(amounts.unit).toBe(12.5);
    expect(amounts.problems.map(text).join('\n')).toContain('NRE must be a number');
    expect(quote({ supplier: 'S1', unit: '-3', currency: 'USD' }).problems.map(text).join('\n')).toContain('cannot be negative');
    expect(quote({ supplier: 'S1', currency: 'XQZ' }).problems.map(text).join('\n')).toContain("Unknown currency 'XQZ'");
    expect(quote({ supplier: 'S1', receivedOn: '32/13/2026', currency: 'CAD' }).problems.map(text).join('\n')).toContain('Received On is not a date');
  });

  it('R-IMP-65: quotes are listed by date of receipt, the undated ones last in their own order (Doc_Quotes.SortedByReceipt)', () => {
    const quotes = [{ id: 'a', on: null }, { id: 'b', on: '2026-03-02' }, { id: 'c', on: '' }, { id: 'd', on: '2026-01-15' }, { id: 'e', on: '2026-03-02' }];
    expect(quotes.slice().sort((x, y) => compareReceipt(x.on, y.on)).map((quote) => quote.id)).toEqual(['d', 'b', 'e', 'a', 'c']);
  });

  it('R-IMP-65: the label of a quote: its number, else supplier and receipt, else its creation day, never empty', () => {
    expect(quoteLabelOf('Q-77', 'S1', null, null)).toBe('Q-77');
    expect(quoteLabelOf('', 'S1', '2026-05-02', null)).toBe('S1 2026-05-02');
    expect(quoteLabelOf('', '', null, '2026-01-03T12:00:00')).toBe('Quote 2026-01-03');
    expect(quoteLabelOf('', '', null, null)).toBe('Quote');
  });

  it('R-IMP-68 C-IMP-39: what a line no longer shares with its designated quote, to half a cent, and the status shown', () => {
    expect(designationDifferences({ unit: 10, nre: 500, currency: 'USD' }, { unit: 10.004, nre: 500, currency: 'usd' })).toEqual([]);
    expect(names(designationDifferences({ unit: 10, nre: 500, currency: 'USD' }, { unit: 11, nre: null, currency: 'CAD' })).join(', ')).toBe('Unit Cost, NRE, Currency');
    expect(designationDifferences({ unit: null, nre: null, currency: 'CAD' }, { unit: 11, nre: 3, currency: 'USD' })).toEqual([]);
    const label = (status: ReturnType<typeof designationStatus>): string => (status === '' ? '' : DESIGNATION_LABEL[status]);
    expect(label(designationStatus('', false, 'valid', []))).toBe('');
    expect(label(designationStatus('q1', false, 'valid', []))).toBe('Missing');
    expect(label(designationStatus('q1', true, 'valid', []))).toBe('Valid');
    expect(label(designationStatus('q1', true, 'valid', ['nre']))).toBe('Changed');
    expect(label(designationStatus('q1', true, 'expired', ['nre']))).toBe('Expired, changed');
    expect(designationDetail('q1', true, 'valid', '2026-12-31', ['NRE'])).toBe('Valid until 2026-12-31 - NRE differs from the quote');
    expect(designationDetail('q1', true, 'noExpiry', null, ['Unit Cost', 'NRE'])).toBe('No expiry date - Unit Cost, NRE differ from the quote');
    expect(isQuoteForSupplier(' s1 ', 'S1')).toBe(true);
    expect(isQuoteForSupplier('S1', '')).toBe(false);
  });
});

describe('document references and their types (Doc_Rules)', () => {
  const erf = { found: true, code: 'ERF', name: 'Export Review Form', scope: 'PROJECT', active: true };

  it('R-IMP-55 R-IMP-56: a reference needs a type, a number and exactly one parent', () => {
    expect(text(referenceProblem('', '1', ['p', '']))).toBe('The document type is required.');
    expect(text(referenceProblem('ERF', ' ', ['p', '']))).toBe('The document number is required.');
    expect(text(referenceProblem('ERF', '1', ['', '']))).toContain('attached to a project or');
    expect(text(referenceProblem('ERF', '1', ['p', 't']))).toContain('both');
    expect(referenceProblem('ERF', '1', ['p', ''])).toBeNull();
  });

  it('R-IMP-56 C-IMP-32: the type exists, is active for a new document and has the level of the parent', () => {
    expect(text(referenceTypeProblem({ found: false, code: 'XX', name: '', scope: '', active: true }, true, SCOPES, ['PROJECT']))).toContain("Unknown document type 'XX'");
    expect(text(referenceTypeProblem({ ...erf, active: false }, true, SCOPES, ['PROJECT']))).toContain('is inactive');
    expect(referenceTypeProblem({ ...erf, active: false }, false, SCOPES, ['PROJECT'])).toBeNull();
    expect(text(referenceTypeProblem(erf, true, SCOPES, ['TRANSITION']))).toContain('project-level');
    expect(text(referenceTypeProblem({ found: true, code: 'QN', name: 'QN / RFA', scope: 'TRANSITION', active: true }, true, SCOPES, ['PROJECT']))).toContain('PN Level document');
    // A type whose Is Active is empty is inactive.
    expect(parseBool(null, false)).toBe(false);
    expect(parseBool('', false)).toBe(false);
  });

  it('R-IMP-57 C-IMP-31: a reference that becomes approved gets the date of the day; one already approved keeps its date, even blank', () => {
    expect(approvedOnDefault('APPROVED', null, '2026-11-07')).toBe('2026-11-07');
    expect(approvedOnDefault('APPROVED', '2026-01-02', '2026-11-07')).toBe('2026-01-02');
    expect(approvedOnDefault('DRAFT', null, '2026-11-07') ?? null).toBeNull();
    expect(approvedOnOnSave('APPROVED', 'APPROVED', null, '2026-11-07') ?? null).toBeNull();
    expect(approvedOnOnSave('DRAFT', 'APPROVED', null, '2026-11-07')).toBe('2026-11-07');
  });

  it('R-IMP-58 C-IMP-32: the scope of a type is PROJECT or TRANSITION, shown and typed as "PN Level"', () => {
    expect(resolveScope(' transition ', SCOPES)).toBe('TRANSITION');
    expect(resolveScope('', SCOPES)).toBeNull();
    expect(resolveScope(' pn level ', SCOPES)).toBe('TRANSITION');
    expect(scopeLabel('TRANSITION', SCOPES)).toBe('PN Level');
    expect(scopeLabel(' transition ', SCOPES)).toBe('PN Level');
    expect(scopeLabel('PROJECT', SCOPES)).toBe('PROJECT');
    expect(scopeFromLabel('PN Level', SCOPES)).toBe('TRANSITION');
    expect(scopeFromLabel('TRANSITION', SCOPES)).toBe('TRANSITION');
    expect(scopeFromLabel(' project ', SCOPES)).toBe('PROJECT');
    expect(text(typeDefinitionProblem('X', 'N', 'BOTH', false, SCOPES))).toContain('PROJECT, PN Level');
    expect(text(typeDefinitionProblem('X', 'N', 'BOTH', false, SCOPES))).toContain('Unknown document scope');
  });

  it('R-IMP-58: a type code names a folder and is unique; a name is required; the label shows the form number', () => {
    expect(typeDisplayLabel('Form 5012', '5012')).toBe('Form 5012 (5012)');
    expect(typeDisplayLabel('CRAM', '')).toBe('CRAM');
    expect(typeDefinitionProblem('new_type', 'New', 'PROJECT', false, SCOPES)).toBeNull();
    expect(text(typeDefinitionProblem('A/B', 'New', 'PROJECT', false, SCOPES))).toContain('folder');
    expect(text(typeDefinitionProblem('ERF', 'New', 'PROJECT', true, SCOPES))).toContain('already exists');
    expect(text(typeDefinitionProblem('X', '', 'PROJECT', false, SCOPES))).toContain('name is required');
    expect(normalizeTypeCode(' form_5012 ')).toBe('FORM_5012');
  });

  it('R-IMP-58 C-IMP-30 F-IMP-20: the delivered catalogue holds 28 types with unique codes that name folders, RFA apart from QN', () => {
    const defaults = documentsFeature.types!.defaults;
    const codes = new Set(defaults.map((type) => type.code));
    expect(codes.size).toBe(28);
    expect(defaults).toHaveLength(28);
    expect(codes.has('RFA')).toBe(true);
    expect(codes.has('QN')).toBe(true);
    expect(defaults.filter((type) => resolveScope(type.scope, SCOPES) === null || segmentRefusal(type.code) !== '')).toEqual([]);
  });
});
