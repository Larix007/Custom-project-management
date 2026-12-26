// The links between items (a pack whose predecessors are items) hold no loop:
// an item never waits for itself, for the item that contains it or that it
// contains, nor for one that already waits for it. The rule of the
// breakdown's cell, run by the store so that the form, the grid of the
// records, a paste and an import refuse the same links.
import { sameValue } from '../../domain/data/values';
import type { StoreRule } from '../../domain/model/rules';
import { dependencyProblem, itemLinkField, linkedIds } from '../../domain/work/deps/item-links';
import { contextOf, type WorkServices } from './context';

export function itemLinkRule(services: WorkServices): StoreRule {
  return {
    name: 'work.itemLinks',
    onWrite(write) {
      const ctx = contextOf(services, write.reader);
      if (!ctx || write.entity !== ctx.options.item.entity || write.gesture.asStored === true) return;
      const field = itemLinkField(ctx);
      if (!field || sameValue(write.before?.[field], write.after[field])) return;
      // A record that no longer exists is the affair of the references of the store.
      const known = linkedIds(write.after[field]).filter((id) => write.reader.table(write.entity).get(id) !== undefined && !write.reader.isHidden(write.entity, id));
      return dependencyProblem(ctx, write.after, known) ?? undefined;
    },
  };
}
