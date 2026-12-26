// What the dialogs of the budget show: a tiny observable, set by the commands
// and read by the overlay. `servicesOf` gives the use cases the texts of the
// interface, so that a message is said in its language.
import type { BudgetServices } from '../../../application/budget/context';
import type { App } from '../../shell/app-model';

export interface BudgetDialogState {
  /** The spread tool of a work item; `total` when an amount was typed where it cannot be (R-SMX-49). */
  spread?: { itemId: string; total?: unknown };
  /**
   * The entry form: a new entry of a project, or the entries of the cell it was opened on (F-BUD-14).
   * `create` (F-BUD-13, Add Entry): a NEW entry on the line and the month of the cell — never the entry the cell holds.
   */
  entry?: { projectId: string; preset?: EntryPreset; create?: boolean };
  periods?: true;
  currencies?: true;
}

/** The cell the entry form is opened on: its scenario, its line and its month. */
export interface EntryPreset { scenario: string; dims: Record<string, string>; month: string }

let state: BudgetDialogState = {};
const listeners = new Set<() => void>();

export const budgetDialogs = {
  get: (): BudgetDialogState => state,
  set(next: BudgetDialogState): void {
    state = next;
    for (const listener of [...listeners]) listener();
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
};

/** The services of the workspace, speaking the language of the interface. */
export function servicesOf(app: App): BudgetServices {
  const { store, config, settings, lists, clock, user } = app.ws;
  return { store, config, settings, lists, clock, user, i18n: { locale: app.locale, t: app.t, has: (key) => app.t(key) !== key } };
}

/** The kind of view the budget screen is drawn with. */
export const PIVOT_VIEW = 'pivot';
