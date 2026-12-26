// Use case: what is typed, pasted or filled in the cells of a matrix, routed
// to the record that owns each value (R-SMX-41..56). ONE transaction, one
// history entry; a cell that is refused is left out and named with its
// reason, the others are still written (R-SMX-60). An item cell that has no
// item creates it from a date or a status (R-SMX-44).
import { classifyEntry, textFromCell } from '../../domain/matrix/cells';
import { columnByCode } from '../../domain/matrix/columns';
import { matrixRefusal } from '../../domain/matrix/messages';
import { modeByKey } from '../../domain/matrix/modes';
import type { FixedColumn, MatrixMode, MatrixWords } from '../../domain/matrix/options';
import { RefusalError, type GestureInfo, type Rec, type Refusal } from '../../domain/model/records';
import { nounOf, readField, recordTitle } from '../../domain/records';
import { parseNumberInput } from '../../domain/util/numbers';
import { clean, isBlank } from '../../domain/util/text';
import { parseLeadTime } from '../../domain/work/dates';
import { sameNumber } from '../../domain/work/keys';
import { defaultLeadOf, itemOfType, statusContext, subItemsOf, typeName, type LineRef } from '../../domain/work/model';
import { defaultStatus, isClosed, reopenStatus, resolveStatus } from '../../domain/work/status';
import type { Writer } from '../ports/store';
import { budgetContext } from '../budget/context';
import { costCell, isCostField } from '../budget/cost-cells';
import { todayOf } from '../work/context';
import { typedEnd } from '../work/store-rules';
import { withReader, type MatrixContext } from './context';
import { fixedOwner, roleLines, type Owner } from './derivations';

export type MatrixTarget =
  | { kind: 'fixed'; rowId: string; code: string }
  | { kind: 'item'; rowId: string; typeId: string }
  | { kind: 'sub'; rowId: string; typeId: string; title: string }
  | { kind: 'total'; rowId: string };

/** One cell of the gesture. `value`: what the shared field rule read for a fixed column; the text typed for the others. */
export interface MatrixEntry {
  target: MatrixTarget;
  value: unknown;
}

export interface EntryRefused {
  target: MatrixTarget;
  refusal: Refusal;
}

export interface EntryReport {
  written: number;
  created: number;
  refusals: EntryRefused[];
  gestureId?: string;
}

export interface EntryOptions {
  /** The mode served: it says what an item cell holds. */
  mode: string;
  words: MatrixWords;
  monthFirst?: boolean;
  gesture: GestureInfo;
}

const refuse = (refusal: Refusal): never => {
  throw new RefusalError(refusal);
};

/** The values that tie a new item to the line of a row: the row and every line above it. */
export function lineValues(ctx: MatrixContext, row: Rec): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  let level = ctx.level;
  let rec: Rec | undefined = row;
  while (rec && level.workItemField) {
    values[level.workItemField] = rec.id;
    const parent = level.parent ? ctx.work.levels.find((candidate) => candidate.key === level.parent) : undefined;
    if (!parent || !level.parentField) break;
    rec = ctx.work.reader.table(parent.entity).get(clean(rec[level.parentField]));
    level = parent;
  }
  return values;
}

/** R-SMX-54: the record a typed number or name designates; several of the same name are refused with their numbers. */
function pickRecord(ctx: MatrixContext, column: FixedColumn, typed: unknown): string {
  const text = clean(typed);
  const entity = column.entity!;
  const wanted = text.toLowerCase();
  const found = ctx.work.reader.table(entity).all().filter((rec) => !ctx.work.reader.isHidden(entity, rec.id) && clean(rec[column.field!]).toLowerCase() === wanted);
  if (found.length === 0) return refuse(matrixRefusal('MX_PICK_UNKNOWN', { column: column.header, value: text, variant: column.code }));
  if (found.length > 1) {
    const title = ctx.work.reader.entityDef(entity)?.titleField ?? 'id';
    return refuse(matrixRefusal('MX_PICK_AMBIGUOUS', { column: column.header, value: text, matches: found.map((rec) => clean(rec[title]) || rec.id).join(', '), variant: column.code }));
  }
  return found[0]!.id;
}

