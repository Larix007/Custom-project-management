// What a user arranged of the navigation (architecture § 8 bis D): the tabs
// of a project he shows and their order, the records he marked as favourites
// or pinned. Pure: stored as preferences.

export interface TabChoice {
  /** Ids of the tabs in the order the user wants; a tab he never placed keeps its delivered rank after them. */
  order: string[];
  hidden: string[];
}

export const NO_TAB_CHOICE: TabChoice = { order: [], hidden: [] };

export function readTabChoice(raw: unknown): TabChoice {
  const value = raw as Partial<TabChoice> | null | undefined;
  const texts = (list: unknown): string[] => (Array.isArray(list) ? list.filter((item): item is string => typeof item === 'string') : []);
  return { order: texts(value?.order), hidden: texts(value?.hidden) };
}

/** The tabs in the order of the user; hidden ones last when `withHidden`, left out otherwise. A tab that no longer exists is ignored. */
export function arrangeTabs<T extends { id: string }>(tabs: readonly T[], choice: TabChoice, withHidden = false): T[] {
  const rank = new Map(choice.order.map((id, index) => [id, index]));
  const hidden = new Set(choice.hidden);
  const ordered = tabs
    .map((tab, index) => ({ tab, rank: rank.get(tab.id) ?? choice.order.length + index }))
    .sort((a, b) => a.rank - b.rank)
    .map((item) => item.tab);
  const shown = ordered.filter((tab) => !hidden.has(tab.id));
  // A user never ends up with no tab at all.
  if (shown.length === 0) return ordered;
  return withHidden ? [...shown, ...ordered.filter((tab) => hidden.has(tab.id))] : shown;
}

/** Moves a tab earlier (-1) or later (+1) among the tabs given in their current order. */
export function moveTab(currentOrder: readonly string[], choice: TabChoice, id: string, delta: number): TabChoice {
  const order = currentOrder.slice();
  const from = order.indexOf(id);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= order.length) return choice;
  order.splice(to, 0, ...order.splice(from, 1));
  return { order, hidden: choice.hidden };
}

export function setTabHidden(choice: TabChoice, id: string, hidden: boolean): TabChoice {
  const rest = choice.hidden.filter((item) => item !== id);
  return { order: choice.order, hidden: hidden ? [...rest, id] : rest };
}

export interface Favourite {
  entity: string;
  id: string;
  /** Pinned: kept at the top, in the order they were pinned. */
  pinned?: boolean;
}

export function readFavourites(raw: unknown): Favourite[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const list: Favourite[] = [];
  for (const item of raw as Partial<Favourite>[]) {
    if (typeof item?.entity !== 'string' || typeof item.id !== 'string') continue;
    const key = `${item.entity}/${item.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    list.push({ entity: item.entity, id: item.id, ...(item.pinned === true ? { pinned: true } : {}) });
  }
  return list;
}

export function isFavourite(list: readonly Favourite[], entity: string, id: string): boolean {
  return list.some((item) => item.entity === entity && item.id === id);
}

export function isPinned(list: readonly Favourite[], entity: string, id: string): boolean {
  return list.some((item) => item.entity === entity && item.id === id && item.pinned === true);
}

/** Adds or removes a favourite; a new one goes at the end. */
export function toggleFavourite(list: readonly Favourite[], entity: string, id: string): Favourite[] {
  return isFavourite(list, entity, id)
    ? list.filter((item) => !(item.entity === entity && item.id === id))
    : [...list, { entity, id }];
}

/** Pins or unpins a record; pinning makes it a favourite. */
export function togglePinned(list: readonly Favourite[], entity: string, id: string): Favourite[] {
  if (!isFavourite(list, entity, id)) return [...list, { entity, id, pinned: true }];
  return list.map((item) => {
    if (item.entity !== entity || item.id !== id) return item;
    return item.pinned ? { entity, id } : { entity, id, pinned: true };
  });
}

/** Pinned records first, then the other favourites, each in the order they were added. */
export function orderedFavourites(list: readonly Favourite[]): Favourite[] {
  return [...list.filter((item) => item.pinned), ...list.filter((item) => !item.pinned)];
}
