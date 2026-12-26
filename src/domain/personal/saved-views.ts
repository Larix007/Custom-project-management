// Saved views: a display state kept under a name for one screen (grid, report,
// Gantt…), personal to its owner or shared with the team (architecture
// § 8 bis D). Pure rules carried from the Tracker (R-SMX-76..80, R-SMX-82, R-SMX-83), without the
// limits a sheet imposed: a view keeps the whole state of the screen (filters,
// sort, groups, widths), it belongs to a user, and its name may hold any sign.
import { sameValue } from '../data/values';
import { refusal, type Rec, type Refusal } from '../model/records';

/** The id of the delivered view of every screen: reserved, never stored (R-SMX-76, C-SMX-17). */
export const DELIVERED_VIEW = '';
/** Its name in every language: no saved view may take it (R-SMX-77). */
export const RESERVED_VIEW_NAME = 'Standard';
/** A view name has 60 characters at most (C-SMX-18). */
export const VIEW_NAME_MAX = 60;

export type ViewScope = 'personal' | 'shared';

export interface SavedView {
  id: string;
  /** Key of the profile that made the view: only its owner changes it. */
  owner: string;
  scope: ViewScope;
  /** Key of the screen the view belongs to (a grid of an entity, a report…). */
  target: string;
  name: string;
  /** What the screen shows, as the screen serialises it: opaque here. */
  state: unknown;
  /** The view every user starts with on this screen, unless he chose his own. */
  workspaceDefault: boolean;
}

export function savedViewOf(rec: Rec): SavedView {
  return {
    id: rec.id, owner: String(rec.owner ?? ''), scope: rec.scope === 'shared' ? 'shared' : 'personal',
    target: String(rec.target ?? ''), name: String(rec.name ?? ''), state: rec.state ?? null,
    workspaceDefault: rec.workspaceDefault === true,
  };
}

const fold = (name: string): string => name.trim().replace(/\s+/g, ' ').toLowerCase();

/** The views a user sees on a screen: his own and the shared ones, by name. */
export function visibleViews(all: readonly SavedView[], target: string, user: string): SavedView[] {
  return all
    .filter((view) => view.target === target && (view.owner === user || view.scope === 'shared'))
    .sort((a, b) => fold(a.name).localeCompare(fold(b.name)) || a.id.localeCompare(b.id));
}

/**
 * Null when the name can be given to a view (R-SMX-77): required, not the
 * name of the delivered view in any language, 60 characters at most, unique
 * among the views the user sees on the screen whatever the case. The same
 * name may exist on another screen. `signs`: the characters a pack refuses in a name (the "|" of the Tracker, C-SMX-19).
 */
export function viewNameProblem(
  name: string, visible: readonly SavedView[], options: { exceptId?: string; reserved?: readonly string[]; signs?: readonly string[] } = {},
): Refusal | null {
  const wanted = fold(name);
  if (wanted.length === 0) return refusal('VIEW_NO_NAME', 'A view needs a name.');
  const reserved = [RESERVED_VIEW_NAME, ...(options.reserved ?? [])].map(fold);
  if (reserved.includes(wanted)) {
    return refusal('VIEW_RESERVED_NAME', `'${name.trim()}' is the default view of the screen: choose another name.`, { params: { name: name.trim() } });
  }
  if (name.trim().length > VIEW_NAME_MAX) {
    return refusal('VIEW_NAME_LONG', `A view name has ${VIEW_NAME_MAX} characters at most.`, { params: { max: VIEW_NAME_MAX } });
  }
  const sign = (options.signs ?? []).find((candidate) => candidate !== '' && name.includes(candidate));
  if (sign !== undefined) return refusal('VIEW_NAME_SIGN', `A view name cannot hold the character '${sign}'.`, { params: { sign } });
  if (visible.some((view) => view.id !== options.exceptId && fold(view.name) === wanted)) {
    return refusal('VIEW_NAME_TAKEN', `A view of this screen is already named '${name.trim()}'. Choose another name.`, { params: { name: name.trim() } });
  }
  return null;
}

/** Null when the user may change the view: the delivered one is never changed, another's view only by its owner. */
export function viewEditProblem(view: SavedView | undefined, user: string): Refusal | null {
  if (!view) {
    return refusal('VIEW_DELIVERED', 'Standard is the default view: it cannot be renamed, replaced or deleted. Use Save View As… to keep these settings under a name.');
  }
  if (view.owner !== user) {
    return refusal('VIEW_NOT_OWNER', `'${view.name}' belongs to another user: duplicate it to change your own copy.`, { params: { name: view.name } });
  }
  return null;
}

/**
 * The view a screen opens with: the one the user chose, else the default of
 * the workspace, else the delivered view. An absent or unknown choice is the
 * delivered view (R-SMX-76).
 */
export function startingView(visible: readonly SavedView[], chosen: string | undefined): string {
  if (chosen !== undefined && (chosen === DELIVERED_VIEW || visible.some((view) => view.id === chosen))) return chosen;
  return visible.find((view) => view.workspaceDefault && view.scope === 'shared')?.id ?? DELIVERED_VIEW;
}

/** True when what the screen shows differs from the view it applied: the "(modified)" mark (R-SMX-80). */
export function isViewModified(live: unknown, saved: unknown): boolean {
  return !sameValue(live, saved);
}

/** "Name (copy)", then "Name (copy 2)"…: a name no visible view has, within the length allowed. */
export function copyName(name: string, visible: readonly SavedView[], word = 'copy'): string {
  const taken = new Set(visible.map((view) => fold(view.name)));
  for (let n = 1; n < 1000; n++) {
    const suffix = n === 1 ? ` (${word})` : ` (${word} ${n})`;
    const candidate = name.trim().slice(0, VIEW_NAME_MAX - suffix.length) + suffix;
    if (!taken.has(fold(candidate))) return candidate;
  }
  return name;
}

/** What the manage dialog needs selected for each action (R-SMX-83). */
export function selectionProblem(action: 'one' | 'some', count: number): Refusal | null {
  if (action === 'one' && count !== 1) return refusal('VIEW_SELECT_ONE', 'Select exactly one view.');
  if (action === 'some' && count < 1) return refusal('VIEW_SELECT_SOME', 'Select at least one view.');
  return null;
}
