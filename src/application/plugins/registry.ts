// A registry of plug-ins (architecture § 8 bis C): features register what
// they bring under an id, the rest of the application looks it up by id and
// never imports the feature. One instance per application, built by the
// composition root: no global state.

export interface Registry<T> {
  /** Registers an item; an id registered twice is a programming error. Returns how to take it back. */
  register(id: string, item: T): () => void;
  get(id: string): T | undefined;
  has(id: string): boolean;
  /** In registration order. */
  ids(): string[];
  entries(): [string, T][];
  values(): T[];
}

/** `what` names the items in the error of a double registration ("view kind", "widget"). */
export function createRegistry<T>(what: string): Registry<T> {
  const items = new Map<string, T>();
  return {
    register(id, item) {
      if (id.length === 0) throw new Error(`A ${what} needs an id.`);
      if (items.has(id)) throw new Error(`The ${what} '${id}' is registered twice.`);
      items.set(id, item);
      return () => {
        if (items.get(id) === item) items.delete(id);
      };
    },
    get: (id) => items.get(id),
    has: (id) => items.has(id),
    ids: () => Array.from(items.keys()),
    entries: () => Array.from(items.entries()),
    values: () => Array.from(items.values()),
  };
}
