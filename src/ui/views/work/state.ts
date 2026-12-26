// What the dialogs of the work feature show: a tiny observable, set by the commands and read by the overlay.
export interface WorkDialogState {
  /** The type; and, when its form or its cell is being saved, the level typed, the other values, and what to call with the outcome (R-CFG-23). */
  levelChange?: { typeId: string; newLevel?: string; values?: Record<string, unknown>; done?: (saved: boolean) => void };
  /** F-SCH-38: the window that applies a template to a project; what is chosen already. */ applyTemplate?: { templateId?: string; projectId?: string };
  /** F-SCH-40: the subset value of several lines at once. */ subset?: { ids: string[] };
}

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
