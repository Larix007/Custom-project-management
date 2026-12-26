// The rules of the documents, plugged into the store so that a form, a grid,
// a paste and an import are judged alike (architecture § 5.2): a document has
// a type of its level and one parent (R-IMP-55, R-IMP-56), gets its approval
// date (R-IMP-57); a type keeps a code that names a folder and its scope while
// it is used (R-IMP-58); a quote says something, expires after its receipt,
// and is not deleted while a line designates it (R-IMP-64, R-IMP-67).
import type { DocumentOptions, HolderDef, TypeCatalogue } from '../../domain/documents/options';
import { quoteProblems } from '../../domain/documents/quotes';
import { approvedOnDefault, approvedOnOnSave, normalizeTypeCode, referenceProblem, referenceTypeProblem, typeDefinitionProblem, type Problem } from '../../domain/documents/references';
import type { Rec, Refusal } from '../../domain/model/records';
import type { Reader } from '../../domain/model/reading';
import type { RecordContext, StoreRule, WriteContext } from '../../domain/model/rules';
import type { EntityDef } from '../../domain/model/schema';
import { today } from '../../domain/util/dates';
import { fromCents } from '../../domain/util/money';
import { clean, isBlank } from '../../domain/util/text';
import { documentOptions, refusalOf, type DocumentServices } from './context';

/** Records brought back as they were written elsewhere (an archive) are not judged again. */
const isTakeOver = (ctx: WriteContext): boolean => ctx.gesture.command?.startsWith('archive.') === true;

const labelOf = (def: EntityDef, key: string): string => def.fields.find((field) => field.key === key)?.label ?? key;
const same = (a: unknown, b: unknown): boolean => (isBlank(a) && isBlank(b)) || a === b;
/** C-IMP-34 (Doc_Types.ORDER_STEP). */
const DEFAULT_SORT_STEP = 10;

const living = (reader: Reader, entity: string, field: string, id: string): Rec[] =>
  reader.table(entity).find(field, id).filter((rec) => !reader.isHidden(entity, rec.id));

/**
 * R-IMP-56, R-IMP-60, R-GAP-08: the path of a file is written by the actions that file it (attach, replace, link,
 * detach), never typed: a form, a grid, a paste or an import that writes another one is refused (Doc_References.SaveReference).
 */
function pathRule(services: DocumentServices, entity: string): StoreRule {
  return {
    name: `documents.path.${entity}`,
    entity,
    onWrite(ctx) {
      const { gesture } = ctx;
      if (gesture.asStored || gesture.system || gesture.command?.startsWith('documents.') || isTakeOver(ctx)) return;
      const field = documentOptions(services)?.holders.find((item) => item.entity === entity)?.pathField;
      if (!field || same(ctx.before?.[field], ctx.after[field])) return;
      return refusalOf(services.i18n, { code: 'DOC_PATH_TYPED', params: { field: labelOf(ctx.def, field) } }, { entity, field });
    },
  };
}

function referenceRule(services: DocumentServices, entity: string): StoreRule {
  const current = (): { holder: HolderDef; options: DocumentOptions } | undefined => {
    const options = documentOptions(services);
    const holder = options?.holders.find((item) => item.entity === entity);
    return holder?.reference && options ? { holder, options } : undefined;
  };
  const fail = (problem: Problem, field?: string): Refusal => refusalOf(services.i18n, problem, { entity, field });
  return {
    name: `documents.reference.${entity}`,
    entity,
    onWrite(ctx) {
      const found = current();
      if (!found || isTakeOver(ctx)) return;
      const { holder, options } = found;
      const rules = holder.reference!;
      const { after, before } = ctx;
      if (!before) {
        const problem = referenceProblem(after[rules.typeField], after[rules.numberField], holder.parents.map((parent) => after[parent.field]), holder.exactlyOneParent !== false);
        if (problem) return fail(problem, problem.code === 'DOC_NUMBER_REQUIRED' ? rules.numberField : rules.typeField);
        const catalogue = options.types;
        if (catalogue) {
          const type = ctx.reader.table(catalogue.entity).get(clean(after[rules.typeField]));
          const typeProblem = referenceTypeProblem(
            {
              found: type !== undefined, code: after[rules.typeField], name: type?.[catalogue.nameField],
              scope: catalogue.scopeField ? type?.[catalogue.scopeField] : undefined,
              active: catalogue.activeField ? type?.[catalogue.activeField] === true : true,
            },
            true, catalogue.scopeField ? catalogue.scopes : [],
            holder.parents.filter((parent) => !isBlank(after[parent.field])).map((parent) => parent.scope ?? ''),
          );
          // A catalogue without scope judges the type only.
          if (typeProblem && (catalogue.scopeField || typeProblem.code !== 'DOC_SCOPE_UNKNOWN')) return fail(typeProblem, rules.typeField);
        }
      } else {
        if (isBlank(after[rules.numberField])) return fail({ code: 'DOC_NUMBER_REQUIRED' }, rules.numberField);
        for (const field of rules.frozen) {
          if (!same(before[field], after[field])) return fail({ code: 'DOC_FROZEN', params: { field: labelOf(ctx.def, field) } }, field);
        }
      }
      if (rules.statusField && rules.approvedOnField) {
        const day = today(services.clock);
        const held = after[rules.approvedOnField];
        const next = before
          ? approvedOnOnSave(before[rules.statusField], after[rules.statusField], held, day, rules.approvedStatus)
          : approvedOnDefault(after[rules.statusField], held, day, rules.approvedStatus);
        if (next !== held) ctx.set(rules.approvedOnField, next);
      }
      return undefined;
    },
  };
}

