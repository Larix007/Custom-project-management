// The sections of a generated form: groups of fields and what a window puts
// between them (read-only lines, a list, buttons), in the order the host
// gives; and when a field counts as "left" for a live recalculation. Pure:
// the form only draws what these functions return.
import type { Draft } from './model';

export interface FormSection {
  /** `fields`: the group of fields whose key is `id`; anything else is drawn by the host. */
  kind: string;
  id: string;
  /** Over the label of the group; "" shows none. */
  title?: string;
  /** Columns of the grid of fields. */
  columns?: number;
  /** A line under the fields. */
  note?: string;
  /** The view of the form the section belongs to. */
  view?: string;
}

/** What the form holds, as its hooks read it. */
export interface FormState {
  /** The entries now, by field. */
  draft: Draft;
  /** The entries the form opened with. */
  opening: Draft;
  /** The fields the user typed in or picked since the form opened. */
  typed: ReadonlySet<string>;
  /** The values picked in the "one record per value" field of a creation. */
  many: readonly string[];
}

/**
 * The sections in the order drawn: those the host names, then the groups it does not name, as sections of fields.
 * Without a list from the host, the groups one after the other (the form as the entity describes it).
 */
export function orderedSections(sections: readonly FormSection[] | undefined, groups: readonly string[]): FormSection[] {
  const named = new Set((sections ?? []).filter((section) => section.kind === 'fields').map((section) => section.id));
  return [...(sections ?? []), ...groups.filter((group) => !named.has(group)).map((group): FormSection => ({ kind: 'fields', id: group }))];
}

const same = (a: unknown, b: unknown): boolean =>
  (Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((item, index) => item === b[index]) : a === b);

/** True when the entry of a field differs from the one it had when it was last left: something follows only then. */
export function leftField(leftWith: Draft, draft: Draft, key: string): boolean {
  return !same(leftWith[key], draft[key]);
}
