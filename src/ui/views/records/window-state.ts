// Which part of the window of a record is asked for (its form, one of its
// lists): a tiny observable, set by the commands and read by the drawer.
export interface WantedTab { entity: string; id: string; tab: string }

let wanted: WantedTab | null = null;
/** The list window that was on screen last, and when it left it. */
let left: (WantedTab & { at: number }) | null = null;
/** A window left this long ago at most is where the form that opens now was asked from (the same gesture). */
const SAME_GESTURE_MS = 400;
const listeners = new Set<() => void>();

export const drawerTabs = {
  /** The tab wanted for this record, read once. */
  take(entity: string, id: string): string | undefined {
    if (!wanted || wanted.entity !== entity || wanted.id !== id) return undefined;
    const tab = wanted.tab;
    wanted = null;
    return tab;
  },
  want(next: WantedTab): void {
    wanted = next;
    for (const listener of [...listeners]) listener();
  },
  /** A list window leaves the screen (its Add opened a form, the drawer closed). */
  leave(shown: WantedTab, now: number = Date.now()): void {
    left = { ...shown, at: now };
  },
  /** The list window a form opened at `openedAt` was asked from, if any: the one that left the screen in the same gesture. */
  origin(openedAt: number): WantedTab | undefined {
    return left && Math.abs(openedAt - left.at) <= SAME_GESTURE_MS ? { entity: left.entity, id: left.id, tab: left.tab } : undefined;
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
};

export const windowTab = (id: string): string => `window:${id}`;
