// What the screens of the breakdown share: which rows are folded (the Tasks
// grid and the WBS diagram fold the same tree), what is selected (the
// commands act on it), which dialog is open. Tiny observables: no screen
// knows the other.
import { useEffect, useState } from 'preact/hooks';
import type { OutlineServices } from '../../../application/outline/context';
import type { App } from '../../shell/app-model';

export interface OutlineSelection {
  projectId: string;
  /** Keys of the rows of the tree. */
  keys: string[];
  /** Why the rows cannot be restructured now (the grid is sorted or filtered); absent when they can. */
  blocked?: string;
}

export interface OutlineUi {
  selection: OutlineSelection | null;
  /** The dialog of the WBS scheme and of the roll-ups. */
  options: boolean;
  /** The mass change of the selected rows. */
  bulk: { projectId: string; keys: string[] } | null;
  /** The row the names typed in the add line go under; null: the end of the list. */
  under: { projectId: string; key: string } | null;
}

let state: OutlineUi = { selection: null, options: false, bulk: null, under: null };
const listeners = new Set<() => void>();
const folded = new Map<string, Set<string>>();
/** The projects whose Tasks grid hides the groups and the lines: their rows are numbered without them, on every screen of the breakdown. */
const flat = new Set<string>();

const emit = (): void => { for (const listener of [...listeners]) listener(); };

export const outlineUi = {
  get: (): OutlineUi => state,
  set(patch: Partial<OutlineUi>): void {
    state = { ...state, ...patch };
    emit();
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
  /** How the codes of a project are numbered on screen: without the tiers the Tasks grid hides. */
  numbering: (projectId: string): { tiers: boolean } => ({ tiers: !flat.has(projectId) }),
  setTiersShown(projectId: string, shown: boolean): void {
    if (flat.has(projectId) === !shown) return;
    if (shown) flat.delete(projectId); else flat.add(projectId);
    emit();
  },
  /** The folded rows of a project, by key. */
  folded: (projectId: string): ReadonlySet<string> => folded.get(projectId) ?? new Set(),
  setFolded(projectId: string, keys: Iterable<string>): void {
    folded.set(projectId, new Set(keys));
    emit();
  },
  toggle(projectId: string, key: string): void {
    const next = new Set(folded.get(projectId));
    if (!next.delete(key)) next.add(key);
    folded.set(projectId, next);
    emit();
  },
};

/** Redraws the component when the shared state of the breakdown changes. */
export function useOutlineUi(): OutlineUi {
  const [, redraw] = useState(0);
  useEffect(() => outlineUi.subscribe(() => redraw((n) => n + 1)), []);
  return state;
}

/** The services of the workspace, speaking the language of the interface. */
export function servicesOf(app: App): OutlineServices {
  const { store, config, settings, lists, clock, user } = app.ws;
  return { store, config, settings, lists, clock, user, i18n: { locale: app.locale, t: app.t, has: (key) => app.t(key) !== key } };
}