/** R-SMX-52: the values a closed column accepts, as they are stored: those its list offers, or the living records it may point to. */
function acceptedValues(ctx: MatrixContext, owner: Owner): string[] {
  const { reader, lists } = ctx.work;
  if (owner.field.list) return lists.offered(owner.field.list).map((value) => value.value);
  const target = owner.field.ref;
  return target ? reader.table(target).all().filter((rec) => !reader.isHidden(target, rec.id)).map((rec) => rec.id) : [];
}

/** R-SMX-52, R-SMX-54: what a fixed column stores of an entry: never a blank where it is required, the registered spelling where it names a record. */
function storedValue(ctx: MatrixContext, column: FixedColumn, owner: Owner, value: unknown): unknown {
  if (isBlank(value)) {
    // A required field is refused by the rule of its record, in its own words.
    if (!column.required || owner.field.required) return value;
    return refuse(matrixRefusal('MX_BLANK_REQUIRED', { column: column.header, accepted: acceptedValues(ctx, owner).join(', ') || 'none', variant: column.code }));
  }
  if (!column.names) return value;
  const { entity, field } = column.names;
  const reader = ctx.work.reader;
  const named = reader.table(entity).all().find((rec) => !reader.isHidden(entity, rec.id) && sameNumber(rec[field], value));
  return named ? clean(named[field]) : refuse(matrixRefusal('MX_NAMES_UNKNOWN', { column: column.header, value: clean(value), variant: column.code }));
}

function writeFixed(ctx: MatrixContext, w: Writer, row: Rec, column: FixedColumn, value: unknown): void {
  if (!column.editable || column.derived) refuse(matrixRefusal('MX_READ_ONLY_COLUMN', { column: column.header, variant: column.editedIn ?? '' }));
  const ref = { id: row.id, record: row };
  if (column.role) {
    const sourcing = ctx.work.options.sourcing;
    // R-SMX-51: a column of the lines below, shown on a sheet of the lines above.
    if (!sourcing || sourcing.level.toUpperCase() !== ctx.level.key.toUpperCase()) return refuse(matrixRefusal('MX_NOT_ON_THIS_SHEET', { column: column.header }));
    const line = roleLines(ctx, ref, column.role.role)[0];
    if (column.role.pick) {
      if (isBlank(value)) return refuse(matrixRefusal('MX_ROLE_NOT_EMPTIED', { column: column.header }));
      const picked = pickRecord(ctx, column, value);
      // F-SCH-32: another supplier on the line: the quote it designated was the other one's, it is dropped.
      const dropped = line && sourcing.fields.quote && column.role.field === sourcing.fields.supplier && clean(line[column.role.field]) !== picked ? { [sourcing.fields.quote]: null } : {};
      if (line) w.update(sourcing.entity, line.id, { [column.role.field]: picked, ...dropped });
      else w.insert(sourcing.entity, { [sourcing.fields.line]: row.id, [sourcing.fields.role]: column.role.role, [column.role.field]: picked });
      return;
    }
    if (!column.entity) {
      // F-SCH-32: a field of the line of a role is typed once the role has its supplier (Sch_Sourcing.ChangeRoleLine).
      if (!isBlank(value) && (!line || isBlank(line[sourcing.fields.supplier]))) return refuse(matrixRefusal('MX_ROLE_NEEDS_PICK', { column: column.header, role: column.role.role.toLowerCase() }));
      if (line) w.update(sourcing.entity, line.id, { [column.role.field]: value });
      return;
    }
  }
  const owner = fixedOwner(ctx, column, ref);
  // R-SMX-55: a value of a record the row does not have yet.
  if (!owner) return refuse(matrixRefusal(column.role ? 'MX_NO_ROLE_RECORD' : 'MX_NO_OWNER', { column: column.header }));
  w.update(owner.entity, owner.rec.id, { [owner.field.key]: storedValue(ctx, column, owner, value) });
}

/** R-SMX-64: a blank written over a closed state changes nothing; only the Delete key aims at the record. */
function blankOnState(live: Live, entity: string): never {
  const { done, cancelled } = live.options.words;
  return refuse(matrixRefusal('MX_BLANK_ON_STATE', { states: `${done}, ${cancelled}`, record: nounOf(live.ctx.work.reader.entityDef(entity)?.label ?? entity) }));
}

interface Live {
  ctx: MatrixContext;
  w: Writer;
  mode: MatrixMode;
  options: EntryOptions;
  created: number;
}

