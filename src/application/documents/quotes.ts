// The quotes as the screens read them (R-IMP-65..68): their state on the day,
// their label, the suppliers a quote is offered, the lines that designate a
// quote and what they no longer share with it — and the catalogue of the
// types of documents put back as delivered (R-IMP-58).
import { holderOf, type HolderDef, type QuoteRules } from '../../domain/documents/options';
import {
  designationDetail, designationDifferences, designationStatus, quoteLabelOf, quoteStateOf, type DesignationField, type DesignationStatus,
  type QuoteState,
} from '../../domain/documents/quotes';
import { ok, refused, type Rec, type Result } from '../../domain/model/records';
import { today } from '../../domain/util/dates';
import { fromCents } from '../../domain/util/money';
import { clean, sameText } from '../../domain/util/text';
import { documentOptions, say, type DocumentServices } from './context';
import { lineLabel } from './rules';

const amount = (value: unknown): number | undefined => (typeof value === 'number' ? fromCents(value) : undefined);

function quoteHolder(services: DocumentServices, entity?: string): (HolderDef & { quote: QuoteRules }) | undefined {
  const options = documentOptions(services);
  const holder = entity ? holderOf(options, entity) : options?.holders.find((item) => item.quote);
  return holder?.quote ? (holder as HolderDef & { quote: QuoteRules }) : undefined;
}

/** R-IMP-65: the state of a quote today; undefined for a record that is not a quote. */
export function quoteState(services: DocumentServices, entity: string, rec: Rec): QuoteState | undefined {
  const holder = quoteHolder(services, entity);
  return holder ? quoteStateOf(rec[holder.quote.expiresOnField], today(services.clock)) : undefined;
}

export const quoteStateText = (services: DocumentServices, state: QuoteState): string => say(services.i18n, `documents.quote.state.${state}`);

export function quoteLabel(services: DocumentServices, entity: string, rec: Rec): string {
  const holder = quoteHolder(services, entity);
  if (!holder) return rec.id;
  const rules = holder.quote;
  const supplier = rules.supplierField && rules.suppliers ? services.store.table(rules.suppliers.entity).get(clean(rec[rules.supplierField])) : undefined;
  const number = supplier && rules.suppliers ? supplier[rules.suppliers.numberField] : rules.supplierNumberField ? rec[rules.supplierNumberField] : '';
  return quoteLabelOf(rec[rules.numberField], number, rec[rules.receivedOnField], rec.createdOn, say(services.i18n, 'documents.quote.word'));
}

export interface SupplierChoice {
  id: string;
  label: string;
}

/**
 * R-IMP-66: "(none)", the active suppliers, and the quote's own supplier whatever its status —
 * marked inactive, or named alone when it has left the list.
 */
export function supplierChoices(services: DocumentServices, entity: string, keptId = ''): SupplierChoice[] {
  const suppliers = quoteHolder(services, entity)?.quote.suppliers;
  const choices: SupplierChoice[] = [{ id: '', label: say(services.i18n, 'documents.supplier.none') }];
  if (!suppliers) return choices;
  let keptListed = false;
  for (const rec of services.store.table(suppliers.entity).all()) {
    if (services.store.isHidden(suppliers.entity, rec.id)) continue;
    const number = clean(rec[suppliers.numberField]);
    if (number.length === 0) continue;
    const active = suppliers.statusField ? sameText(rec[suppliers.statusField], suppliers.activeStatus ?? 'Active') : true;
    const kept = rec.id === keptId;
    if (!active && !kept) continue;
    const label = `${number} - ${clean(rec[suppliers.nameField])}`;
    choices.push({ id: rec.id, label: active ? label : say(services.i18n, 'documents.supplier.inactive', { label }) });
    keptListed ||= kept;
  }
  if (keptId.length > 0 && !keptListed) choices.push({ id: keptId, label: say(services.i18n, 'documents.supplier.unlisted', { number: keptId }) });
  return choices;
}

export interface Designation {
  status: DesignationStatus;
  statusText: string;
  detail: string;
  differences: DesignationField[];
  quoteId: string;
}

