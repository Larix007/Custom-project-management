// What the dialogs of the work feature show: a tiny observable, set by the commands and read by the overlay.
export interface WorkDialogState { levelChange?: { typeId: string }; /** F-SCH-40: the subset value of several lines at once. */ subset?: { ids: string[] } }

let state: WorkDialogState = {};
const listeners = new Set<() => void>();

export const workDialogs = {
  get: (): WorkDialogState => state,
  set(next: WorkDialogState): void {
    state = next;
    for (const listener of [...listeners]) listener();
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
};