function quoteRule(services: DocumentServices, entity: string): StoreRule {
  const holderNow = () => documentOptions(services)?.holders.find((item) => item.entity === entity);
  const rulesNow = () => holderNow()?.quote;
  return {
    name: `documents.quote.${entity}`,
    entity,
    onWrite(ctx) {
      const rules = rulesNow();
      if (!rules || isTakeOver(ctx)) return;
      const { after } = ctx;
      const fail = (problem: Problem, field?: string): Refusal => refusalOf(services.i18n, problem, { entity, field });
      if (rules.anyOf.every((field) => isBlank(after[field]))) return fail({ code: 'QUOTE_EMPTY' });
      // A quote is always the quote of a record (Doc_QuoteForm opens from a PN Level): one written without is refused.
      const parents = holderNow()?.parents ?? [];
      if (parents.length > 0 && parents.every((parent) => isBlank(after[parent.field]))) return fail({ code: 'QUOTE_PARENT_REQUIRED' }, parents[0]!.field);
      // R-IMP-64, R-IMP-66: a supplier given is one of the offered ones — active — unless the quote already carried it.
      const suppliers = rules.suppliers;
      const supplierField = rules.supplierField ?? '';
      const supplierId = supplierField ? clean(after[supplierField]) : '';
      if (suppliers?.statusField && supplierId.length > 0 && (!ctx.before || clean(ctx.before[supplierField]) !== supplierId)) {
        const supplier = ctx.reader.table(suppliers.entity).get(supplierId);
        const active = clean(supplier?.[suppliers.statusField]).toLowerCase() === (suppliers.activeStatus ?? 'Active').toLowerCase();
        if (supplier && !active) {
          return fail({ code: 'QUOTE_SUPPLIER_INACTIVE', params: { supplier: [clean(supplier[suppliers.numberField]), clean(suppliers.nameField ? supplier[suppliers.nameField] : '')].filter(Boolean).join(' - ') } }, supplierField);
        }
      }
      // R-GAP-07 (Doc_Rules.QuoteProblem): what is wrong with the quote itself is said together, one line per reason.
      const amount = (field: string): unknown => (typeof after[field] === 'number' ? fromCents(after[field] as number) : after[field]);
      const currencyField = rules.currencyField ?? '';
      const accepted = currencyField ? currencyCodes(ctx, currencyField) : undefined;
      const checked = quoteProblems({
        supplier: supplierId, number: after[rules.numberField], receivedOn: after[rules.receivedOnField], expiresOn: after[rules.expiresOnField],
        unit: amount(rules.unitField), nre: amount(rules.nreField), currency: accepted ? accepted.code : '', comments: 'x',
      }, accepted ? accepted.codes : [rules.defaultCurrency ?? ''], { unit: labelOf(ctx.def, rules.unitField), nre: labelOf(ctx.def, rules.nreField) }, rules.defaultCurrency);
      const fieldOf = (problem: Problem): string | undefined => {
        if (problem.code === 'QUOTE_RECEIVED_NOT_DATE') return rules.receivedOnField;
        if (problem.code.startsWith('QUOTE_EXPIRES')) return rules.expiresOnField;
        if (problem.code === 'QUOTE_CURRENCY_UNKNOWN') return currencyField;
        if (problem.code.startsWith('QUOTE_AMOUNT')) return problem.params?.field === labelOf(ctx.def, rules.nreField) ? rules.nreField : rules.unitField;
        return undefined;
      };
      const reasons = checked.problems.map((problem) => fail(problem, fieldOf(problem)));
      if (reasons.length === 0) return undefined;
      return reasons.length === 1 ? reasons[0] : { ...reasons[0]!, message: reasons.map((reason) => reason.message).join('\n'), reasons };
    },
    onRemove(ctx: RecordContext) {
      const designation = rulesNow()?.designation;
      if (!designation) return;
      const lines = living(ctx.reader, designation.entity, designation.quoteField, ctx.rec.id);
      if (lines.length === 0) return;
      return refusalOf(services.i18n, { code: 'QUOTE_DESIGNATED', params: { line: lineLabel(services, ctx.reader, designation.entity, lines[0]!) } }, { entity, id: ctx.rec.id });
    },
  };
}

