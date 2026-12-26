// The options of the features of a pack (thresholds, levels of a tree,
// formats, planning options…), read as a flat list of editable values: any
// boolean, number or text of `pack.features` is changed in the workspace
// overrides and comes back to the delivered value in one click. Generic: no
// option is named here — a pack that adds one gets its editor for free.
import type { WorkspaceOverrides } from '../model/pack';
import type { Refusal } from '../model/records';

export type OptionKind = 'bool' | 'number' | 'text';
export type OptionPath = readonly (string | number)[];

/** One editable value of a feature. */
export interface OptionEntry {
  /** feature, key, then the way down to the value. */
  path: OptionPath;
  /** The way down, readable: "thresholds › warning", "levels › Stage › label". */
  name: string;
  kind: OptionKind;
  value: boolean | number | string;
  delivered: boolean | number | string | undefined;
  changed: boolean;
  /** Set when the value is an item of a list: where the list is, the rank of the item, how many it holds. */
  item?: OptionItemRef;
}

/** An item of a list of options: what moves, leaves, or is added after. */
export interface OptionItemRef { list: OptionPath; index: number; count: number }

/** A line of the editor: a list (items are added to it), an item made of several values, or one value. */
export type OptionRow =
  | { kind: 'list'; path: OptionPath; name: string; count: number }
  | { kind: 'item'; path: OptionPath; name: string; item: OptionItemRef }
  | { kind: 'value'; entry: OptionEntry };

export const OPTION_TEXT_MAX = 2000;
type Features = Record<string, unknown>;
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

const kindOf = (value: unknown): OptionKind | undefined => (typeof value === 'boolean' ? 'bool' : typeof value === 'number' ? 'number' : typeof value === 'string' ? 'text' : undefined);

/** How an element of a list is named in the way down: what identifies it, else its position. */
function elementName(value: unknown, index: number): string {
  if (isRecord(value)) {
    for (const key of ['label', 'name', 'title', 'header', 'id', 'key', 'code']) if (typeof value[key] === 'string' && value[key] !== '') return String(value[key]);
  }
  return String(index + 1);
}

function at(root: unknown, path: OptionPath): unknown {
  let node = root;
  for (const step of path) node = isRecord(node) || Array.isArray(node) ? (node as Record<string | number, unknown>)[step] : undefined;
  return node;
}

/** The features that hold at least one editable value, in the order of the pack. */
export function optionFeatures(effective: Features): string[] {
  return Object.keys(effective).filter((feature) => optionEntries({}, effective, feature).length > 0);
}

/** Every editable value of one feature, in the order the pack writes them. */
export function optionEntries(delivered: Features, effective: Features, feature: string): OptionEntry[] {
  const entries: OptionEntry[] = [];
  const walk = (node: unknown, path: (string | number)[], names: string[]): void => {
    const kind = kindOf(node);
    if (kind) {
      const before = at(delivered, path);
      const known = kindOf(before) === kind ? (before as boolean | number | string) : undefined;
      entries.push({ path: [...path], name: names.join(' › '), kind, value: node as boolean | number | string, delivered: known, changed: known !== node });
    } else if (Array.isArray(node)) node.forEach((item, index) => walk(item, [...path, index], [...names, elementName(item, index)]));
    else if (isRecord(node)) for (const [key, value] of Object.entries(node)) walk(value, [...path, key], [...names, key]);
  };
  const root = effective[feature];
  if (isRecord(root)) for (const [key, value] of Object.entries(root)) walk(value, [feature, key], [key]);
  return entries;
}

/** The lines of the editor of one feature: its values in the order of the pack, each list announced, each item of several values headed. */
export function optionRows(delivered: Features, effective: Features, feature: string): OptionRow[] {
  const rows: OptionRow[] = [];
  const walk = (node: unknown, path: (string | number)[], names: string[], item?: OptionItemRef): void => {
    const kind = kindOf(node);
    if (kind) {
      const before = at(delivered, path);
      const known = kindOf(before) === kind ? (before as boolean | number | string) : undefined;
      rows.push({ kind: 'value', entry: { path: [...path], name: names.join(' › '), kind, value: node as boolean | number | string, delivered: known, changed: known !== node, ...(item ? { item } : {}) } });
    } else if (Array.isArray(node)) {
      rows.push({ kind: 'list', path: [...path], name: names.join(' › '), count: node.length });
      node.forEach((child, index) => {
        const ref = { list: [...path], index, count: node.length };
        const childNames = [...names, elementName(child, index)];
        if (kindOf(child)) walk(child, [...path, index], childNames, ref);
        else {
          rows.push({ kind: 'item', path: [...path, index], name: childNames.join(' › '), item: ref });
          walk(child, [...path, index], childNames);
        }
      });
    } else if (isRecord(node)) for (const [key, value] of Object.entries(node)) walk(value, [...path, key], [...names, key]);
  };
  const root = effective[feature];
  if (isRecord(root)) for (const [key, value] of Object.entries(root)) walk(value, [feature, key], [key]);
  return rows;
}

