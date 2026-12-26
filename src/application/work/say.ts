// The sentences of a use case, in the language of the interface when it is
// there (a command, a form), else in the words of the pack over those of the
// engine (a rule of the store, an update, a test).
import type { KernelServices } from '../ports/services';
import type { Refusal } from '../../domain/model/records';
import { createI18n, refusalText } from '../i18n/i18n';
import type { WorkServices } from './context';

/** The interface may be there or not. */
export type SpokenServices = Pick<WorkServices, 'config'> & Partial<Pick<KernelServices, 'i18n'>>;

export function sayOf(services: SpokenServices, texts: Record<string, string>): (key: string, params?: Record<string, unknown>) => string {
  const own = createI18n({ locale: 'en', labels: () => services.config.pack().labels, extra: { en: texts } });
  return (key, params = {}) => (services.i18n?.has(key) ? services.i18n.t(key, params) : own.t(key, params));
}

/** What a refusal reads in the middle of a report: worded like everywhere else, with or without the interface. */
export const wordsOf = (services: SpokenServices, refusal: Refusal): string =>
  refusalText(services.i18n ?? createI18n({ locale: 'en', labels: () => services.config.pack().labels }), refusal);