/** The currency a quote names and those of the workspace, by their code: a reference is read through the record it names. */
function currencyCodes(ctx: WriteContext, field: string): { code: string; codes: string[] } {
  const def = ctx.def.fields.find((candidate) => candidate.key === field);
  const held = clean(ctx.after[field]);
  const target = def?.ref ? ctx.reader.entityDef(def.ref) : undefined;
  if (!def?.ref || !target) return { code: held, codes: held === '' ? [] : [held.toUpperCase()] };
  const codeOf = (rec: Rec): string => clean(rec[target.titleField ?? 'id']).toUpperCase();
  const named = held === '' ? undefined : ctx.reader.table(def.ref).get(held);
  return { code: named ? codeOf(named) : held, codes: ctx.reader.table(def.ref).all().filter((rec) => !ctx.reader.isHidden(def.ref!, rec.id)).map(codeOf) };
}

/** R-IMP-67: "ROLE (number - name)", or the role alone for a line without supplier. */
export function lineLabel(services: Pick<DocumentServices, 'config' | 'settings' | 'i18n'>, reader: Reader, entity: string, line: Rec): string {
  const options = documentOptions(services);
  const quote = options?.holders.find((holder) => holder.quote?.designation?.entity === entity)?.quote;
  const designation = quote?.designation;
  if (!designation) return line.id;
  const role = designation.roleField ? clean(line[designation.roleField]) : '';
  const supplierId = designation.supplierField ? clean(line[designation.supplierField]) : '';
  const supplier = quote?.suppliers && supplierId ? reader.table(quote.suppliers.entity).get(supplierId) : undefined;
  const named = supplier && quote?.suppliers ? `${clean(supplier[quote.suppliers.numberField])} - ${clean(supplier[quote.suppliers.nameField])}` : '';
  return named ? `${role} (${named})`.trim() : role || line.id;
}

function typeRule(services: DocumentServices, catalogueEntity: string): StoreRule {
  const now = (): { catalogue: TypeCatalogue; options: DocumentOptions } | undefined => {
    const options = documentOptions(services);
    return options?.types?.entity === catalogueEntity ? { catalogue: options.types, options } : undefined;
  };
  return {
    name: `documents.types.${catalogueEntity}`,
    entity: catalogueEntity,
    onWrite(ctx) {
      const found = now();
      if (!found || isTakeOver(ctx)) return;
      const { catalogue, options } = found;
      const { after, before } = ctx;
      if (!before) {
        // R-IMP-58: a code in capitals that can name a folder, a name, a known scope; then the order after the last one.
        const problem = typeDefinitionProblem(after.id, after[catalogue.nameField], catalogue.scopeField ? after[catalogue.scopeField] : '', false, catalogue.scopeField ? catalogue.scopes : []);
        if (problem) return refusalOf(services.i18n, problem, { entity: catalogueEntity, field: problem.code === 'DOC_TYPE_NAME_REQUIRED' ? catalogue.nameField : problem.code === 'DOC_SCOPE_UNKNOWN' ? catalogue.scopeField : 'id' });
        if (clean(after.id) !== normalizeTypeCode(after.id)) {
          return refusalOf(services.i18n, { code: 'DOC_TYPE_CODE_CASE', params: { code: normalizeTypeCode(after.id) } }, { entity: catalogueEntity, field: 'id' });
        }
        if (catalogue.sortField && isBlank(after[catalogue.sortField])) {
          let highest = 0;
          for (const rec of ctx.reader.table(catalogueEntity).all()) {
            const order = rec[catalogue.sortField];
            if (typeof order === 'number' && order > highest && order < 1_000_000_000) highest = Math.trunc(order);
          }
          ctx.set(catalogue.sortField, highest + (catalogue.sortStep ?? DEFAULT_SORT_STEP));
        }
        return undefined;
      }
      if (!catalogue.scopeField || same(before[catalogue.scopeField], after[catalogue.scopeField])) return undefined;
      // R-IMP-58: the scope of a type in use never changes.
      let count = 0;
      for (const holder of options.holders) {
        if (holder.reference) count += living(ctx.reader, holder.entity, holder.reference.typeField, after.id).length;
      }
      if (count === 0) return undefined;
      return refusalOf(services.i18n, { code: 'DOC_TYPE_SCOPE_USED', params: { name: clean(after[catalogue.nameField]), count } }, { entity: catalogueEntity, field: catalogue.scopeField });
    },
    // R-IMP-58: no deletion where the pack says so — a type is deactivated, and the documents that have it keep it.
    onRemove(ctx: RecordContext) {
      const catalogue = now()?.catalogue;
      if (!catalogue?.permanent) return;
      return refusalOf(services.i18n, { code: 'DOC_TYPE_PERMANENT', params: { name: clean(ctx.rec[catalogue.nameField]) } }, { entity: catalogueEntity, id: ctx.rec.id });
    },
  };
}

/** Called once per workspace, before anything is written. */
export function installDocuments(services: DocumentServices): void {
  const options = documentOptions(services);
  if (!options) return;
  for (const holder of options.holders) {
    services.store.addRule(pathRule(services, holder.entity));
    if (holder.reference) services.store.addRule(referenceRule(services, holder.entity));
    if (holder.quote) services.store.addRule(quoteRule(services, holder.entity));
  }
  if (options.types) services.store.addRule(typeRule(services, options.types.entity));
}