/** The value held at a path of the features. */
export const optionAt = (features: Features, path: OptionPath): unknown => at(features, path);

/** A typed value read for an option of this kind; `undefined` when it cannot be one. */
export function readOption(kind: OptionKind, typed: string | boolean): boolean | number | string | undefined {
  if (kind === 'bool') return typeof typed === 'boolean' ? typed : undefined;
  const text = String(typed);
  if (kind === 'text') return text.length <= OPTION_TEXT_MAX ? text : undefined;
  const number = Number(text.trim().replace(',', '.'));
  return text.trim() !== '' && Number.isFinite(number) ? number : undefined;
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/**
 * Writes one value in the overrides: the top-level key of the feature is kept whole there (the
 * merge is one level deep), and leaves the overrides when it is back to what the pack delivers.
 */
export function setOption(draft: WorkspaceOverrides, delivered: Features, effective: Features, path: OptionPath, value: boolean | number | string): Refusal | null {
  const current = at(effective, path);
  if (kindOf(current) === undefined || kindOf(current) !== kindOf(value)) return { code: 'CONFIG_BAD_OPTION', message: 'This value does not suit the option.' };
  return setOptionNode(draft, delivered, effective, path, value);
}

/** Writes a value, a list or a group at a path that exists (a list changed as a whole: an item added, moved, removed). */
export function setOptionNode(draft: WorkspaceOverrides, delivered: Features, effective: Features, path: OptionPath, value: unknown): Refusal | null {
  const [feature, key, ...rest] = path;
  if (typeof feature !== 'string' || typeof key !== 'string' || at(effective, path) === undefined) return { code: 'CONFIG_UNKNOWN_OPTION', message: 'This option does not exist.' };
  const whole: unknown = JSON.parse(JSON.stringify(at(effective, [feature, key])));
  let next: unknown = value;
  if (rest.length > 0) {
    let node = whole as Record<string | number, unknown>;
    for (const step of rest.slice(0, -1)) node = node[step] as Record<string | number, unknown>;
    node[rest[rest.length - 1]!] = value;
    next = whole;
  }
  const features = { ...(draft.features ?? {}) };
  const mine = { ...(features[feature] ?? {}) };
  if (same(next, at(delivered, [feature, key]))) delete mine[key];
  else mine[key] = next;
  if (Object.keys(mine).length === 0) delete features[feature];
  else features[feature] = mine;
  if (Object.keys(features).length === 0) delete draft.features;
  else draft.features = features;
  return null;
}

export interface OptionChange { path: OptionPath; value: boolean | number | string }

/**
 * Several values in ONE gesture (a block pasted, a fill): each is written over what the ones
 * before it left, so two leaves of the same top-level key do not undo each other. One answer
 * per change: its refusal, or null when it is written.
 */
export function setOptions(draft: WorkspaceOverrides, delivered: Features, effective: Features, changes: readonly OptionChange[]): (Refusal | null)[] {
  const working = JSON.parse(JSON.stringify(effective)) as Features;
  return changes.map(({ path, value }) => {
    const problem = setOption(draft, delivered, working, path, value);
    if (problem) return problem;
    let node = working as unknown as Record<string | number, unknown>;
    for (const step of path.slice(0, -1)) node = node[step] as Record<string | number, unknown>;
    node[path[path.length - 1]!] = value;
    return null;
  });
}

/** Back to the delivered value of one option. */
export function resetOption(draft: WorkspaceOverrides, delivered: Features, effective: Features, path: OptionPath): Refusal | null {
  const before = at(delivered, path);
  const kind = kindOf(before);
  if (kind === undefined) return { code: 'CONFIG_NO_DELIVERED', message: 'The pack delivers no value for this option.' };
  return setOption(draft, delivered, effective, path, before as boolean | number | string);
}
