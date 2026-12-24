// F-DAT-18, R-DAT-83 (Dat_Corrections.RepointKeys, RepointLines): the journal of
// the corrections names the budget line it explains by its key, as it read when
// the correction was made. When the application renames that line (a type
// renamed, an item given another type or line, a line or one of the records it
// is named after renumbered), the key of the journal follows in the same
// transaction. Only the key changes: no line is added or removed, no amount,
// reason, author or date is touched.
import type { Reader, Table } from '../../domain/model/reading';
import type { Rec } from '../../domain/model/records';
import type { AfterWriteContext, StoreRule } from '../../domain/model/rules';
import { textOf } from '../../domain/util/text';
import { itemLabel, lineLabel, lineOf, rootIdOf, type LineRef } from '../../domain/work/model';
import type { WorkContext } from '../../domain/work/model';
import { budgetContext, type BudgetContext, type BudgetServices } from './context';

/** The data as they were before one record was written. */
function readerBefore(reader: Reader, entity: string, before: Rec): Reader {
  return {
    entityDef: (key) => reader.entityDef(key),
    isHidden: (key, id) => reader.isHidden(key, id),
    table: <T extends Rec = Rec>(key: string): Table<T> => {
      const table = reader.table<T>(key);
      if (key !== entity) return table;
      const swap = (rec: T): T => (rec.id === before.id ? (before as T) : rec);
      return {
        entity: table.entity,
        get: (id) => (id === before.id ? (before as T) : table.get(id)),
        all: (opts) => table.all(opts).map(swap),
        where: (pred, opts) => table.all(opts).map(swap).filter(pred),
        byKey: (values, opts) => table.byKey(values, opts),
        find: (field, value, opts) => table.find(field, value, opts).map(swap),
        count: (opts) => table.count(opts),
      };
    },
  };
}

/** The lines a written record names or carries: itself, the lines under it, the lines that reference it. */
function linesTouched(work: WorkContext, write: AfterWriteContext): LineRef[] {
  const found: LineRef[] = [];
  const add = (line: LineRef): void => {
    if (found.some((held) => held.level.key === line.level.key && held.id === line.id)) return;
    found.push(line);
    for (const below of work.levels) {
      if (below.parent !== line.level.key || !below.parentField) continue;
      for (const rec of work.reader.table(below.entity).find(below.parentField, line.id, { includeDeleted: true })) add({ level: below, id: rec.id });
    }
  };
  for (const level of work.levels) {
    if (level.entity === write.entity) add({ level, id: write.after.id });
    const def = work.reader.entityDef(level.entity);
    for (const field of def?.fields ?? []) {
      if (field.ref !== write.entity || level.entity === write.entity) continue;
      for (const rec of work.reader.table(level.entity).find(field.key, write.after.id, { includeDeleted: true })) add({ level, id: rec.id });
    }
  }
  return found;
}

function itemsTouched(work: WorkContext, write: AfterWriteContext, lines: readonly LineRef[]): Rec[] {
  const { item, types } = work.options;
  const table = work.reader.table(item.entity);
  const found = new Map<string, Rec>();
  if (write.entity === item.entity) found.set(write.after.id, write.after);
  if (types && write.entity === types.entity && item.fields.type) {
    for (const rec of table.find(item.fields.type, write.after.id, { includeDeleted: true })) found.set(rec.id, rec);
  }
  for (const line of lines) {
    if (!line.level.workItemField) continue;
    for (const rec of table.find(line.level.workItemField, line.id, { includeDeleted: true })) found.set(rec.id, rec);
  }
  return [...found.values()];
}

/** The journal follows the keys of its lines. Returns how many rows changed. */
export function followJournalKeys(ctx: BudgetContext, before: BudgetContext, write: AfterWriteContext): number {
  const journal = ctx.options.corrections;
  if (!journal || !ctx.work || !before.work || !write.before) return 0;
  if (!ctx.reader.entityDef(journal.entity) || ctx.reader.table(journal.entity).count() === 0) return 0;
  const itemField = ctx.options.ledger.dimensions.filter((dimension) => dimension.kind === 'item').map((dimension) => journal.fields.dimensions[dimension.key])[0];
  const lineFields = ctx.options.ledger.dimensions.filter((dimension) => dimension.kind === 'line').map((dimension) => journal.fields.dimensions[dimension.key]).filter((field): field is string => !!field);
  const lines = linesTouched(ctx.work, write);
  // Old key -> new key, by project: a key is only that of a line of its own project.
  const renamed = new Map<string, { items: Map<string, string>; lines: Map<string, string> }>();
  const ofProject = (id: string) => {
    if (!renamed.has(id)) renamed.set(id, { items: new Map(), lines: new Map() });
    return renamed.get(id)!;
  };
  const rootOfLine = (work: WorkContext, line: LineRef): string => {
    let at: LineRef | undefined = line;
    for (let guard = 0; at && guard < work.levels.length; guard++) {
      const parent = work.levels.find((level) => level.key === at!.level.parent);
      const rec = work.reader.table(at.level.entity).get(at.id);
      if (!parent || !at.level.parentField || !rec) return at.id;
      at = { level: parent, id: textOf(rec[at.level.parentField]) };
    }
    return at?.id ?? line.id;
  };
  for (const line of lines) {
    const was = lineLabel(before.work, line);
    const now = lineLabel(ctx.work, line);
    if (was !== now && was !== '') ofProject(rootOfLine(ctx.work, line)).lines.set(was, now);
  }
  for (const item of itemsTouched(ctx.work, write, lines)) {
    const old = item.id === write.after.id && write.entity === ctx.work.options.item.entity ? write.before : item;
    const was = itemLabel(before.work, old);
    const now = itemLabel(ctx.work, item);
    if (was === now || was === '') continue;
    ofProject(rootIdOf(ctx.work, item)).items.set(was, now);
    // An item moved to another line: the journal names both keys.
    const from = lineOf(before.work, old);
    const to = lineOf(ctx.work, item);
    if (from && to && lineLabel(before.work, from) !== lineLabel(ctx.work, to)) ofProject(rootIdOf(ctx.work, item)).lines.set(`${was}\u0000`, lineLabel(ctx.work, to));
  }
  let changed = 0;
  for (const [projectId, keys] of renamed) {
    for (const rec of ctx.reader.table(journal.entity).find(journal.fields.project, projectId)) {
      const patch: Record<string, unknown> = {};
      const item = itemField ? textOf(rec[itemField]) : '';
      const movedLine = keys.lines.get(`${item}\u0000`);
      if (itemField && keys.items.has(item)) patch[itemField] = keys.items.get(item);
      for (const field of lineFields) {
        const held = textOf(rec[field]);
        if (keys.lines.has(held)) patch[field] = keys.lines.get(held);
        else if (movedLine !== undefined && held !== '' && lineFields.length === 1) patch[field] = movedLine;
      }
      if (Object.keys(patch).length === 0) continue;
      write.writer.update(journal.entity, rec.id, patch);
      changed += 1;
    }
  }
  return changed;
}

export function journalFollowRule(services: BudgetServices): StoreRule {
  return {
    name: 'budget.journalFollows',
    afterWrite(write) {
      if (!write.before || write.gesture.system) return;
      const ctx = budgetContext(services, write.reader);
      if (!ctx?.options.corrections || !ctx.work || write.entity === ctx.options.corrections.entity || write.entity === ctx.options.ledger.entity) return;
      const before = budgetContext(services, readerBefore(write.reader, write.entity, write.before));
      if (before) followJournalKeys(ctx, before, write);
    },
  };
}
