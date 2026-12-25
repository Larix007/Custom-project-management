// Changes in bulk (the "Mass Update" guides): everything is planned and
// checked before anything is written; one gesture, one history entry; a
// record that already says the value asked is not rewritten (R-SCH-107,
// R-SCH-121, R-SCH-137).
import type { Rec, Refusal, Result } from '../../domain/model/records';
import { isDeleted } from '../../domain/data/deleted';
import { sameValue } from '../../domain/data/values';
import { clean, isBlank } from '../../domain/util/text';
import { parseLeadTime, sameLead } from '../../domain/work/dates';
import { workRefusal } from '../../domain/work/messages';
import { defaultLeadOf, itemsOfLine, lineLabel, linesUnder, statusContext, typeName, type LineRef } from '../../domain/work/model';
import { planRoleShares, roleProblem, shareValue, type Share } from '../../domain/work/sourcing';
import { isClosed } from '../../domain/work/status';
import { contextOf, type WorkServices } from './context';
import { sourcingLineProblem, sourcingLines, supplierByNumber, supplierNumber } from './sourcing-rules';

const refused = <T>(refusal: Refusal): Result<T> => ({ ok: false, refusal });

export interface MassLeadInput { projectId: string; typeIds: readonly string[]; /** null or '' = "empty": the items follow their type again. */ leadTime: unknown; /** The name of the gesture in the history, when the caller has its own (C-SCH-52). */ label?: string }
export interface MassLeadOutcome { written: number; types: number }

/** R-SCH-107: the lead time of the open items of some types, in one project. */
export function massLeadTime(services: WorkServices, input: MassLeadInput): Result<MassLeadOutcome> {
  const ctx = contextOf(services);
  const fields = ctx?.options.item.fields;
  const root = ctx?.levels[0];
  if (!ctx || !root || !fields?.leadTime || !fields.type || !ctx.options.types) return refused(workRefusal('WORK_NOTHING_TO_DO'));
  const wanted = isBlank(input.leadTime) ? null : parseLeadTime(input.leadTime, ctx.options.maxLeadTime);
  if (!isBlank(input.leadTime) && wanted === null) return refused(workRefusal('WORK_MASS_LEAD'));
  const project = ctx.reader.table(root.entity).get(input.projectId);
  if (!project || isDeleted(project)) return refused(workRefusal('WORK_LINE_MISSING', { level: root.label, line: input.projectId }));
  const typeIds = [...new Set(input.typeIds.map((id) => clean(id)).filter((id) => id !== ''))];
  if (typeIds.length === 0) return refused(workRefusal('WORK_MASS_NO_TYPE'));
  const lines: LineRef[] = [{ level: root, id: project.id }, ...ctx.levels.slice(1).flatMap((level) => linesUnder(ctx, level, project.id).map((rec) => ({ level, id: rec.id })))];
  const open = lines.flatMap((line) => itemsOfLine(ctx, line)).filter((item) => !isClosed(statusContext(ctx), item[fields.status]));
  const targets = new Map<string, Rec>();
  for (const typeId of typeIds) {
    const type = ctx.reader.table(ctx.options.types.entity).get(typeId);
    if (!type) return refused(workRefusal('WORK_TYPE_UNKNOWN', { type: typeId }));
    const mine = open.filter((item) => clean(item[fields.type!]).toUpperCase() === type.id.toUpperCase());
    if (mine.length === 0) return refused(workRefusal('WORK_MASS_NO_OPEN_ITEM', { project: lineLabel(ctx, lines[0]!), type: typeName(ctx, type) }));
    for (const item of mine) targets.set(item.id, item);
  }
  // An empty cell already says N days when N is the default of the type; asking "empty" only writes the cells that are not.
  const toWrite = [...targets.values()].filter((item) => (wanted === null ? !isBlank(item[fields.leadTime!])
    : !sameLead(isBlank(item[fields.leadTime!]) ? defaultLeadOf(ctx, item) : item[fields.leadTime!], wanted)));
  if (toWrite.length === 0) return { ok: true, value: { written: 0, types: typeIds.length } };
  return services.store.tryTx({ label: input.label ?? `${ctx.reader.entityDef(ctx.options.item.entity)?.fields.find((field) => field.key === fields.leadTime)?.label ?? 'Lead time'} (${toWrite.length})`, command: 'work.mass' }, (w) => {
    for (const item of toWrite) w.update(ctx.options.item.entity, item.id, { [fields.leadTime!]: wanted });
    return { written: toWrite.length, types: typeIds.length };
  });
}

