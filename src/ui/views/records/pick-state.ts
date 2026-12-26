// What the "pick many" window shows (F-CFG-21): a tiny observable, set by the command that adds records to a
// list whose entity describes such a window, read by the overlay.
export interface PickManyState { entity: string; parentId: string }

let state: PickManyState | null = null;
const listeners = new Set<() => void>();

export const pickManyDialogs = {
  get: (): PickManyState | null => state,
  set(next: PickManyState | null): void {
    state = next;
    for (const listener of [...listeners]) listener();
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
};
