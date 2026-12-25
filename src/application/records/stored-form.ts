// Rules that run in every transaction, whatever writes (form, grid, pasted
// list, import), declared by the entity as plain options:
//  - a field with `options.storedAs: 'code'` keeps its value in the compared
//    form: upper case, no spaces ("new role" is stored NEWROLE, R-CFG-12);
//  - an entity with `options.keepOne: true` never loses its last record (a
//    catalogue the other records need: "At least one stage is needed", R-CFG-27).
import { itemName } from '../../domain/data/schema-index';
import type { StoreRule } from '../../domain/model/rules';
import { normalizeCode } from '../../domain/util/text';
import type { Store } from '../ports/store';

export function storedFormRule(): StoreRule {
  return {
    name: 'records.storedForm',
    onWrite(ctx) {
      for (const field of ctx.def.fields) {
        if (field.options?.storedAs !== 'code') continue;
        const value = ctx.after[field.key];
        if (typeof value !== 'string' || (ctx.before && ctx.before[field.key] === value)) continue;
        const stored = normalizeCode(value);
        if (stored !== value) ctx.set(field.key, stored === '' ? null : stored);
      }
    },
    onRemove(ctx) {
      if (ctx.def.options?.keepOne !== true) return;
      const others = ctx.reader.table(ctx.entity).all().filter((rec) => rec.id !== ctx.rec.id && !ctx.reader.isHidden(ctx.entity, rec.id));
      if (others.length > 0) return;
      const item = itemName(ctx.def);
      return { code: 'LAST_RECORD', entity: ctx.entity, id: ctx.rec.id, message: `At least one ${item} is needed.`, params: { item, variant: ctx.entity } };
    },
  };
}

/** Called once per workspace, before anything is written. */
export function installStoredForm(store: Pick<Store, 'addRule'>): void {
  store.addRule(storedFormRule());
}
