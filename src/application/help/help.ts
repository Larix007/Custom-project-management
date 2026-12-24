// The help use cases: read the guide of the pack in the language of the
// interface, and let the user rewrite a topic, add one of his own or come
// back to the delivered text. What he writes is kept in the workspace
// overrides (`features.help.custom`), one history entry per gesture; the
// delivered topics are never copied, so a newer pack still brings its texts.
import { ok, refused, type Result } from '../../domain/model/records';
import { readHelp, withLocalText, type Help, type HelpCustomText } from '../../domain/help';
import type { Services } from '../ports/services';

export const HELP_FEATURE = 'help';
export const TITLE_MAX = 120;

type Custom = Record<string, HelpCustomText>;
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The guide in one language (the pack's own language when a text has no other). */
export function helpOf(services: Services, locale: string): Help {
  return readHelp(services.config.feature<unknown>(HELP_FEATURE), locale, services.config.pack().locale);
}

/** The guide as the pack delivers it, whatever was rewritten in the workspace. */
export function deliveredHelp(services: Services, locale: string): Help {
  const delivered = services.config.delivered();
  return readHelp(delivered.features[HELP_FEATURE], locale, delivered.locale);
}

export interface HelpGestureTexts {
  edit: string;
  restore: string;
  add: string;
  remove: string;
  needTitle: string;
}

const named = (template: string, title: string): string => template.replace('{title}', title);

function writeCustom(services: Services, label: string, change: (custom: Custom) => void): Result<void> {
  return services.config.updateOverrides((draft) => {
    const features = { ...(draft.features ?? {}) };
    const mine = { ...(features[HELP_FEATURE] ?? {}) };
    const custom: Custom = isRecord(mine.custom) ? { ...(mine.custom as Custom) } : {};
    change(custom);
    if (Object.keys(custom).length > 0) mine.custom = custom;
    else delete mine.custom;
    if (Object.keys(mine).length > 0) features[HELP_FEATURE] = mine;
    else delete features[HELP_FEATURE];
    if (Object.keys(features).length > 0) draft.features = features;
    else delete draft.features;
    return null;
  }, { label });
}

/**
 * Rewrites the title and the text of a topic in ONE language; the other
 * languages keep what they had. A topic id the pack does not deliver adds a
 * topic of the user's own.
 */
export function saveTopicText(services: Services, input: { id: string; locale: string; title: string; body: string; section?: string }, texts: HelpGestureTexts): Result<void> {
  const title = input.title.trim().slice(0, TITLE_MAX);
  if (title === '') return refused({ code: 'HELP_TITLE_REQUIRED', message: texts.needTitle });
  const delivered = deliveredHelp(services, input.locale).topics.some((topic) => topic.id === input.id);
  const existing = helpOf(services, input.locale).topics.some((topic) => topic.id === input.id);
  return writeCustom(services, named(delivered || existing ? texts.edit : texts.add, title), (custom) => {
    const before = custom[input.id] ?? {};
    custom[input.id] = {
      ...before, title: withLocalText(before.title, input.locale, title), body: withLocalText(before.body, input.locale, input.body),
      ...(input.section !== undefined && !delivered ? { section: input.section } : {}),
    };
  });
}

/** Forgets what the user wrote of a topic: the delivered text comes back; a topic of his own is removed. */
export function restoreTopicText(services: Services, id: string, locale: string, texts: HelpGestureTexts): Result<void> {
  const current = helpOf(services, locale).topics.find((topic) => topic.id === id);
  if (!current || !current.custom) return ok(undefined);
  return writeCustom(services, named(current.added ? texts.remove : texts.restore, current.title), (custom) => {
    delete custom[id];
  });
}

/** A free id for a topic the user adds, from its title: "my-notes", "my-notes-2". */
export function newTopicId(help: Help, title: string): string {
  const base = title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'topic';
  const ids = new Set(help.topics.map((topic) => topic.id));
  if (!ids.has(base)) return base;
  let n = 2;
  while (ids.has(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}
