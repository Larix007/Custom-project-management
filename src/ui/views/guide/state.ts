// What the guide shows and what happened in this opening of it: a tiny
// observable, set by the commands and read by the overlay. Nothing here is
// stored: the answers and what was set aside live in the workspace.
export interface GuideUiState {
  open: boolean;
  step: string;
  /** Raised by the actions that ran (an import), steps shown: read by the predicates of the pack. */
  flags: string[];
  /** R-CFG-40: the lines the guide gave by itself (project|subject): never given again in this opening. */
  tried: string[];
  /** What the step did when it opened, said while it stays. */
  result?: { step: string; text: string };
  visited: string[];
  /** The ids each list held when the guide opened: what is not among them is "New" (R-CFG-38). */
  baseline: Record<string, string[]>;
  /** New or All, kept from page to page once the user chose. */
  filter?: 'new' | 'all';
  dialog?: { kind: 'dates' | 'lines' | 'suppliers'; projectId?: string; ids?: string[] };
  /** R-CFG-45: the line selected in a derived list (its key) and the part of its record it names ('' none). */
  line?: { step: string; id: string; part: string };
}

const CLOSED: GuideUiState = { open: false, step: '', flags: [], tried: [], visited: [], baseline: {} };
let state: GuideUiState = CLOSED;
const listeners = new Set<() => void>();

export const guideUi = {
  get: (): GuideUiState => state,
  set(patch: Partial<GuideUiState>): void {
    state = { ...state, ...patch };
    for (const listener of [...listeners]) listener();
  },
  close(): void { guideUi.set({ open: false, dialog: undefined }); },
  reset(): void { state = CLOSED; },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
};
