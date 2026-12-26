// A gesture is named once, in the language spoken when it was made, and the
// history keeps that name. Read later in the other language it is told again:
// the sentence it was made from is found among the texts of the other
// language, and said with the same parts. A name nothing recognises (typed by
// a user, made by an older version) stays as it is. Pure.

export interface RetellSource {
  /** The texts of the language that is NOT spoken, by key. */
  other: Record<string, string>;
  /** The texts of the language spoken, by key: a name already in it is left alone. */
  spoken: Record<string, string>;
  /** The words of the pack, from the other language to the one spoken (entities, fields, lists). */
  words: ReadonlyMap<string, string>;
  /** Says a text in the language spoken. */
  say(key: string, params: Record<string, unknown>): string;
}

interface Template {
  key: string;
  /** Its longest fixed part: what a name must hold before the whole is compared. */
  anchor: string;
  /** How many fixed letters it has: the most precise template wins. */
  weight: number;
  pattern: RegExp;
  holes: string[];
}

const HOLE = /\{(\w+)\}/;
/** A template with fewer fixed letters ("{label}: {name}") recognises anything: it tells nothing. */
const LEAST_LETTERS = 3;

const letters = (text: string): number => (text.match(/\p{L}/gu) ?? []).length;
const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function templateOf(key: string, text: string): Template | null {
  // A word that agrees with a count ({n|one|other}) is not read back.
  if (text.includes('|') && /\{\w+\|/.test(text)) return null;
  const parts = text.split(new RegExp(HOLE, 'g'));
  if (parts.length < 3) return null;
  const fixed = parts.filter((_, index) => index % 2 === 0);
  const holes = parts.filter((_, index) => index % 2 === 1);
  const weight = letters(fixed.join(''));
  if (weight < LEAST_LETTERS) return null;
  const anchor = fixed.reduce((best, part) => (part.length > best.length ? part : best), '');
  return { key, anchor, weight, holes, pattern: new RegExp(`^${fixed.map(escaped).join('([\\s\\S]+?)')}$`, 'u') };
}

const templatesOf = (texts: Record<string, string>): Template[] =>
  Object.entries(texts).flatMap(([key, text]) => templateOf(key, text) ?? []).sort((a, b) => b.weight - a.weight);

function matched(templates: readonly Template[], text: string): { template: Template; parts: string[] } | null {
  for (const template of templates) {
    if (!text.includes(template.anchor)) continue;
    const found = template.pattern.exec(text);
    if (found) return { template, parts: found.slice(1) };
  }
  return null;
}

/** Tells the names of the gestures in the language spoken; what it is asked twice is found once. */
export function createRetell(source: () => RetellSource): (text: string) => string {
  let built: { from: RetellSource; exact: Map<string, string>; spoken: Set<string>; other: Template[]; own: Template[] } | null = null;
  const told = new Map<string, string>();
  const index = () => {
    if (built) return built;
    const from = source();
    const exact = new Map<string, string>();
    for (const [key, text] of Object.entries(from.other)) if (!HOLE.test(text) && !exact.has(text)) exact.set(text, key);
    built = { from, exact, spoken: new Set(Object.values(from.spoken)), other: templatesOf(from.other), own: templatesOf(from.spoken) };
    return built;
  };
  const word = (text: string): string => {
    const { from, exact, spoken } = index();
    const own = from.words.get(text);
    if (own !== undefined) return own;
    const key = spoken.has(text) ? undefined : exact.get(text);
    return key === undefined ? text : from.say(key, {});
  };
  const tell = (text: string): string => {
    const whole = word(text);
    if (whole !== text) return whole;
    const { from, spoken, other, own } = index();
    if (spoken.has(text)) return text;
    const found = matched(other, text);
    if (!found) return text;
    // The same name reads as well, or better, in the language spoken: it was made in it.
    const already = matched(own, text);
    if (already && already.template.weight >= found.template.weight) return text;
    const params: Record<string, unknown> = {};
    found.template.holes.forEach((hole, at) => { params[hole] = hole === 'count' ? Number(found.parts[at]) : word(found.parts[at]!); });
    return from.say(found.template.key.replace(/_(one|other)$/, ''), params);
  };
  return (text) => {
    const known = told.get(text);
    if (known !== undefined) return known;
    const next = tell(text);
    told.set(text, next);
    return next;
  };
}
