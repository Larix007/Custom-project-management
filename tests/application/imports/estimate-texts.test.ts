// A structured import speaks both languages of the interface: every sentence
// of the engine (ESTIMATE_MESSAGES) has its French wording, with the same
// parameters, and names the nouns of the pack by the labels of its entities.
import { describe, expect, it } from 'vitest';
import { estimateNouns, estimateSay } from '../../../src/application/imports/estimate-world';
import { ESTIMATE_TEXTS_FR } from '../../../src/application/imports/estimate-texts';
import { IMPORT_TEXTS } from '../../../src/application/imports/texts';
import { createI18n } from '../../../src/application/i18n/i18n';
import { ESTIMATE_MESSAGES } from '../../../src/domain/imports/estimate-messages';
import type { EstimateImportSpec } from '../../../src/domain/imports/estimate-spec';
import { MemoryAdapter } from '../../../src/infrastructure/storage/adapters';
import { trackerPack } from '../../../src/packs/tracker';
import { openWorkspace } from '../../support/workspace';

const params = (text: string): string[] => Array.from(new Set(Array.from(text.matchAll(/\{(\w+)\}/g), (match) => match[1]!))).sort();
/** The nouns the engine supplies itself: a sentence may use them in one language and not in the other. */
const NOUNS = new Set(['partNoun', 'partsNoun', 'itemNoun', 'itemsNoun', 'costField', 'PartNoun', 'PartsNoun', 'ItemNoun', 'ItemsNoun', 'CostField']);

describe('structured import: the sentences of the engine in French (F-IMP-05..12, R-IMP-25..54)', () => {
  it('words every code of the engine in French, none left in English', () => {
    const missing = Object.keys(ESTIMATE_MESSAGES).filter((code) => ESTIMATE_TEXTS_FR[code] === undefined);
    expect(missing).toEqual([]);
    expect(Object.keys(ESTIMATE_MESSAGES).length).toBeGreaterThan(300);
    // No French sentence for a code the engine does not have.
    expect(Object.keys(ESTIMATE_TEXTS_FR).filter((code) => ESTIMATE_MESSAGES[code] === undefined)).toEqual([]);
    for (const code of Object.keys(ESTIMATE_MESSAGES)) expect(IMPORT_TEXTS.fr[`imports.msg.${code}`], code).toBe(ESTIMATE_TEXTS_FR[code]);
  });

  it('keeps the parameters of each sentence in both languages', () => {
    const faults: string[] = [];
    for (const [code, english] of Object.entries(ESTIMATE_MESSAGES)) {
      const wanted = params(english).filter((name) => !NOUNS.has(name));
      const given = params(ESTIMATE_TEXTS_FR[code] ?? '').filter((name) => !NOUNS.has(name));
      if (wanted.join() !== given.join()) faults.push(`${code}: ${wanted.join()} / ${given.join()}`);
    }
    expect(faults).toEqual([]);
  });

  it('takes its nouns from the labels of the entities the import names, in both languages', async () => {
    const ws = await openWorkspace({ pack: trackerPack, adapter: new MemoryAdapter(), persist: false });
    const spec = (ws.config.feature<{ estimates: EstimateImportSpec[] }>('imports')!).estimates[0]!;
    const nouns = estimateNouns(ws.config, spec);
    expect(nouns).toMatchObject({ partNoun: 'part', partsNoun: 'parts', itemNoun: 'activity', itemsNoun: 'activities', PartNoun: 'Part', ItemsNoun: 'Activities', costField: 'Forecasted Total Cost' });
    // Without the words of the pack, the engine speaks: neutral English, then French, the nouns being those labels.
    const neutral = { model: spec.model };
    const english = estimateSay({ i18n: createI18n({ locale: 'en', extra: IMPORT_TEXTS }), config: ws.config }, neutral);
    expect(english('EST_NO_COLUMN', {})).toBe('No estimate activity carrying data was found in the file.');
    expect(english('EST_WIZ_STAGE_PARTS', {})).toBe('Part mapping');
    const french = estimateSay({ i18n: createI18n({ locale: 'fr', extra: IMPORT_TEXTS }), config: ws.config }, neutral);
    expect(french('EST_SUM_WORK', { count: 3 })).toBe('  - heures par part : 3');
    expect(french('EST_WIZ_NO_ACTIVITY', {})).toBe('(sans activity)');
    // The pack says its own sentence for the same code (decision 16).
    expect(estimateSay(ws, spec)('EST_NO_COLUMN', {})).toBe('No ECE activity carrying data was found in the file.');
    // No entity named: the engine still reads.
    expect(estimateSay({ i18n: createI18n({ locale: 'en', extra: IMPORT_TEXTS }) }, {})('EST_NO_COLUMN', {})).toBe('No estimate item carrying data was found in the file.');
  });
});
