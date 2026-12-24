// The archives of the workspace: the options of the pack, the tables of the
// perimeter and the words of the messages.
import { ARCHIVE_FEATURE, readArchiveOptions, type ArchiveOptions } from '../../domain/archive/options';
import { archiveEntities } from '../../domain/archive/perimeter';
import type { CodecWorld } from '../../domain/archive/tables';
import type { DocumentIssue } from '../../domain/archive/format';
import type { Refusal } from '../../domain/model/records';
import type { Reader } from '../../domain/model/reading';
import type { EntityDef } from '../../domain/model/schema';
import { fillTemplate } from '../../domain/util/text';
import type { I18n, KernelServices } from '../ports/services';
import { ARCHIVE_TEXTS } from './texts';

export type ArchiveServices = Pick<KernelServices, 'store' | 'config' | 'settings' | 'lists' | 'clock' | 'user' | 'i18n'>;

export interface ArchiveContext {
  options: ArchiveOptions;
  projectEntity: string;
  project: EntityDef;
  /** The tables of the perimeter, parents first. */
  order: EntityDef[];
}

/** The project entity of the pack: the entity of its first level, else none. */
export function projectEntityOf(services: Pick<KernelServices, 'config'>): string | undefined {
  const config = services.config.pack();
  return config.levels.find((level) => !level.parent)?.entity;
}

export function archiveContext(services: Pick<KernelServices, 'config' | 'store'>): ArchiveContext | null {
  const config = services.config.pack();
  const projectEntity = projectEntityOf(services);
  const project = config.entities.find((def) => def.key === projectEntity);
  const options = readArchiveOptions(services.config.feature<unknown>(ARCHIVE_FEATURE), project, config.version);
  if (!options || !project || !projectEntity) return null;
  return { options, projectEntity, project, order: archiveEntities(config.entities, projectEntity) };
}

export const worldOf = (services: Pick<KernelServices, 'settings'>, context: ArchiveContext, reader: Reader): CodecWorld =>
  ({ reader, settings: services.settings, keys: context.options.keys });

/** A text of the archives: the wording of the pack, else the engine's in the language of the workspace. */
export function say(i18n: I18n, key: string, params: Record<string, unknown> = {}): string {
  const full: Record<string, unknown> = { place: i18n.has('archive.place') ? i18n.t('archive.place') : (ARCHIVE_TEXTS[i18n.locale]['archive.place'] ?? ''), ...params };
  if (i18n.has(key)) return i18n.t(key, full);
  let template: string | undefined;
  if (typeof full.count === 'number') {
    const form = full.count === 1 || (i18n.locale === 'fr' && full.count === 0) ? 'one' : 'other';
    template = ARCHIVE_TEXTS[i18n.locale][`${key}_${form}`] ?? ARCHIVE_TEXTS.en[`${key}_${form}`];
  }
  template ??= ARCHIVE_TEXTS[i18n.locale][key] ?? ARCHIVE_TEXTS.en[key];
  return template === undefined ? key : fillTemplate(template, full);
}

/** The words of the pack every message of the archives can use. */
export const wordsOf = (context: ArchiveContext): Record<string, unknown> => ({
  label: context.options.shape.formatLabel, product: context.options.shape.product,
  projectTable: context.options.shape.projectTable, numberColumn: context.options.shape.numberColumn,
});

export function refusalOf(services: Pick<KernelServices, 'i18n'>, context: ArchiveContext, issue: DocumentIssue): Refusal {
  const params = { ...wordsOf(context), ...(issue.params ?? {}) };
  return { code: issue.code, message: say(services.i18n, `refusal.${issue.code}`, params), params };
}
