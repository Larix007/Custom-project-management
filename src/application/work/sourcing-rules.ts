// Store rules of the supplier lines of a line of the project: defaults and
// checks of a sourcing line (R-SCH-116, R-SCH-117), and the "facade" of the
// line: fields of the line record that copy its first supplier of a role
// (R-SCH-119), declared by the pack with `options.facade` on the field.
import type { Rec } from '../../domain/model/records';
import type { Reader } from '../../domain/model/reading';
import type { Derivation, RuleWriter, StoreRule } from '../../domain/model/rules';
import type { FieldDef } from '../../domain/model/schema';
import { effective } from '../../domain/data/effective';
import { sameValue } from '../../domain/data/values';
import { parseNumber } from '../../domain/util/numbers';
import { clean, isBlank } from '../../domain/util/text';
import { sameNumber } from '../../domain/work/keys';
import { workRefusal } from '../../domain/work/messages';
import type { WorkContext } from '../../domain/work/model';
import type { SourcingOptions } from '../../domain/work/options';
import { contextOf, type WorkServices } from './context';

interface Facade { entity: string; role: string; field: string; currency?: string }

const facadeOf = (field: FieldDef): Facade | undefined => {
  const facade = field.options?.['facade'] as Facade | undefined;
  return facade && typeof facade === 'object' && facade.entity && facade.role && facade.field ? facade : undefined;
};

/** The sourcing lines of a line of the project, in the order of the table. */
export function sourcingLines(reader: Reader, options: SourcingOptions, lineId: string): Rec[] {
  return reader.table(options.entity).find(options.fields.line, lineId);
}

const roleOf = (options: SourcingOptions, rec: Record<string, unknown>): string => clean(rec[options.fields.role]).toUpperCase();
/** R-SCH-15: the currency a line counts in for the facade: an empty one reads the base currency. */
const currencyOf = (options: SourcingOptions, rec: Record<string, unknown>): string => (options.fields.currency ? clean(rec[options.fields.currency]).toUpperCase() : '') || options.baseCurrency.toUpperCase();

/** R-SCH-15, R-SCH-119: what the facade fields of a line read: its first sourcing line of each role; an amount only in the facade's currency. */
export function facadeValues(ctx: WorkContext, lineEntity: string, lineId: string): Record<string, unknown> {
  const options = ctx.options.sourcing;
  const out: Record<string, unknown> = {};
  if (!options) return out;
  const lines = sourcingLines(ctx.reader, options, lineId);
  for (const field of ctx.reader.entityDef(lineEntity)?.fields ?? []) {
    const facade = facadeOf(field);
    if (!facade || facade.entity !== options.entity) continue;
    const first = lines.find((line) => roleOf(options, line) === facade.role.toUpperCase());
    const counts = !facade.currency || (first !== undefined && currencyOf(options, first) === facade.currency.toUpperCase());
    const value = first && counts ? effective(ctx.reader, ctx.settings, options.entity, first, facade.field) : null;
    out[field.key] = value === undefined || value === '' ? null : value;
  }
  return out;
}

function syncFacade(ctx: WorkContext, writer: RuleWriter, lineId: unknown): void {
  const level = ctx.levels.find((candidate) => candidate.key === ctx.options.sourcing?.level);
  const line = level && typeof lineId === 'string' ? ctx.reader.table(level.entity).get(lineId) : undefined;
  if (!level || !line) return;
  const values = facadeValues(ctx, level.entity, line.id);
  const patch = Object.fromEntries(Object.entries(values).filter(([key, value]) => !sameValue(line[key] ?? null, value)));
  if (Object.keys(patch).length > 0) writer.update(level.entity, line.id, patch);
}

