// The names the history keeps, told in the language of the user in use
// (architecture § 8 bis D): a gesture made in French reads in English once the
// user switches, on the undo button, in the panel and on the dashboard.
import { DICTIONARIES, type Locale } from '../../application/i18n/i18n';
import { createRetell } from '../../application/i18n/retell';
import type { ConfigService } from '../../application/ports/services';
import { localizePack } from '../../domain/config/pack-labels';
import { kernelSettings } from '../../domain/model/kernel';
import { preferenceSettings } from '../../domain/model/preferences';
import type { Translate } from '../kit/context';
import { ENGINE_TEXTS } from './engine-texts';

export function gestureNames(config: Pick<ConfigService, 'reference' | 'pack'>, spoken: Locale, say: Translate): (label: string) => string {
  return createRetell(() => {
    const other: Locale = spoken === 'fr' ? 'en' : 'fr';
    const pack = config.reference();
    const texts = pack.translations?.[pack.locale === spoken ? other : spoken]?.texts ?? {};
    // The words of the pack from the other language to the one spoken, whichever it is written in.
    const words = new Map(Object.entries(texts).map(([source, translated]) => (pack.locale === spoken ? [translated, source] : [source, translated])));
    // The settings of the application itself are worded in both languages by the application.
    const settings = (locale: Locale) => [...kernelSettings(locale), ...preferenceSettings(locale)];
    const named = new Map(settings(spoken).map((setting) => [setting.key, setting.label]));
    for (const setting of settings(other)) words.set(setting.label, named.get(setting.key) ?? setting.label);
    return {
      other: { ...DICTIONARIES[other], ...ENGINE_TEXTS[other], ...localizePack(pack, other, (key) => key in DICTIONARIES[other] || key in ENGINE_TEXTS[other]).labels },
      spoken: { ...DICTIONARIES[spoken], ...ENGINE_TEXTS[spoken], ...config.pack().labels },
      words, say,
    };
  });
}