export interface MassSubsetInput { lineIds: readonly string[]; value: unknown; /** The name of the gesture in the history (C-SCH-52). */ label?: string }
export interface MassSubsetOutcome { written: number; skipped: string[] }

/** R-SCH-111: the values of the subset offered: the active ones (all when none is active), plus the line's own value. */
export function subsetChoices(services: WorkServices, own?: unknown): string[] {
  const ctx = contextOf(services);
  const list = ctx?.options.templates?.subsetList;
  if (!ctx || !list) return [];
  const all = ctx.lists.values(list);
  const active = all.filter((value) => value.active);
  const out = (active.length > 0 ? active : all).map((value) => value.value);
  const mine = clean(own);
  if (mine !== '' && !out.some((value) => value.toLowerCase() === mine.toLowerCase())) out.push(ctx.lists.resolve(list, mine) ?? mine);
  return out;
}

/** R-SCH-137: the subset value of several lower lines; no item is created or removed by this gesture. */
export function massSubset(services: WorkServices, input: MassSubsetInput): Result<MassSubsetOutcome> {
  const ctx = contextOf(services);
  const field = ctx?.options.templates?.subsetField;
  const level = ctx?.levels[ctx.levels.length - 1];
  if (!ctx || !field || !level || ctx.levels.length < 2) return refused(workRefusal('WORK_NOTHING_TO_DO'));
  const label = ctx.reader.entityDef(level.entity)?.fields.find((candidate) => candidate.key === field)?.label ?? field;
  const typed = clean(input.value);
  const value = typed === '' ? null : subsetChoices(services).find((choice) => choice.toLowerCase() === typed.toLowerCase());
  if (value === undefined) return refused(workRefusal('WORK_MASS_SUBSET', { field: label, value: typed }));
  const skipped: string[] = [];
  const toWrite: string[] = [];
  for (const id of input.lineIds) {
    const rec = ctx.reader.table(level.entity).get(id);
    if (!rec || isDeleted(rec) || ctx.reader.isHidden(level.entity, id)) { skipped.push(rec ? lineLabel(ctx, { level, id }) : id); continue; }
    if (clean(rec[field]).toLowerCase() !== clean(value).toLowerCase()) toWrite.push(id);
  }
  if (toWrite.length === 0) return { ok: true, value: { written: 0, skipped } };
  return services.store.tryTx({ label: input.label ?? `${label} (${toWrite.length})`, command: 'work.mass' }, (w) => {
    for (const id of toWrite) w.update(level.entity, id, { [field]: value });
    return { written: toWrite.length, skipped };
  });
}

export interface RoleSupplier { supplier: string; share?: unknown }
export interface MassSuppliersInput { lineIds: readonly string[]; role: string; suppliers: readonly RoleSupplier[]; /** The name of the gesture in the history (C-SCH-52). */ label?: string }
export interface MassSuppliersOutcome { lines: number; created: number; erased: number; updated: number }

/**
 * F-SCH-33, R-SCH-44, R-SCH-121: rewrites the suppliers of one role on several lines. A supplier that stays
 * keeps all its lines of the role; a new one gets a new line with its share; a line whose supplier
 * leaves the role is erased; a line without supplier stays; the other roles are not touched.
 */