/** R-SCH-116: the checks of one sourcing line, in the order of the original. `others`: the other lines of the same line of the project. */
export function sourcingLineProblem(ctx: WorkContext, services: Pick<WorkServices, 'lists'>, rec: Record<string, unknown>, before: Rec | undefined, others: readonly Rec[]) {
  const options = ctx.options.sourcing!;
  const fields = options.fields;
  const def = ctx.reader.entityDef(options.entity);
  const label = (key: string): string => def?.fields.find((field) => field.key === key)?.label ?? key;
  const said = [fields.supplier, fields.share, fields.quote, ...options.texts, ...options.amounts, ...options.wholeDays]
    .filter((key): key is string => key !== undefined && key !== fields.role && key !== fields.currency);
  if (said.every((key) => isBlank(rec[key]))) return workRefusal('WORK_SOURCING_EMPTY');
  const roles = services.lists.values(options.roleList).map((value) => value.value);
  const role = roleOf(options, rec);
  if (!roles.some((value) => value.toUpperCase() === role)) return workRefusal('WORK_SOURCING_ROLE', { role: clean(rec[fields.role]), roles: roles.join(', ') }, { field: fields.role });
  if (fields.share && !isBlank(rec[fields.share])) {
    const share = parseNumber(rec[fields.share]);
    if (share === null || share < 0 || share > 100) return workRefusal('WORK_SHARE_RANGE', { field: label(fields.share), value: clean(rec[fields.share]) }, { field: fields.share });
  }
  if (fields.currency && !isBlank(rec[fields.currency])) {
    const target = def?.fields.find((field) => field.key === fields.currency)?.ref;
    const known = target ? ctx.reader.table(target).all().map((currency) => currency.id) : [];
    if (target && !known.some((id) => id.toUpperCase() === clean(rec[fields.currency!]).toUpperCase())) {
      return workRefusal('WORK_CURRENCY_UNKNOWN', { currency: clean(rec[fields.currency]), currencies: known.join(', ') }, { field: fields.currency });
    }
  }
  for (const key of options.wholeDays) {
    const days = isBlank(rec[key]) ? null : parseNumber(rec[key]);
    if (!isBlank(rec[key]) && (days === null || days < 0 || !Number.isInteger(days))) return workRefusal('WORK_WHOLE_DAYS', { field: label(key) }, { field: key });
  }
  const supplierId = clean(rec[fields.supplier]);
  const roleWord = role.toLowerCase();
  if (supplierId !== '' && options.suppliers && !ctx.reader.table(options.suppliers.entity).get(supplierId)) {
    return workRefusal('WORK_SUPPLIER_UNKNOWN', { role: roleWord, supplier: supplierId }, { field: fields.supplier });
  }
  // Only a duplicate the line BRINGS is refused: a new line, or one whose supplier or role changed.
  const brings = !before || !sameValue(before[fields.supplier], rec[fields.supplier]) || roleOf(options, before) !== role;
  if (supplierId !== '' && brings && others.some((other) => roleOf(options, other) === role && clean(other[fields.supplier]) === supplierId)) {
    const level = ctx.levels.find((candidate) => candidate.key === options.level);
    return workRefusal('WORK_SUPPLIER_ALREADY', { level: level?.label ?? 'line', role: roleWord, supplier: supplierNumber(ctx, supplierId) }, { field: fields.supplier });
  }
  if (fields.quote && options.quotes?.fields.supplier && !isBlank(rec[fields.quote])) {
    const quote = ctx.reader.table(options.quotes.entity).get(clean(rec[fields.quote]));
    if (quote && (supplierId === '' || clean(quote[options.quotes.fields.supplier]) !== supplierId)) {
      return workRefusal('WORK_QUOTE_OTHER_SUPPLIER', { quote: quoteLabel(ctx, quote) }, { field: fields.quote });
    }
    // R-SCH-120 (Sch_Sourcing.QuoteChoiceRows: "the quotes of the transition from that supplier"): the Tracker offered
    // no other quote in its form; here a grid, a paste or an import could name one, so the rule refuses it. Only a quote
    // the line BRINGS is refused: a new line, or one whose quote or line of the project changed.
    const byLine = options.quotes.fields.line;
    const bringsQuote = !before || !sameValue(before[fields.quote], rec[fields.quote]) || !sameValue(before[fields.line], rec[fields.line]);
    if (quote && byLine && bringsQuote && clean(quote[byLine]) !== clean(rec[fields.line])) {
      const level = ctx.levels.find((candidate) => candidate.key === options.level);
      return workRefusal('WORK_QUOTE_OTHER_LINE', { quote: quoteLabel(ctx, quote), level: level?.label ?? 'line' }, { field: fields.quote });
    }
  }
  return null;
}

