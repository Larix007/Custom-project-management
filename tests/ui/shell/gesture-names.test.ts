import { describe, expect, it } from 'vitest';
import { createI18n } from '../../../src/application/i18n/i18n';
import { localizePack } from '../../../src/domain/config/pack-labels';
import type { ConfigPack } from '../../../src/domain/model/pack';
import { GENERIC_PACK } from '../../../src/packs/generic';
import { trackerPack } from '../../../src/packs/tracker';
import { ENGINE_TEXTS } from '../../../src/ui/shell/engine-texts';
import { gestureNames } from '../../../src/ui/shell/gesture-names';

/** The names of the gestures as a user of `spoken` reads them, over a pack. */
function names(pack: ConfigPack, spoken: 'fr' | 'en'): (label: string) => string {
  const read = localizePack(pack, spoken, (key) => key in ENGINE_TEXTS[spoken]);
  const i18n = createI18n({ locale: spoken, labels: read.labels, extra: ENGINE_TEXTS });
  return gestureNames({ reference: () => pack, pack: () => read }, spoken, (key, params) => i18n.t(key, params));
}

describe('the history read in the other language (§ 8 bis D)', () => {
  it('tells a gesture made in English to a French reader, its parts included', () => {
    const tell = names(trackerPack, 'fr');
    expect(tell('Setting: Language of the interface')).toBe('Réglage : Langue de l’interface');
    expect(tell('Load the demonstration')).toBe('Chargement de la démonstration');
    expect(tell('New Profile: Moi')).toBe('Nouveau profil : Moi');
  });

  it('tells a gesture made in French to an English reader', () => {
    const tell = names(GENERIC_PACK, 'en');
    expect(tell('Réglage : Langue de l’interface')).toBe('Setting: Language of the interface');
    expect(tell('Nouveau profil : Moi')).toBe('New Profile: Moi');
    expect(tell('Données livrées')).toBe('Delivered data');
  });

  it('leaves alone what is already in the language read, and what nothing recognises', () => {
    const tell = names(trackerPack, 'fr');
    for (const text of ['Réglage : Langue de l’interface', 'Nouveau profil : Moi', 'Q4 : revue', '']) expect(tell(text)).toBe(text);
  });
});