export function massRoleSuppliers(services: WorkServices, input: MassSuppliersInput): Result<MassSuppliersOutcome> {
  const ctx = contextOf(services);
  const options = ctx?.options.sourcing;
  if (!ctx || !options) return refused(workRefusal('WORK_NOTHING_TO_DO'));
  const role = clean(input.role).toUpperCase();
  const suppliers: Rec[] = [];
  for (const given of input.suppliers) {
    const rec = ctx.reader.table(options.suppliers?.entity ?? '').get(given.supplier) ?? supplierByNumber(ctx, given.supplier);
    if (!rec || isDeleted(rec)) return refused(workRefusal('WORK_SUPPLIER_UNKNOWN', { role, supplier: clean(given.supplier) }));
    suppliers.push(rec);
  }
  const numbers = suppliers.map((rec) => supplierNumber(ctx, rec.id));
  const shares: Share[] = input.suppliers.map((given) => shareValue(given.share));
  const general = roleProblem(role, numbers, shares);
  if (general) return refused(general);
  const level = ctx.levels.find((candidate) => candidate.key === options.level) ?? ctx.levels[ctx.levels.length - 1]!;
  const f = options.fields;
  const inactive = (rec: Rec): boolean => options.suppliers?.fields.status !== undefined && options.suppliers.inactive !== undefined
    && clean(rec[options.suppliers.fields.status]).toLowerCase() === options.suppliers.inactive.toLowerCase();
  interface Step { lineId: string; erase: string[]; update: { id: string; share: Share }[]; create: { supplier: string; share: Share }[] }
  const steps: Step[] = [];
  for (const lineId of input.lineIds) {
    const line = ctx.reader.table(level.entity).get(lineId);
    if (!line || isDeleted(line)) return refused(workRefusal('WORK_MASS_LINE_GONE'));
    const mine = sourcingLines(ctx.reader, options, lineId).filter((rec) => !isDeleted(rec) && clean(rec[f.role]).toUpperCase() === role && !isBlank(rec[f.supplier]));
    const lineNumbers = mine.map((rec) => supplierNumber(ctx, clean(rec[f.supplier])));
    const planned = planRoleShares(lineNumbers, mine.map((rec) => (f.share ? shareValue(rec[f.share]) : null)), numbers, shares, role);
    if (planned.problem) return refused({ ...planned.problem, message: `${lineLabel(ctx, { level, id: lineId })}: ${planned.problem.message}` });
    const step: Step = { lineId, erase: [], update: [], create: [] };
    planned.plan.forEach((plan, index) => {
      if (plan === 'erase') step.erase.push(mine[index]!.id);
      else if (plan !== 'keep') step.update.push({ id: mine[index]!.id, share: plan.share });
    });
    for (const [index, supplier] of suppliers.entries()) {
      if (lineNumbers.some((number) => number.toLowerCase() === numbers[index]!.toLowerCase())) continue;
      // An inactive supplier is accepted only where the line already has it in this role.
      if (inactive(supplier)) return refused(workRefusal('WORK_SUPPLIER_INACTIVE', { role, supplier: numbers[index]! }));
      const values = { [f.line]: lineId, [f.role]: role, [f.supplier]: supplier.id, ...(f.share && shares[index] !== null ? { [f.share]: shares[index] } : {}) };
      const problem = sourcingLineProblem(ctx, services, values, undefined, sourcingLines(ctx.reader, options, lineId).filter((rec) => !isDeleted(rec) && !step.erase.includes(rec.id)));
      if (problem) return refused({ ...problem, message: `${lineLabel(ctx, { level, id: lineId })}: ${problem.message}` });
      step.create.push({ supplier: supplier.id, share: shares[index]! });
    }
    steps.push(step);
  }
  const total = steps.reduce((sum, step) => sum + step.erase.length + step.update.length + step.create.length, 0);
  if (total === 0) return { ok: true, value: { lines: 0, created: 0, erased: 0, updated: 0 } };
  return services.store.tryTx({ label: input.label ?? `${role} (${input.lineIds.length})`, command: 'work.mass' }, (w) => {
    const outcome: MassSuppliersOutcome = { lines: 0, created: 0, erased: 0, updated: 0 };
    for (const step of steps) {
      if (step.erase.length + step.update.length + step.create.length > 0) outcome.lines++;
      for (const id of step.erase) { w.remove(options.entity, id); outcome.erased++; }
      for (const change of step.update) { if (f.share && !sameValue(w.table(options.entity).get(change.id)?.[f.share], change.share)) { w.update(options.entity, change.id, { [f.share]: change.share }); outcome.updated++; } }
      for (const made of step.create) { w.insert(options.entity, { [f.line]: step.lineId, [f.role]: role, [f.supplier]: made.supplier, ...(f.share && made.share !== null ? { [f.share]: made.share } : {}) }); outcome.created++; }
    }
    return outcome;
  });
}