export function supplierNumber(ctx: WorkContext, supplierId: string): string {
  const suppliers = ctx.options.sourcing?.suppliers;
  const rec = suppliers ? ctx.reader.table(suppliers.entity).get(supplierId) : undefined;
  return rec && suppliers ? clean(rec[suppliers.fields.number]) || supplierId : supplierId;
}

/** A supplier by its number, whatever the case and a lost leading zero (R-SCH-10). */
export function supplierByNumber(ctx: WorkContext, number: unknown): Rec | undefined {
  const suppliers = ctx.options.sourcing?.suppliers;
  return suppliers ? ctx.reader.table(suppliers.entity).all().find((rec) => sameNumber(rec[suppliers.fields.number], number)) : undefined;
}

/** R-SCH-120: the label of a quote: its number, else "<supplier> <received on>", else "Quote". */
export function quoteLabel(ctx: WorkContext, quote: Record<string, unknown>): string {
  const fields = ctx.options.sourcing?.quotes?.fields;
  const number = fields?.number ? clean(quote[fields.number]) : '';
  if (number !== '') return number;
  const supplier = fields?.supplier ? supplierNumber(ctx, clean(quote[fields.supplier])) : '';
  const received = fields?.receivedOn ? clean(quote[fields.receivedOn]) : '';
  return `${supplier} ${received}`.trim() || 'Quote';
}

/**
 * The calculations of the facade fields, by the name the pack gives them (`FieldDef.derived`): the
 * facade is never typed; whatever writes the line, an undo included, it reads its sourcing lines.
 */
export function facadeDerivations(services: WorkServices): Map<string, Derivation> {
  const out = new Map<string, Derivation>();
  const ctx = contextOf(services);
  const level = ctx?.levels.find((candidate) => candidate.key === ctx.options.sourcing?.level);
  for (const field of (level && ctx ? ctx.reader.entityDef(level.entity)?.fields : undefined) ?? []) {
    if (!field.derived || !facadeOf(field) || out.has(field.derived)) continue;
    out.set(field.derived, (rec, reader, def, derivedField) => {
      const reading = contextOf(services, reader);
      return reading ? facadeValues(reading, def.key, rec.id)[derivedField.key] ?? null : rec[derivedField.key];
    });
  }
  return out;
}

/** R-SCH-116, R-SCH-117, R-SCH-119: the sourcing lines and the facade of their line. */
export function sourcingRule(services: WorkServices): StoreRule {
  return {
    name: 'work.sourcing',
    onWrite(write) {
      const ctx = contextOf(services, write.reader);
      const options = ctx?.options.sourcing;
      if (!ctx || !options) return;
      if (write.entity !== options.entity) return;
      const fields = options.fields;
      // R-SCH-117: role and currency in upper case.
      for (const key of [fields.role, fields.currency]) {
        const text = key ? clean(write.after[key]) : '';
        if (key && text !== '' && text !== text.toUpperCase()) write.set(key, text.toUpperCase());
      }
      const others = sourcingLines(ctx.reader, options, clean(write.after[fields.line])).filter((other) => other.id !== write.after.id);
      return sourcingLineProblem(ctx, services, write.after, write.before, others) ?? undefined;
    },
    afterWrite(write) {
      const ctx = contextOf(services, write.reader);
      const options = ctx?.options.sourcing;
      if (!ctx || !options) return;
      // F-DAT-19: a supplier renamed or renumbered: the facade of every line it sources follows, in the same gesture.
      if (write.before && write.entity === options.suppliers?.entity) {
        const lines = new Set(write.reader.table(options.entity).find(options.fields.supplier, write.after.id).map((line) => clean(line[options.fields.line])));
        for (const lineId of lines) syncFacade(ctx, write.writer, lineId);
        return;
      }
      if (write.entity !== options.entity) return;
      syncFacade(ctx, write.writer, write.after[options.fields.line]);
      if (write.before && !sameValue(write.before[options.fields.line], write.after[options.fields.line])) syncFacade(ctx, write.writer, write.before[options.fields.line]);
    },
    afterRemove(removal) {
      const ctx = contextOf(services, removal.reader);
      const options = ctx?.options.sourcing;
      if (ctx && options && removal.entity === options.entity) syncFacade(ctx, removal.writer, removal.rec[options.fields.line]);
    },
  };
}