/** R-SMX-44..49: an entry in the cell of an item. */
function writeItem(live: Live, row: Rec, typeId: string, typed: unknown): void {
  const { ctx, w, mode } = live;
  const work = ctx.work;
  const fields = work.options.item.fields;
  const status = statusContext(work);
  const line: LineRef = { level: ctx.level, id: row.id };
  const item = itemOfType(work, line, typeId);
  const entity = work.options.item.entity;
  const type = work.options.types ? work.reader.table(work.options.types.entity).get(typeId) : undefined;
  const missing = (what: string): never => refuse(matrixRefusal('MX_NO_ITEM_FOR', { type: typeName(work, type), what, variant: mode.kind }));
  const modeField = mode.field ? (fields as unknown as Record<string, string | undefined>)[mode.field] ?? mode.field : '';

  if (mode.kind === 'text') {
    // R-SMX-46: nothing is created from a text.
    const text = textFromCell(typed, live.options.words);
    if (!item) return text === '' ? undefined : missing(mode.label);
    w.update(entity, item.id, { [modeField]: text === '' ? null : text });
    return;
  }
  if (mode.kind === 'lead') {
    // R-SMX-47 (Smx_LeadTime.ApplyActivityEntry): the cell is looked at before the entry is judged.
    if (!fields.leadTime) return;
    const cleared = isBlank(typed);
    if (!item) return cleared ? undefined : missing(mode.label);
    // Empty = the item follows its type again.
    if (cleared) return void w.update(entity, item.id, { [fields.leadTime]: null });
    const days = parseLeadTime(typed, work.options.maxLeadTime);
    if (days === null) return refuse(matrixRefusal('MX_LEAD_INVALID'));
    // F-SMX-22: the default of the type typed again (F2 + Enter, a paste in place): the item keeps following its type.
    if (isBlank(item[fields.leadTime]) && parseLeadTime(defaultLeadOf(work, item), work.options.maxLeadTime) === days) return;
    w.update(entity, item.id, { [fields.leadTime]: days });
    return;
  }
  if (mode.kind === 'amount') return writeAmount(live, item, modeField, typed, missing);
  // R-SMX-43: a status before a date.
  const entry = classifyEntry(typed, (text) => resolveStatus(status, text), live.options.monthFirst);
  if (!item) {
    if (entry.kind === 'blank') return;
    if (entry.kind === 'invalid') return refuse(matrixRefusal('MX_NO_ITEM_YET'));
    // R-SMX-44: created by its first date or status; the rules of the store check the creation and seed its checklist.
    w.insert(entity, { ...lineValues(ctx, row), ...(fields.type ? { [fields.type]: typeId } : {}), ...(entry.kind === 'status' ? { [fields.status]: entry.status } : { [fields.end]: entry.date }) });
    live.created += 1;
    return;
  }
  if (entry.kind === 'status') return void w.update(entity, item.id, { [fields.status]: entry.status });
  const sub = work.options.subItems;
  if (mode.kind === 'deadline' && sub?.fields.end && !isClosed(status, item[fields.status])) {
    // R-SMX-45: the cell showed the date of a sub-item: the entry changes THAT date (Smx_Edit.ApplyTaskDeadline).
    const own = clean(item[fields.end]).slice(0, 10);
    const open = subItemsOf(work, item.id).filter((rec) => !isClosed(status, rec[sub.fields.status]) && !isBlank(rec[sub.fields.end!]));
    const first = open.sort((a, b) => clean(a[sub.fields.end!]).localeCompare(clean(b[sub.fields.end!])))[0];
    if (first && (own === '' || clean(first[sub.fields.end!]).slice(0, 10) < own)) {
      if (entry.kind === 'invalid') return refuse(matrixRefusal('MX_SUB_DEADLINE_INVALID'));
      w.update(sub.entity, first.id, { [sub.fields.end]: entry.kind === 'blank' ? null : entry.date });
      return;
    }
  }
  if (entry.kind === 'invalid') return refuse(matrixRefusal('MX_ENTRY_INVALID'));
  // R-SMX-64 (Smx_Delete.PastedBlankRefusal): a blank over a closed state keeps the date stored under it.
  if (entry.kind === 'blank' && isClosed(status, item[fields.status])) return blankOnState(live, entity);
  // R-SCH-26, F-SMX-20: a date typed keeps the start the item showed, its lead time follows. A date
  // written on a closed item reopens it: a rule of the store, the same for every door.
  w.update(entity, item.id, entry.kind === 'blank' ? { [fields.end]: null } : typedEnd(work, item, entry.date));
}

