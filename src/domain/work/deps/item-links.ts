// The links between items, for a pack whose predecessors are items and not
// types of a catalogue. One rule says what a link may not do - an item
// waiting for itself, for the item that contains it or that it contains, or
// closing a loop - and serves the cell of the breakdown, a paste, the form,
// the drawer and an import alike: the store runs it on every write.
import type { Reader } from '../../model/reading';
import type { Rec, Refusal } from '../../model/records';
import { clean, fillTemplate } from '../../util/text';
import type { WorkContext } from '../model';
import { isRecursive } from '../options';

/** The sentences of these refusals; the breakdown says them with its own. */
export const ITEM_LINK_MESSAGES = {
  OUTLINE_DEP_UNKNOWN: "No row has the code '{code}'.",
  OUTLINE_DEP_SELF: "'{title}' cannot depend on itself.",
  OUTLINE_DEP_FAMILY: "'{title}' cannot depend on '{other}': one contains the other.",
  OUTLINE_DEP_LOOP: "'{title}' cannot depend on '{other}': '{other}' already depends on it.",
} as const;

export type ItemLinkRefusal = Refusal & { code: keyof typeof ITEM_LINK_MESSAGES };

function linkRefusal(code: keyof typeof ITEM_LINK_MESSAGES, params: Record<string, unknown>, field: string): ItemLinkRefusal {
  return { code, message: fillTemplate(ITEM_LINK_MESSAGES[code], params), params, field };
}

const MAX_WALK = 10000;

/**
 * The field that links an item to the items it waits for, when the pack links items to items (a
 * multi-reference to the item entity itself). A pack whose predecessors are types of a catalogue
 * has its own network rules (the work engine): undefined here.
 */
export function itemLinkField(ctx: WorkContext): string | undefined {
  const entity = ctx.options.item.entity;
  const fields = ctx.reader.entityDef(entity)?.fields ?? [];
  const links = (field: { kind: string; ref?: string }): boolean => field.kind === 'multiref' && field.ref === entity;
  const named = ctx.options.item.fields.predecessors;
  // The field the pack names, else the one field of an item that lists other items.
  if (named) return fields.some((field) => field.key === named && links(field)) ? named : undefined;
  return fields.find(links)?.key;
}

/** The ids a predecessors value holds, whatever its stored shape (a list, or a text of ids). */
export function linkedIds(value: unknown): string[] {
  const raw = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/[;,\s]+/) : [];
  const out: string[] = [];
  for (const part of raw) {
    const id = clean(part);
    if (id !== '' && !out.includes(id)) out.push(id);
  }
  return out;
}

function titleOf(ctx: WorkContext, rec: Rec | undefined, id: string): string {
  const field = ctx.options.item.fields.title;
  return (rec && field ? clean(rec[field]) : '') || id;
}

function ancestorsOf(reader: Reader, entity: string, parentField: string, id: string): Set<string> {
  const seen = new Set<string>();
  for (let current = clean(reader.table(entity).get(id)?.[parentField]); current !== '' && !seen.has(current);) {
    seen.add(current);
    current = clean(reader.table(entity).get(current)?.[parentField]);
  }
  return seen;
}

/**
 * What forbids an item to wait for these items: itself, an item that contains it or that it
 * contains (a summary and its own breakdown), or an item that already waits for it, directly or
 * through others (a loop). `item` holds at least its id; null when the links are sound.
 */
export function dependencyProblem(ctx: WorkContext, item: Pick<Rec, 'id'> & Record<string, unknown>, predecessors: readonly string[]): ItemLinkRefusal | null {
  const field = itemLinkField(ctx);
  if (!field) return null;
  const entity = ctx.options.item.entity;
  const table = ctx.reader.table(entity);
  const title = titleOf(ctx, table.get(item.id) ?? (item as Rec), item.id);
  const parentField = isRecursive(ctx.options) ? ctx.options.subItems!.fields.parent : undefined;
  const above = parentField ? ancestorsOf(ctx.reader, entity, parentField, item.id) : new Set<string>();
  // The parent being written may differ from the stored one.
  if (parentField && clean(item[parentField]) !== '') {
    above.clear();
    const parent = clean(item[parentField]);
    above.add(parent);
    for (const id of ancestorsOf(ctx.reader, entity, parentField, parent)) above.add(id);
  }
  for (const id of predecessors) {
    const other = table.get(id);
    const otherTitle = titleOf(ctx, other, id);
    if (id === item.id) return linkRefusal('OUTLINE_DEP_SELF', { title }, field);
    if (!other || ctx.reader.isHidden(entity, id)) return linkRefusal('OUTLINE_DEP_UNKNOWN', { code: id }, field);
    if (above.has(id) || (parentField && ancestorsOf(ctx.reader, entity, parentField, id).has(item.id))) {
      return linkRefusal('OUTLINE_DEP_FAMILY', { title, other: otherTitle }, field);
    }
    // A loop: walking back from the predecessor through what it waits for reaches the item.
    const seen = new Set<string>([id]);
    const queue = [id];
    for (let steps = 0; queue.length > 0 && steps < MAX_WALK; steps++) {
      const current = queue.shift()!;
      for (const next of linkedIds(table.get(current)?.[field])) {
        if (next === item.id) return linkRefusal('OUTLINE_DEP_LOOP', { title, other: otherTitle }, field);
        if (!seen.has(next)) { seen.add(next); queue.push(next); }
      }
    }
  }
  return null;
}
