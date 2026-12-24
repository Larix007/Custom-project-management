// What the dialogs of the referential screens show: a tiny observable, set by the commands and read by the overlay.
export interface ReferentialDialogState {
  usage?: { entity: string; id: string };
  merge?: { entity: string; id: string };
  paste?: { entity: string };
  transfer?: { entity: string };
  checks?: boolean;
}

let state: ReferentialDialogState = {};
const listeners = new Set<() => void>();

export const referentialDialogs = {
  get: (): ReferentialDialogState => state,
  set(next: ReferentialDialogState): void {
    state = next;
    for (const listener of [...listeners]) listener();
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
};
