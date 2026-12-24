// What the ported VBA oracles share: the statuses of the Tracker read through
// the roles of its WORK_STATUS list, and its wording as the interface says it.
import { createI18n } from '../../../src/application/i18n/i18n';
import { AGENDA_TEXTS } from '../../../src/application/agenda/texts';
import { CHECKPOINT_TEXTS } from '../../../src/application/checkpoints/texts';
import type { ScopeItem } from '../../../src/domain/checkpoints/derived';
import { addDays, type IsoDate } from '../../../src/domain/util/dates';
import { trackerPack } from '../../../src/packs/tracker';

const STATUS = trackerPack.lists.find((list) => list.id === 'WORK_STATUS')!;
/** The roles of a status as typed, historical spellings included (" complete ", "CANCELED"). */
export function rolesOf(status: unknown): string[] {
  const key = String(status ?? '').trim().toUpperCase();
  const value = STATUS.values.find((candidate) => candidate.value === key || (candidate.aliases ?? []).some((alias) => alias.toUpperCase() === key));
  return value?.roles ?? [];
}
export const closes = (status: unknown): boolean => rolesOf(status).includes('closed');
export const cancels = (status: unknown): boolean => rolesOf(status).includes('cancelled');
export const blocks = (status: unknown): boolean => rolesOf(status).includes('blocked');

export const day = (from: IsoDate, offset: number): IsoDate => addDays(from, offset);

/** Dom_Gates.NewActivity: an unreadable date reads as none. */
export function act(type: string, status: string, forecast: IsoDate | null, completed: IsoDate | null, justification = '', line = ''): ScopeItem {
  return { type, closed: closes(status), cancelled: cancels(status), justified: justification.trim() !== '', end: forecast, completedOn: completed, line };
}

/** The interface in English with the labels of the Tracker over the wording of the engine. */
export const tracker = createI18n({
  locale: 'en', labels: () => trackerPack.labels,
  extra: { en: { ...CHECKPOINT_TEXTS.en, ...AGENDA_TEXTS.en }, fr: { ...CHECKPOINT_TEXTS.fr, ...AGENDA_TEXTS.fr } },
});
export const say = (key: string, params?: Record<string, unknown>): string => tracker.t(key, params);
