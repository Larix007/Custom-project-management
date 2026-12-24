// What the dialogs of the adjustments show: a tiny observable, set by the
// commands and by the cells of the Budget grid, read by the overlay. The
// services speak the language of the interface: a text of the adjustments the
// application does not know yet is read in their own dictionary (a pack label
// of the same key still wins: the application looks there first).
import type { BudgetServices } from '../../../application/budget/context';
import type { SubtotalCell, SubtotalWindow } from '../../../application/budget-adjust/group';
import { ADJUST_TEXTS } from '../../../application/budget-adjust/texts';
import type { TotalWindow } from '../../../application/budget-adjust/total';
import { fillTemplate } from '../../../domain/util/text';
import type { App } from '../../shell/app-model';

export interface AdjustDialogState {
  /** A total typed in the grid: its window (notes, type, reason). */
  ask?: { cell: SubtotalCell; window: SubtotalWindow | TotalWindow };
  /** The window of an adjustment of the computed total. */
  edit?: { projectId: string; id: string; fromList?: boolean };
  /** The list of the totals typed of a project. */
  list?: { projectId: string };
}

let state: AdjustDialogState = {};
const listeners = new Set<() => void>();

export const adjustDialogs = {
  get: (): AdjustDialogState => state,
  set(next: AdjustDialogState): void {
    state = next;
    for (const listener of [...listeners]) listener();
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
};

/** A translator that reads a dictionary of a feature when the application has no text for a key. */
export function wording(app: App, texts: { en: Record<string, string>; fr: Record<string, string> }): BudgetServices['i18n'] {
  const own = (key: string): string | undefined => texts[app.locale][key] ?? texts.en[key];
  const t = (key: string, params?: Record<string, unknown>): string => {
    const said = app.t(key, params);
    const text = said === key ? own(key) : undefined;
    return text === undefined ? said : fillTemplate(text, params ?? {});
  };
  return { locale: app.locale, t, has: (key) => app.t(key) !== key || own(key) !== undefined };
}

export function servicesOf(app: App): BudgetServices {
  const { store, config, settings, lists, clock, user } = app.ws;
  return { store, config, settings, lists, clock, user, i18n: wording(app, ADJUST_TEXTS) };
}
