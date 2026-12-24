// What is said once per key and per session: the question of a budget under
// a purchase order (R-BUD-90), the offer to close a month (R-BUD-24), the
// cross-entity warnings that never block. The memory lives as long as the
// workspace is open; nothing is stored.
const said = new WeakMap<object, Set<string>>();

/** True the first time `key` is met for this workspace in the session; false afterwards. */
export function firstTime(owner: object, key: string): boolean {
  let keys = said.get(owner);
  if (!keys) said.set(owner, (keys = new Set()));
  if (keys.has(key)) return false;
  keys.add(key);
  return true;
}

export const alreadySaid = (owner: object, key: string): boolean => said.get(owner)?.has(key) ?? false;

export function forget(owner: object, prefix = ''): void {
  const keys = said.get(owner);
  if (!keys) return;
  for (const key of [...keys]) if (key.startsWith(prefix)) keys.delete(key);
}

/** A warning that does not block: shown once per key and session by whoever asks. */
export interface Warning {
  key: string;
  code: string;
  text: string;
}

/** The warnings not said yet, each marked as said. */
export const freshWarnings = (owner: object, warnings: readonly Warning[]): Warning[] => warnings.filter((warning) => firstTime(owner, `warn:${warning.key}`));