/**
 * R-SMX-48, R-SMX-49 (Smx_CostView.CheckCell): an amount typed in the cell of an item, the checks in
 * the order of the original - a date, a cell without item, the amount as it is shown (nothing to
 * write), a locked state, then the number itself. Empty = 0. The Delete key comes through here too.
 */
function writeAmount(live: Live, item: Rec | undefined, modeField: string, typed: unknown, missing: (what: string) => never): void {
  const { ctx, w, mode } = live;
  const work = ctx.work;
  const fields = work.options.item.fields;
  const entity = work.options.item.entity;
  const def = work.reader.entityDef(entity);
  const blank = isBlank(typed);
  const typedNumber = parseNumberInput(typed);
  // The amount is read by the rule of its field (the same as in the form): it is stored the way the field stores it.
  const read = def && !blank ? readField(def, modeField, clean(typed), { lists: work.lists, monthFirst: live.options.monthFirst }) : { ok: true as const, value: 0 };
  const unreadable = !read.ok || (!typedNumber.ok && typedNumber.reason !== 'empty');
  // R-SMX-48 (Dom_CostView.FormatRefusal): a percentage, then a date, is no amount - whatever a number reader would make of it.
  if (clean(typed).includes('%')) return refuse(matrixRefusal('MX_AMOUNT_PERCENT'));
  if (unreadable && classifyEntry(typed, () => undefined, live.options.monthFirst).kind === 'date') return refuse(matrixRefusal('MX_AMOUNT_DATE'));
  if (!item) return blank ? undefined : missing(mode.label);
  const amount = read.ok && typeof read.value === 'number' ? read.value : 0;
  // R-SMX-49: a locked cost names the tool that changes it: the spread of the item, else its form.
  const budget = budgetContext(ctx.services, w);
  const cost = budget && isCostField(budget, modeField) ? costCell(budget, item) : undefined;
  // A cell typed as it was shown changes nothing, locked or not.
  if (!unreadable && !blank && amount === (cost ? cost.value : item[modeField])) return;
  const tool = cost?.tool ? { tool: cost.tool, item: item.id } : {};
  if (isClosed(statusContext(work), item[fields.status])) return refuse(matrixRefusal('MX_AMOUNT_CLOSED', { state: clean(item[fields.status]), ...tool }));
  if (cost?.state === 'converted' && !cost.manual) return refuse(matrixRefusal('MX_AMOUNT_CONVERTED', { currency: cost.currency, project: cost.projectCurrency, ...tool }));
  if (cost?.manual) return refuse(matrixRefusal('MX_AMOUNT_MANUAL', { ...tool }));
  if (unreadable) return refuse(matrixRefusal(!typedNumber.ok && typedNumber.reason === 'ambiguous' ? 'MX_AMOUNT_AMBIGUOUS' : 'MX_AMOUNT_INVALID', { value: clean(typed) }));
  if (amount < 0) return refuse(matrixRefusal('MX_AMOUNT_INVALID', { value: clean(typed) }));
  w.update(entity, item.id, { [modeField]: amount });
}

