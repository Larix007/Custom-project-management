// The help of an application as DATA of its pack (`features.help`): topics
// written in a small Markdown, in one or several languages, grouped in
// sections, each naming the views and pages it explains. Nothing here knows a
// pack: the engine reads what it is given, tolerates what is missing, and
// answers three questions — which topics exist, which one explains where the
// user is, and whether the links of the texts lead somewhere.
import { linkTarget, linksOf, parseMarkdown } from './markdown';

/** A text in one language, or one per language ("fr", "en"). */
export type LocalText = string | { readonly [locale: string]: string | undefined };

/** A topic as a pack writes it. */
export interface HelpTopicData {
  id: string;
  /** Id of the section it is listed under. */
  section?: string;
  title: LocalText;
  /** The text, in the Markdown of `markdown.ts`. */
  body: LocalText;
  /** Words the search also finds the topic by (synonyms, former names). */
  keywords?: LocalText;
  /** Ids of the views of a project this topic explains (the "?" of the view opens it). */
  views?: readonly string[];
  /** Kinds of views it explains, for a view whose id names no topic. */
  kinds?: readonly string[];
  /** Pages of the application it explains ("projects", "settings"…). */
  pages?: readonly string[];
}

export interface HelpSectionData {
  id: string;
  title: LocalText;
}

/** What the user rewrote of a topic, or a topic of his own (kept in the workspace). */
export interface HelpCustomText {
  title?: LocalText;
  body?: LocalText;
  section?: string;
}

/** `pack.features.help`. */
export interface HelpFeature {
  /** The name of the guide ("User guide"). */
  title?: LocalText;
  /** The topic shown first. */
  home?: string;
  sections?: readonly HelpSectionData[];
  topics: readonly HelpTopicData[];
  /** Texts changed in the application, by topic id; a new id is a topic the user added. */
  custom?: { readonly [topic: string]: HelpCustomText | undefined };
}

/** A topic in the language asked for. */
export interface HelpTopic {
  id: string;
  section: string;
  title: string;
  body: string;
  keywords: string;
  views: readonly string[];
  kinds: readonly string[];
  pages: readonly string[];
  /** Rewritten or added in the application. */
  custom: boolean;
  /** Not delivered by the pack: added in the application. */
  added: boolean;
}

export interface HelpSection {
  id: string;
  title: string;
  topics: HelpTopic[];
}

export interface Help {
  title: string;
  home: string | undefined;
  sections: HelpSection[];
  topics: HelpTopic[];
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []);

/** The text in the language asked for, else in the fallback one, else in any. */
export function localText(value: unknown, locale: string, fallback?: string): string {
  if (typeof value === 'string') return value;
  if (!isRecord(value)) return '';
  for (const key of [locale, fallback, 'en', 'fr', ...Object.keys(value)]) {
    const found = key === undefined ? undefined : value[key];
    if (typeof found === 'string' && found.length > 0) return found;
  }
  return '';
}

/** Writes one language of a text without losing the others. */
export function withLocalText(current: unknown, locale: string, value: string): { [locale: string]: string } {
  const next: { [locale: string]: string } = {};
  if (isRecord(current)) for (const [key, text] of Object.entries(current)) if (typeof text === 'string') next[key] = text;
  next[locale] = value;
  return next;
}

export const OTHER_SECTION = '';

/**
 * The help of a pack in one language. Tolerant: a pack without help gives an
 * empty guide, a topic without id or text is left out, a section nobody
 * declared is shown under its id.
 */
export function readHelp(raw: unknown, locale: string, fallback?: string): Help {
  const feature = isRecord(raw) ? raw : {};
  const custom = isRecord(feature.custom) ? feature.custom : {};
  const topics: HelpTopic[] = [];
  const seen = new Set<string>();
  const say = (value: unknown): string => localText(value, locale, fallback);
  for (const item of Array.isArray(feature.topics) ? feature.topics : []) {
    if (!isRecord(item) || typeof item.id !== 'string' || item.id === '' || seen.has(item.id)) continue;
    const mine = isRecord(custom[item.id]) ? (custom[item.id] as Record<string, unknown>) : undefined;
    // A language the user did not rewrite keeps the delivered text.
    const own = (key: 'title' | 'body'): string | undefined => {
      const value = mine?.[key];
      if (typeof value === 'string') return value;
      return isRecord(value) && typeof value[locale] === 'string' ? (value[locale] as string) : undefined;
    };
    const title = own('title') ?? say(item.title);
    const body = own('body') ?? say(item.body);
    if (title === '' && body === '') continue;
    seen.add(item.id);
    topics.push({
      id: item.id, section: typeof item.section === 'string' ? item.section : OTHER_SECTION, title: title || item.id, body, keywords: say(item.keywords),
      views: strings(item.views), kinds: strings(item.kinds), pages: strings(item.pages), custom: own('title') !== undefined || own('body') !== undefined, added: false,
    });
  }
  for (const [id, value] of Object.entries(custom)) {
    if (seen.has(id) || !isRecord(value)) continue;
    const title = say(value.title);
    const body = say(value.body);
    if (title === '' && body === '') continue;
    seen.add(id);
    topics.push({ id, section: typeof value.section === 'string' ? value.section : OTHER_SECTION, title: title || id, body, keywords: '', views: [], kinds: [], pages: [], custom: true, added: true });
  }
  const sections: HelpSection[] = [];
  const byId = new Map<string, HelpSection>();
  for (const item of Array.isArray(feature.sections) ? feature.sections : []) {
    if (!isRecord(item) || typeof item.id !== 'string' || byId.has(item.id)) continue;
    const section: HelpSection = { id: item.id, title: say(item.title) || item.id, topics: [] };
    byId.set(item.id, section);
    sections.push(section);
  }
  for (const topic of topics) {
    let section = byId.get(topic.section);
    if (!section) {
      section = { id: topic.section, title: topic.section, topics: [] };
      byId.set(topic.section, section);
      sections.push(section);
    }
    section.topics.push(topic);
  }
  const home = typeof feature.home === 'string' && seen.has(feature.home) ? feature.home : topics[0]?.id;
  return { title: say(feature.title), home, sections: sections.filter((section) => section.topics.length > 0), topics };
}

