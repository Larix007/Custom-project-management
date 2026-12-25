// R-SCH-60: after an import that brings items back (a project archive), those
// on a level their type does not have here are named in the report; nothing
// is converted for the user. The sentences are texts (`work.offLevel.*`): a
// pack words them its own way.
import type { Rec } from '../../domain/model/records';
import { offLevelGroups, offLevelNote, OFF_LEVEL_WORDS, type OffLevelGroup, type OffLevelWords } from '../../domain/work/off-level';
import type { KernelServices } from '../ports/services';
import { contextOf, type WorkServices } from './context';
import { levelPastHook } from './level-past';

/** R-SCH-60: the living items kept by `keep` (all when absent) that are off the level of their type, by type. */
export function offLevelItems(services: WorkServices, keep?: (item: Rec) => boolean): OffLevelGroup[] {
  const ctx = contextOf(services);
  if (!ctx) return [];
  const past = levelPastHook(services.store);
  const items = ctx.reader.table(ctx.options.item.entity).all().filter((item) => !keep || keep(item));
  return offLevelGroups(ctx, items, (item) => past?.isKept(ctx, item) === true);
}

/** The sentences of the note in the language of the workspace, as the pack words them. */
export function offLevelWords(services: Pick<KernelServices, 'i18n' | 'config'>): OffLevelWords {
  const { i18n } = services;
  const text = (key: string, fallback: string): string => (i18n.has(key) ? i18n.t(key, {}) : fallback);
  // `t` fills what it is given only: the parameters of the templates stay for the note to fill.
  const on = Object.fromEntries(services.config.pack().levels.filter((level) => i18n.has(`work.offLevel.on.${level.key}`)).map((level) => [level.key, i18n.t(`work.offLevel.on.${level.key}`, {})]));
  return {
    head: text('work.offLevel.head', OFF_LEVEL_WORDS.head), line: text('work.offLevel.line', OFF_LEVEL_WORDS.line), on,
    onLines: text('work.offLevel.onLines', OFF_LEVEL_WORDS.onLines), tail: text('work.offLevel.tail', OFF_LEVEL_WORDS.tail),
  };
}

/** R-SCH-60: the note of a report; '' when every item is on the level of its type. */
export function offLevelNotice(services: WorkServices & Pick<KernelServices, 'i18n'>, keep?: (item: Rec) => boolean): string {
  return offLevelNote(offLevelItems(services, keep), offLevelWords(services));
}