/** R-SMX-50: an entry in the cell of a sub-item; a missing one is created under its item. */
function writeSub(live: Live, row: Rec, typeId: string, title: string, typed: unknown): void {
  const { ctx, w, mode } = live;
  const work = ctx.work;
  const sub = work.options.subItems;
  if (!sub) return;
  if (mode.kind === 'lead') return refuse(matrixRefusal('MX_SUB_NO_LEAD'));
  if (mode.kind === 'amount') return refuse(matrixRefusal('MX_SUB_NO_AMOUNT'));
  const status = statusContext(work);
  const fields = work.options.item.fields;
  const text = mode.kind === 'text' ? textFromCell(typed, live.options.words) : '';
  const entry = mode.kind === 'text' ? undefined : classifyEntry(typed, (value) => resolveStatus(status, value), live.options.monthFirst);
  const item = itemOfType(work, { level: ctx.level, id: row.id }, typeId);
  let found = item ? subItemsOf(work, item.id).find((rec) => clean(rec[sub.fields.title]).toLowerCase() === title.toLowerCase()) : undefined;
  if (entry?.kind === 'invalid') return refuse(matrixRefusal('MX_ENTRY_INVALID'));
  let created = false;
  if (!found) {
    if (entry ? entry.kind === 'blank' : text === '') return;
    const type = work.options.types ? work.reader.table(work.options.types.entity).get(typeId) : undefined;
    if (!item) return refuse(matrixRefusal('MX_SUB_NO_ITEM', { type: typeName(work, type), title }));
    found = w.insert(sub.entity, { [sub.fields.parent]: item.id, [sub.fields.title]: title, [sub.fields.status]: defaultStatus(status) });
    created = true;
    live.created += 1;
  }
  const parentClosed = item !== undefined && isClosed(status, item[fields.status]);
  const reopenParent = (): void => {
    if (item && parentClosed) w.update(work.options.item.entity, item.id, { [fields.status]: reopenStatus(status) });
  };
  if (!entry) {
    const modeField = mode.field ?? 'comments';
    w.update(sub.entity, found.id, { [modeField]: text === '' ? null : text });
    // Only a sub-item CREATED by its text reopens its item.
    if (created) reopenParent();
    return;
  }
  if (entry.kind === 'blank') {
    if (isClosed(status, found[sub.fields.status])) return blankOnState(live, sub.entity);
    return void (sub.fields.end && w.update(sub.entity, found.id, { [sub.fields.end]: null }));
  }
  if (entry.kind === 'status') {
    // R-SMX-50 (Smx_Write.TaskEntry): ANY closing status typed here stamps the completion date left empty (the form stamps "done" only).
    const closes = isClosed(status, entry.status);
    const stamp = closes && sub.fields.completedOn && isBlank(found[sub.fields.completedOn]) ? { [sub.fields.completedOn]: todayOf(ctx.services, work) } : {};
    w.update(sub.entity, found.id, { [sub.fields.status]: entry.status, ...stamp });
    if (!closes) reopenParent();
    return;
  }
  if (!sub.fields.end) return;
  // A date: a closed sub-item is open again, and so is its closed item.
  w.update(sub.entity, found.id, { [sub.fields.end]: entry.date, ...(isClosed(status, found[sub.fields.status]) ? { [sub.fields.status]: reopenStatus(status) } : {}) });
  reopenParent();
}

const conflictKey = (ctx: MatrixContext, row: Rec, column: FixedColumn): string | undefined => {
  if (column.role && !column.entity) return undefined;
  if (column.role?.pick) return `role|${row.id}|${column.role.role}`;
  const owner = fixedOwner(ctx, column, { id: row.id, record: row });
  return owner ? `${owner.entity}|${owner.rec.id}|${owner.field.key}` : undefined;
};

/** Applies the entries of one gesture. Reads the workspace as it is inside the transaction: a cell may rest on what an earlier one created. */
/** R-SMX-57: the pair of ordered dates a typed cell belongs to, when the gesture leaves it out of order. */
function brokenOrder(ctx: MatrixContext, entry: MatrixEntry): { id: string; refusal: Refusal } | undefined {
  if (entry.target.kind !== 'fixed' || ctx.options.orders.length === 0) return undefined;
  const column = columnByCode(ctx.options, entry.target.code);
  const order = column?.entity ? ctx.options.orders.find((candidate) => candidate.entity === column.entity && (candidate.start === column.field || candidate.end === column.field)) : undefined;
  const row = ctx.work.reader.table(ctx.level.entity).get(entry.target.rowId);
  const owner = column && order && row ? fixedOwner(ctx, column, { id: row.id, record: row }) : undefined;
  if (!order || !owner) return undefined;
  const [start, end] = [clean(owner.rec[order.start]), clean(owner.rec[order.end])];
  if (start === '' || end === '' || start <= end) return undefined;
  const label = (key: string): string => owner.def.fields.find((field) => field.key === key)?.label ?? key;
  return {
    id: `${owner.entity}|${owner.rec.id}|${order.start}`,
    refusal: matrixRefusal('MX_DATE_ORDER', { record: clean(owner.rec[owner.def.businessKey?.[0] ?? '']) || recordTitle(owner.def, owner.rec), startLabel: label(order.start), endLabel: label(order.end), start, end }),
  };
}

