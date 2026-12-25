// What the windows of the work feature show that no field holds: the other
// suppliers of a role (F-SCH-26: the "Other Current" column of the PN Levels
// list) and, in the form of a sourcing line, the quotes of the supplier of
// the line only (R-SCH-120), each under its label.
import type { Rec } from '../../domain/model/records';
import { contextOf, type WorkServices } from './context';
import { quoteLabel, sourcingLines, supplierNumber } from './sourcing-rules';

const clean = (value: unknown): string => (value === null || value === undefined ? '' : String(value).trim());

/**
 * F-SCH-26 (Sch_Transitions.OtherCurrentSuppliers): the supplier numbers of the lines of a role after the first one,
 * in the order of the list, joined by ", "; a line without supplier is not named.
 */
export function otherSuppliers(services: WorkServices, lineId: string, role: string): string {
  const ctx = contextOf(services);
  const options = ctx?.options.sourcing;
  if (!ctx || !options) return '';
  const ofRole = sourcingLines(ctx.reader, options, lineId)
    .filter((rec) => !services.store.isHidden(options.entity, rec.id) && clean(rec[options.fields.role]).toUpperCase() === role.toUpperCase());
  return ofRole.slice(1).map((rec) => clean(rec[options.fields.supplier])).filter((id) => id !== '').map((id) => supplierNumber(ctx, id)).join(', ');
}

/** True when the entity holds the sourcing lines of the pack. */
export function isSourcingEntity(services: WorkServices, entity: string): boolean {
  return contextOf(services)?.options.sourcing?.entity === entity;
}

export interface QuoteChoice { value: string; label: string; held?: boolean }

/**
 * R-SCH-120, F-SCH-31: the quotes the form of a sourcing line offers: those of the supplier picked on the line (none
 * while no supplier is picked), each under its label; the quote the line holds stays, even when it is another one's.
 */
export function quoteChoices(services: WorkServices, entries: { supplier: unknown; line: unknown; held: unknown }): QuoteChoice[] | undefined {
  const ctx = contextOf(services);
  const quotes = ctx?.options.sourcing?.quotes;
  if (!ctx || !quotes) return undefined;
  const supplier = clean(entries.supplier);
  const living = (rec: Rec): boolean => !services.store.isHidden(quotes.entity, rec.id);
  const bySupplier = quotes.fields.supplier;
  // Sch_Sourcing.QuoteChoiceRows: the quotes of THIS line of the project from that supplier, never those of another line.
  const byLine = quotes.fields.line;
  const ofLine = (rec: Rec): boolean => !byLine || clean(entries.line) === '' || clean(rec[byLine]) === clean(entries.line);
  const offered = supplier === '' || !bySupplier ? [] : ctx.reader.table(quotes.entity).all().filter((rec) => living(rec) && ofLine(rec) && clean(rec[bySupplier]) === supplier);
  const choices: QuoteChoice[] = offered.map((rec) => ({ value: rec.id, label: quoteLabel(ctx, rec) }));
  const held = clean(entries.held);
  if (held !== '' && !choices.some((choice) => choice.value === held)) {
    const rec = ctx.reader.table(quotes.entity).get(held);
    choices.push({ value: held, label: rec && living(rec) ? quoteLabel(ctx, rec) : held, held: true });
  }
  return choices;
}

/** The field of the sourcing line that names its quote, and the one that names its supplier. */
export function sourcingFields(services: WorkServices): { supplier: string; quote?: string; line: string } | undefined {
  const fields = contextOf(services)?.options.sourcing?.fields;
  return fields ? { supplier: fields.supplier, quote: fields.quote, line: fields.line } : undefined;
}
