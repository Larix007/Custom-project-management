// The lists of the guide: Search in every visible cell, "New" (what appeared
// since the guide opened) against "All", and what an empty list says
// (port of Dom_GuideLists.FilterRows, NewChosen, FilteredEmptyText, OneLine — R-CFG-38).

export type Say = (key: string, params?: Record<string, unknown>) => string;

export interface GuideRow { id: string; cells: readonly string[] }

/** A cell on one line: line breaks, tabs and no-break spaces become one space, runs of spaces are reduced. */
export function oneLine(text: string): string {
  return text.replace(/[\r\n\t\u00a0\u202f]+/g, ' ').replace(/ {2,}/g, ' ').trim();
}

/** The rows kept: those created in the session when `onlyNew`, then those whose cells hold the text typed (case aside). */
export function filterRows<T extends GuideRow>(rows: readonly T[], search: string, onlyNew: boolean, isNew: (id: string) => boolean): T[] {
  const wanted = search.trim().toLowerCase();
  return rows.filter((row) => (!onlyNew || isNew(row.id)) && (wanted === '' || row.cells.some((cell) => cell.toLowerCase().includes(wanted))));
}

/** New is chosen by default when the session created rows, else All; a choice the user made is kept from page to page. */
export function newChosen(choice: 'new' | 'all' | undefined, newCount: number): boolean {
  return choice === undefined ? newCount > 0 : choice === 'new';
}

/** What a list says when it shows nothing: the text of the page, nothing new yet, or nothing matches. */
export function filteredEmptyText(total: number, onlyNew: boolean, search: string, emptyText: string, nouns: { one: string; many: string }, say: Say): string {
  const text = search.trim();
  if (total === 0) return emptyText;
  if (text === '') {
    if (!onlyNew) return emptyText;
    return total === 1 ? say('guide.list.nothingNewOne', { item: nouns.one }) : say('guide.list.nothingNew', { count: total, items: nouns.many });
  }
  return say(onlyNew ? 'guide.list.noNewMatch' : 'guide.list.noMatch', { item: nouns.one, text });
}
