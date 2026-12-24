// The command palette as data: what it offers and how a typed text narrows
// it. Pure: the component draws the result and runs what is chosen.
import { foldText } from '../../domain/records/listing';

export type PaletteKind = 'record' | 'navigate' | 'command' | 'create';

export interface PaletteItem {
  /** Unique among the items offered. */
  id: string;
  kind: PaletteKind;
  title: string;
  /** Said after the title: the kind of record, the project it belongs to. */
  subtitle?: string;
  /** Other words the item answers to (code, id). */
  keywords?: string;
  shortcut?: string;
  /** Why the command cannot run now: the item is shown greyed, with the reason. */
  disabled?: string;
}

export interface PaletteGroup {
  kind: PaletteKind;
  items: PaletteItem[];
}

/** Order of the groups when nothing is typed, and at equal relevance. */
export const KIND_ORDER: readonly PaletteKind[] = ['create', 'navigate', 'command', 'record'];

/**
 * How well an item answers the words typed (0 = it does not): every word
 * must be found; a title that starts with the text beats a word that starts
 * with it, which beats a match inside a word or in the keywords.
 */
export function paletteScore(item: PaletteItem, query: string): number {
  const words = foldText(query).split(/\s+/).filter((word) => word.length > 0);
  if (words.length === 0) return 1;
  const title = foldText(item.title);
  const rest = foldText(`${item.subtitle ?? ''} ${item.keywords ?? ''}`);
  let score = 0;
  for (const word of words) {
    if (title.startsWith(word)) score += 8;
    else if (new RegExp(`(^|[^\\p{L}\\p{N}])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'u').test(title)) score += 5;
    else if (title.includes(word)) score += 3;
    else if (rest.includes(word)) score += 1;
    else return 0;
  }
  if (title === foldText(query).trim()) score += 4;
  return score;
}

/** The items that answer the text, the best first; without text, everything but the records. */
export function searchPalette(items: readonly PaletteItem[], query: string, limit = 40): PaletteItem[] {
  const typed = query.trim().length > 0;
  const scored = items
    .filter((item) => typed || item.kind !== 'record')
    .map((item, index) => ({ item, index, score: paletteScore(item, query) }))
    .filter((entry) => entry.score > 0);
  scored.sort((a, b) =>
    (typed ? b.score - a.score : 0) || KIND_ORDER.indexOf(a.item.kind) - KIND_ORDER.indexOf(b.item.kind) || a.index - b.index);
  return scored.slice(0, limit).map((entry) => entry.item);
}

/** Consecutive items of the same kind under one heading, the order kept. */
export function groupPalette(items: readonly PaletteItem[]): PaletteGroup[] {
  const groups: PaletteGroup[] = [];
  for (const item of items) {
    const last = groups[groups.length - 1];
    if (last && last.kind === item.kind) last.items.push(item);
    else groups.push({ kind: item.kind, items: [item] });
  }
  return groups;
}