/** Where the user is when he asks for help. */
export interface HelpContext {
  /** Id of the view of the project shown. */
  view?: string;
  /** Kind of that view ("grid", "gantt"…). */
  kind?: string;
  /** The page shown ("projects", "settings"…). */
  page?: string;
}

/**
 * The topic that explains where the user is: the one naming the view, else
 * its kind, else the page, else the first topic of the guide.
 */
export function topicFor(help: Help, context: HelpContext): HelpTopic | undefined {
  const { view, kind, page } = context;
  return (view ? help.topics.find((topic) => topic.views.includes(view)) : undefined)
    ?? (kind ? help.topics.find((topic) => topic.kinds.includes(kind)) : undefined)
    ?? (page ? help.topics.find((topic) => topic.pages.includes(page)) : undefined)
    ?? help.topics.find((topic) => topic.id === help.home);
}

/** True when a topic was written for this very place (not the fallback to the first page). */
export function hasTopicFor(help: Help, context: HelpContext): boolean {
  const found = topicFor(help, context);
  if (!found) return false;
  return (context.view !== undefined && found.views.includes(context.view)) || (context.kind !== undefined && found.kinds.includes(context.kind))
    || (context.page !== undefined && found.pages.includes(context.page));
}

export interface HelpProblem {
  topic: string;
  problem: 'DUPLICATE' | 'EMPTY' | 'BROKEN_LINK' | 'UNKNOWN_SECTION' | 'MISSING_LANGUAGE';
  detail: string;
}

/**
 * What is wrong in the help a pack delivers, for the tests of the packs: an
 * id written twice, an empty text, a link to a topic that does not exist, a
 * section nobody declared, a language left out.
 */
export function helpProblems(raw: unknown, locales: readonly string[]): HelpProblem[] {
  const problems: HelpProblem[] = [];
  const feature = isRecord(raw) ? raw : {};
  const items = (Array.isArray(feature.topics) ? feature.topics : []).filter(isRecord);
  const ids = new Set<string>();
  for (const item of items) {
    const id = String(item.id ?? '');
    if (id === '' || ids.has(id)) problems.push({ topic: id, problem: 'DUPLICATE', detail: id });
    ids.add(id);
  }
  const sections = new Set((Array.isArray(feature.sections) ? feature.sections : []).filter(isRecord).map((section) => String(section.id)));
  for (const item of items) {
    const id = String(item.id ?? '');
    if (typeof item.section === 'string' && !sections.has(item.section)) problems.push({ topic: id, problem: 'UNKNOWN_SECTION', detail: item.section });
    for (const locale of locales) {
      for (const key of ['title', 'body'] as const) {
        const value = item[key];
        const own = typeof value === 'string' ? value : isRecord(value) && typeof value[locale] === 'string' ? (value[locale] as string) : '';
        if (own.trim() === '') problems.push({ topic: id, problem: typeof value === 'string' || !isRecord(value) ? 'EMPTY' : 'MISSING_LANGUAGE', detail: `${key}.${locale}` });
      }
      for (const link of linksOf(parseMarkdown(localText(item.body, locale)))) {
        const target = linkTarget(link);
        if (target.kind === 'none' || (target.kind === 'topic' && !ids.has(target.topic))) problems.push({ topic: id, problem: 'BROKEN_LINK', detail: `${locale}: ${link}` });
      }
    }
  }
  if (typeof feature.home === 'string' && !ids.has(feature.home)) problems.push({ topic: feature.home, problem: 'BROKEN_LINK', detail: 'home' });
  return problems;
}
