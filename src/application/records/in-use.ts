// The store rule that keeps a record others still use (R-CFG-08): it runs in
// every transaction, whatever deletes — the list, a form, a mass gesture.
import type { StoreRule } from '../../domain/model/rules';
import { inUseRefusal } from '../../domain/records/in-use';
import type { Store } from '../ports/store';

export function inUseRule(): StoreRule {
  return {
    name: 'referentials.inUse',
    onSoftDelete: (deletion) => inUseRefusal(deletion.reader, deletion.def, deletion.rec) ?? undefined,
  };
}

/** Installed once per workspace, with the other rules of the store. */
export function installInUseGuard(store: Pick<Store, 'addRule'>): void {
  store.addRule(inUseRule());
}