/** R-IMP-68: what a line says of the quote it designates; undefined for a record that designates none by nature. */
export function designationOf(services: DocumentServices, entity: string, line: Rec): Designation | undefined {
  const holder = documentOptions(services)?.holders.find((item) => item.quote?.designation?.entity === entity);
  const rules = holder?.quote;
  const designation = rules?.designation;
  if (!holder || !rules || !designation) return undefined;
  const quoteId = clean(line[designation.quoteField]);
  const quote = quoteId ? services.store.table(holder.entity).get(quoteId) : undefined;
  const state = quote ? quoteStateOf(quote[rules.expiresOnField], today(services.clock)) : 'noExpiry';
  const differences = quote ? designationDifferences(
    { unit: amount(quote[rules.unitField]), nre: amount(quote[rules.nreField]), currency: rules.currencyField ? quote[rules.currencyField] : '' },
    { unit: amount(line[designation.unitField]), nre: amount(line[designation.nreField]), currency: designation.currencyField ? line[designation.currencyField] : '' },
    designation.tolerance, rules.defaultCurrency,
  ) : [];
  const status = designationStatus(quoteId, quote !== undefined, state, differences);
  const lineDef = services.store.entityDef(entity);
  const fieldOf: Record<DesignationField, string | undefined> = { unit: designation.unitField, nre: designation.nreField, currency: designation.currencyField };
  const names = differences.map((key) => lineDef?.fields.find((field) => field.key === fieldOf[key])?.label ?? key);
  const texts = Object.fromEntries((['missing', 'valid', 'expired', 'noExpiry', 'differs', 'differ'] as const).map((key) => [key, say(services.i18n, `documents.detail.${key}`)]));
  return {
    status, differences, quoteId,
    statusText: status === '' ? '' : say(services.i18n, status === 'valid' || status === 'expired' || status === 'noExpiry' ? `documents.quote.state.${status}` : `documents.designation.${status}`),
    detail: designationDetail(quoteId, quote !== undefined, state, quote?.[rules.expiresOnField], names, texts as never),
  };
}

/** R-IMP-67: the lines that designate a quote, as the refusal of its deletion names them. */
export function designatingLines(services: DocumentServices, entity: string, quoteId: string): string[] {
  const designation = quoteHolder(services, entity)?.quote.designation;
  if (!designation) return [];
  return services.store.table(designation.entity).find(designation.quoteField, quoteId)
    .filter((line) => !services.store.isHidden(designation.entity, line.id))
    .map((line) => lineLabel(services, services.store, designation.entity, line));
}

/** R-IMP-58: "Restore Default Document Types" adds the delivered types whose code is absent; those present are unchanged. */
export function restoreDefaultTypes(services: DocumentServices): Result<{ added: number; text: string }> {
  const catalogue = documentOptions(services)?.types;
  if (!catalogue) return refused({ code: 'DOC_NO_CATALOGUE', message: 'This workspace has no catalogue of document types.' });
  const table = services.store.table(catalogue.entity);
  const missing = catalogue.defaults.filter((type) => !table.get(type.code));
  const done = (added: number): Result<{ added: number; text: string }> => ok({ added, text: say(services.i18n, 'documents.types.restored', { count: added }) });
  if (missing.length === 0) return done(0);
  const written = services.store.tryTx({ label: say(services.i18n, 'documents.gesture.restoreTypes'), command: 'documents.restoreTypes' }, (w) => {
    for (const type of missing) {
      w.insert(catalogue.entity, {
        id: type.code, [catalogue.nameField]: type.name,
        ...(catalogue.formField && type.form ? { [catalogue.formField]: type.form } : {}),
        ...(catalogue.scopeField && type.scope ? { [catalogue.scopeField]: type.scope } : {}),
        ...(catalogue.phaseField && type.phase ? { [catalogue.phaseField]: type.phase } : {}),
        ...(catalogue.sortField && type.sort !== undefined ? { [catalogue.sortField]: type.sort } : {}),
        ...(catalogue.activeField ? { [catalogue.activeField]: true } : {}),
      });
    }
  });
  return written.ok ? done(missing.length) : written;
}