export function applyEntries(ctx: MatrixContext, entries: readonly MatrixEntry[], options: EntryOptions): EntryReport {
  const store = ctx.services.store;
  const mode = modeByKey(ctx.options.modes, options.mode);
  const refusals: EntryRefused[] = [];
  const rowOf = (id: string): Rec | undefined => ctx.work.reader.table(ctx.level.entity).get(id);
  let remaining: MatrixEntry[] = [];

  // R-SMX-48: in a mode of amounts, a gesture is all or nothing, and the amounts are typed apart from the fixed columns.
  const grid = entries.filter((entry) => entry.target.kind !== 'fixed');
  const allOrNothing = mode.kind === 'amount' && grid.length > 0;
  if (allOrNothing && grid.length !== entries.length) {
    return { written: 0, created: 0, refusals: entries.map((entry) => ({ target: entry.target, refusal: matrixRefusal('MX_AMOUNT_APART') })) };
  }

  // R-SMX-56: a record shown on several rows that receives several values keeps its own.
  const asked = new Map<string, Set<string>>();
  const keyOf = new Map<MatrixEntry, string>();
  for (const entry of entries) {
    if (entry.target.kind !== 'fixed') continue;
    const row = rowOf(entry.target.rowId);
    const column = columnByCode(ctx.options, entry.target.code);
    const key = row && column ? conflictKey(ctx, row, column) : undefined;
    if (!key) continue;
    keyOf.set(entry, key);
    asked.set(key, (asked.get(key) ?? new Set()).add(clean(entry.value)));
  }
  for (const entry of entries) {
    const key = keyOf.get(entry);
    const values = key ? asked.get(key)! : undefined;
    if (entry.target.kind === 'fixed' && values && values.size > 1) {
      const column = columnByCode(ctx.options, entry.target.code)!;
      refusals.push({ target: entry.target, refusal: matrixRefusal('MX_CONFLICT', { column: column.header, record: key!.split('|')[1], values: Array.from(values).map((value) => `'${value}'`).join(', ') }) });
    } else remaining.push(entry);
  }

  for (let attempt = entries.length; attempt >= 0 && remaining.length > 0; attempt--) {
    let current: MatrixEntry | undefined;
    let together: MatrixEntry[] = [];
    let created = 0;
    const result = store.tryTx(options.gesture, (w) => {
      const live: Live = { ctx: withReader(ctx, w), w, mode, options, created: 0 };
      for (const entry of remaining) {
        current = entry;
        const target = entry.target;
        if (target.kind === 'total') refuse(matrixRefusal('MX_TOTAL'));
        const row = w.table(ctx.level.entity).get(target.rowId);
        if (!row) continue;
        if (target.kind === 'fixed') {
          const column = columnByCode(ctx.options, target.code);
          if (column) writeFixed(live.ctx, w, row, column, entry.value);
        } else if (target.kind === 'item') writeItem(live, row, target.typeId, entry.value);
        else if (target.kind === 'sub') writeSub(live, row, target.typeId, target.title, entry.value);
      }
      // R-SMX-57: the pairs of dates that stay in order, on the values the gesture leaves; both cells are refused.
      for (const entry of remaining) {
        const broken = brokenOrder(live.ctx, entry);
        if (!broken) continue;
        current = entry;
        together = remaining.filter((other) => brokenOrder(live.ctx, other)?.id === broken.id);
        refuse(broken.refusal);
      }
      current = undefined;
      created = live.created;
      return w.gesture.id;
    });
    if (result.ok) return { written: remaining.length, created, refusals, gestureId: result.value };
    const culprit = current;
    if (!culprit || allOrNothing) {
      // Not about one cell (a read-only workspace, a rule of the whole), or a gesture that is all or nothing.
      const first = culprit ?? remaining[0]!;
      refusals.push({ target: first.target, refusal: result.refusal });
      return { written: 0, created: 0, refusals };
    }
    const culprits = together.includes(culprit) ? together : [culprit];
    for (const entry of culprits) refusals.push({ target: entry.target, refusal: result.refusal });
    remaining = remaining.filter((entry) => !culprits.includes(entry));
  }
  return { written: 0, created: 0, refusals };
}
