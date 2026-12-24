// A rule that runs in every transaction, whatever writes (form, grid, pasted
// list, import): a new record of an ordered catalogue that declares
// `options.autoPlace` takes its place by stage (R-CFG-19, C-CFG-24) or last
// in its parent (R-CFG-31).
import type { StoreRule } from '../../domain/model/rules';
import { sortFieldOf } from '../../domain/records/listing';
import { placementOf, placeOf, PLACEMENT_STEP, type PlacedRow, type PlacementOptions } from '../../domain/records/placement';
import { normalizeCode } from '../../domain/util/text';
import type { Reader } from '../../domain/model/reading';
import type { Store } from '../ports/store';

function ranks(reader: Reader, options: PlacementOptions): Map<string, number> {
  const { groupEntity, groupOrder } = options;
  if (!groupEntity || !groupOrder) return new Map();
  const groups = reader.table(groupEntity).all().filter((rec) => !reader.isHidden(groupEntity, rec.id))
    .sort((a, b) => Number(a[groupOrder] ?? 0) - Number(b[groupOrder] ?? 0));
  return new Map(groups.map((rec, index) => [normalizeCode(rec.id), index + 1]));
}

const orderOf = (value: unknown): number => (typeof value === 'number' ? value : 0);

/**
 * A record created WITHOUT an order is placed after the last record of its
 * stage (R-CFG-19); the records at or above a taken place move up by one. A
 * record created with an order (seed, import, restored file) keeps it.
 */
export function placementRule(): StoreRule {
  const pending = new WeakMap<object, number>();
  return {
    name: 'referentials.placement',
    onWrite(ctx) {
      const options = placementOf(ctx.def);
      const order = sortFieldOf(ctx.def)?.key;
      if (!options || !order || ctx.before || typeof ctx.after[order] === 'number') return;
      const stageRanks = ranks(ctx.reader, options);
      const { group, within } = options;
      const rankOf = (rec: Record<string, unknown>): number => (group ? stageRanks.get(normalizeCode(rec[group])) ?? 0 : 0);
      // Counted among the records of the same parent when the entity says so (the items of one template).
      const rows: PlacedRow[] = ctx.reader.table(ctx.entity).all()
        .filter((rec) => rec.id !== ctx.after.id && !ctx.reader.isHidden(ctx.entity, rec.id) && (!within || rec[within] === ctx.after[within]))
        .map((rec) => ({ order: orderOf(rec[order]), rank: rankOf(rec) }));
      const placed = placeOf(rows, rankOf(ctx.after), options.step ?? PLACEMENT_STEP);
      ctx.set(order, placed.order);
      if (placed.shiftFrom !== undefined) pending.set(ctx.gesture, placed.shiftFrom);
    },
    afterWrite(ctx) {
      const order = sortFieldOf(ctx.def)?.key;
      const shiftFrom = pending.get(ctx.gesture);
      if (!order || ctx.before || shiftFrom === undefined || ctx.after[order] !== shiftFrom) return;
      pending.delete(ctx.gesture);
      const others = ctx.reader.table(ctx.entity).all().filter((rec) => rec.id !== ctx.after.id && orderOf(rec[order]) >= shiftFrom)
        .sort((a, b) => orderOf(b[order]) - orderOf(a[order]));
      for (const rec of others) ctx.writer.update(ctx.entity, rec.id, { [order]: orderOf(rec[order]) + 1 });
    },
  };
}

/** Called once per workspace, before anything is written. */
export function installPlacement(store: Pick<Store, 'addRule'>): void {
  store.addRule(placementRule());
}
