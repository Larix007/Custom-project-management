// The labels of a pack in two languages (architecture § 8 bis D). A pack is
// written in ONE language — its reference wording, the one its tests assert —
// and may carry the translation of its labels into the other: by source text
// (one line serves every place that says the same) or by label key when one
// place wants its own words. `packLabels` walks every label a pack shows
// (entities, fields, levels, lists and their values, settings, views, the
// labels and messages it overrides, the texts of its features);
// `localizePack` gives the pack as a user of the other language reads it.
// What a workspace renames (its overrides) is laid over afterwards: the words
// of the users are never translated.
import type { ConfigPack, PackLocale, PackTranslation } from '../model/pack';

export interface PackLabel {
  /** Where the label is: `entities.task.fields.status.label`, `lists.STATUS.values.OPEN.label`, `labels.<text key>`. */
  key: string;
  text: string;
}

/** The properties that hold words a user reads, by part of the pack. */
const WORDS: Record<string, ReadonlySet<string>> = {
  entities: new Set(['label', 'labelPlural', 'help', 'group', 'message', 'subItemLabel', 'title', 'note']),
  levels: new Set(['label', 'labelPlural']),
  lists: new Set(['label', 'note']),
  settings: new Set(['label', 'help', 'group']),
  views: new Set(['label', 'family']),
  features: new Set([
    'label', 'labelPlural', 'help', 'title', 'text', 'hint', 'empty', 'summary', 'caption', 'closeCaption', 'startQuestion', 'remainingHeading',
    'requiredValue', 'dynamicLabel', 'note', 'message', 'subItemLabel', 'description', 'header', 'name', 'noun', 'nounPlural',
  ]),
};
/** Parts of the features that are data of the pack (sample records, headers of files read and pasted), not labels. */
const DATA = new Set(['demo', 'records', 'paste', 'headers', 'aliases', 'seeds', 'defaults']);
/** Where the columns of the files a pack reads are described: their labels are also the headers they are found by. */
const FILE_COLUMNS = 'features.imports.';
/** Features whose texts are already written in both languages by the pack (`{ fr, en }`). */
const BILINGUAL = new Set(['fr', 'en']);

/** A text a user reads, as opposed to a key or a code (`dueDate`, `PROJECT`, `#ADJUSTMENT`). */
export function isWording(text: string): boolean {
  if (!/\p{L}{2}/u.test(text)) return false;
  return !/^[a-z][A-Za-z0-9_.]*$/.test(text) && !/^[A-Z0-9_#.-]+$/.test(text);
}

type Visit = (key: string, text: string) => string | undefined;

const stepOf = (item: unknown, index: number): string => {
  if (item !== null && typeof item === 'object') {
    const named = item as { key?: unknown; id?: unknown; value?: unknown };
    for (const name of [named.key, named.id, named.value]) if (typeof name === 'string' && name !== '') return name;
  }
  return String(index);
};

/** Walks the labels of a part of the pack; `visit` may answer with the text to put in place (a copy is made on the way). */
function walk(node: unknown, path: string, prop: string, words: ReadonlySet<string>, visit: Visit): unknown {
  if (typeof node === 'string') return words.has(prop) && isWording(node) ? visit(path, node) ?? node : node;
  if (Array.isArray(node)) {
    let changed = false;
    const next = node.map((item, index) => {
      const mapped = typeof item === 'string' ? item : walk(item, `${path}.${stepOf(item, index)}`, prop, words, visit);
      if (mapped !== item) changed = true;
      return mapped;
    });
    return changed ? next : node;
  }
  if (node === null || typeof node !== 'object') return node;
  let copy: Record<string, unknown> | undefined;
  for (const [key, value] of Object.entries(node)) {
    if (DATA.has(key) || BILINGUAL.has(key)) continue;
    const mapped = walk(value, `${path}.${key}`, key, words, visit);
    if (mapped !== value) (copy ??= { ...(node as Record<string, unknown>) })[key] = mapped;
  }
  // A column a file is read by keeps its reference label among its headers: a file written in the language of the pack still maps by itself.
  const held = node as { label?: unknown; headers?: unknown };
  if (copy && path.startsWith(FILE_COLUMNS) && typeof held.label === 'string' && copy.label !== held.label) {
    copy.headers = [...(Array.isArray(held.headers) ? (held.headers as unknown[]) : []), held.label];
  }
  return copy ?? node;
}

const PARTS = ['entities', 'levels', 'lists', 'settings', 'views', 'features'] as const;

/** Every label the pack shows, with its key; the labels and messages it overrides come under `labels.<key>`. */
export function packLabels(pack: ConfigPack): PackLabel[] {
  const found: PackLabel[] = Object.entries(pack.labels).map(([key, text]) => ({ key: `labels.${key}`, text }));
  for (const part of PARTS) walk(pack[part], part, part, WORDS[part]!, (key, text) => void found.push({ key, text }));
  return found;
}

/** The translation of one label: the words given for its key, else those given for its text. */
export function translationOf(translation: PackTranslation | undefined, label: PackLabel): string | undefined {
  return translation?.keys?.[label.key] ?? translation?.texts[label.text];
}

/**
 * The pack as a user of `locale` reads it. A pack read in its own language is
 * returned as it is. A text the pack overrides without translating it leaves
 * the place to the text of the engine in that language when the engine has
 * one (`engineHas`); a label with no translation keeps its reference wording.
 */
export function localizePack(pack: ConfigPack, locale: PackLocale, engineHas: (key: string) => boolean = () => false): ConfigPack {
  if (locale === pack.locale) return pack;
  const translation = pack.translations?.[locale];
  const labels: Record<string, string> = {};
  for (const [key, text] of Object.entries(pack.labels)) {
    const translated = translationOf(translation, { key: `labels.${key}`, text });
    if (translated !== undefined) labels[key] = translated;
    else if (!engineHas(key)) labels[key] = text;
  }
  const next: ConfigPack = { ...pack, labels };
  if (!translation) return next;
  for (const part of PARTS) {
    (next as unknown as Record<string, unknown>)[part] = walk(pack[part], part, part, WORDS[part]!, (key, text) => translationOf(translation, { key, text }));
  }
  return next;
}

/** The labels of the pack with no words in `locale`: neither translated nor, for a text of the engine, written by the engine. */
export function untranslatedLabels(pack: ConfigPack, locale: PackLocale, engineHas: (key: string) => boolean = () => false): PackLabel[] {
  if (locale === pack.locale) return [];
  const translation = pack.translations?.[locale];
  return packLabels(pack).filter((label) => translationOf(translation, label) === undefined && !(label.key.startsWith('labels.') && engineHas(label.key.slice('labels.'.length))));
}
