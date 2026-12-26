// § 8 bis D — the labels of the packs in both languages: every label key of
// both packs is walked in French and in English, so that a user who switches
// language reads no screen in two languages. The reference wording of a pack
// (English for the Tracker: the exact words of the workbook, the ones its
// tests assert) is never touched.
import { describe, expect, it } from 'vitest';
import { DICTIONARIES } from '../../src/application/i18n/i18n';
import { applyOverrides } from '../../src/domain/config/effective-pack';
import { isWording, localizePack, packLabels, translationOf, untranslatedLabels } from '../../src/domain/config/pack-labels';
import type { ConfigPack, PackLocale } from '../../src/domain/model/pack';
import { MemoryAdapter } from '../../src/infrastructure/storage/adapters';
import { GENERIC_PACK } from '../../src/packs/generic';
import { trackerPack } from '../../src/packs/tracker';
import { ENGINE_TEXTS } from '../../src/ui/shell/engine-texts';
import { openWorkspace } from '../support/workspace';

const PACKS: ConfigPack[] = [GENERIC_PACK, trackerPack];
const LOCALES: PackLocale[] = ['fr', 'en'];
const engineHas = (locale: PackLocale) => (key: string): boolean => key in DICTIONARIES[locale] || key in ENGINE_TEXTS[locale];
const holes = (text: string): string[] => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]!).sort();

describe('the labels of the packs in both languages (§ 8 bis D)', () => {
  it('walks the labels of a pack: entities, fields, levels, lists and values, settings, views, feature texts, overridden texts', () => {
    const keys = new Set(packLabels(GENERIC_PACK).map((label) => label.key));
    for (const key of ['entities.project.label', 'entities.project.labelPlural', 'entities.workItem.fields.status.label', 'levels.project.label', 'lists.PROJECT_STATUS.label', 'lists.PROJECT_STATUS.values.DRAFT.label', 'views.gantt.label', 'labels.new.project']) {
      expect([key, keys.has(key)]).toEqual([key, true]);
    }
    expect(packLabels(trackerPack).length).toBeGreaterThan(2000);
    // A key or a code is not a label.
    expect(['dueDate', 'PROJECT', '#ADJUSTMENT', 'tracker.supplierFacade', '12'].filter(isWording)).toEqual([]);
    expect(['Project', 'phase name', 'PN Level', 'Écart'].filter(isWording)).toHaveLength(4);
  });

  for (const pack of PACKS) {
    for (const locale of LOCALES) {
      it(`gives every label key of the ${pack.id} pack words in ${locale}`, () => {
        const missing = untranslatedLabels(pack, locale, engineHas(locale));
        expect(missing.map((label) => `${label.key}: ${label.text}`)).toEqual([]);
      });
    }

    it(`keeps the placeholders of the ${pack.id} pack in its translation, and translates nothing the pack does not say`, () => {
      const labels = packLabels(pack);
      const said = new Set(labels.map((label) => label.text));
      const keys = new Set(labels.map((label) => label.key));
      for (const [locale, translation] of Object.entries(pack.translations ?? {})) {
        expect(locale).not.toBe(pack.locale);
        expect(Object.keys(translation!.texts).filter((text) => !said.has(text))).toEqual([]);
        expect(Object.keys(translation!.keys ?? {}).filter((key) => !keys.has(key))).toEqual([]);
        for (const label of labels) {
          const translated = translationOf(translation, label);
          if (translated !== undefined) expect([label.key, holes(translated)]).toEqual([label.key, holes(label.text)]);
        }
      }
    });

    it(`leaves the ${pack.id} pack as written in its own language, and its keys alone in the other`, () => {
      expect(localizePack(pack, pack.locale)).toBe(pack);
      const other: PackLocale = pack.locale === 'fr' ? 'en' : 'fr';
      const read = localizePack(pack, other, engineHas(other));
      expect(read.locale).toBe(pack.locale);
      expect(read.entities.map((def) => [def.key, def.fields.map((field) => field.key)])).toEqual(pack.entities.map((def) => [def.key, def.fields.map((field) => field.key)]));
      expect(read.lists.map((list) => [list.id, list.values.map((value) => value.value)])).toEqual(pack.lists.map((list) => [list.id, list.values.map((value) => value.value)]));
      expect(read.views.map((view) => [view.id, view.kind])).toEqual(pack.views.map((view) => [view.id, view.kind]));
      expect(read.seeds).toBe(pack.seeds);
      // The pack itself is not changed by being read in the other language.
      expect(packLabels(pack).map((label) => label.text)).not.toEqual(packLabels(read).map((label) => label.text));
      expect(applyOverrides(read, {}).entities.length).toBe(pack.entities.length);
    });
  }

  it('reads the generic pack in English and the Tracker pack in French, with the exact reference wording one switch away', () => {
    const english = localizePack(GENERIC_PACK, 'en', engineHas('en'));
    expect(english.entities.find((def) => def.key === 'workItem')).toMatchObject({ label: 'Task', labelPlural: 'Tasks' });
    expect(english.lists.find((list) => list.id === 'PROJECT_STATUS')!.values.find((value) => value.value === 'DRAFT')!.label).toBe('Draft');
    const french = localizePack(trackerPack, 'fr', engineHas('fr'));
    expect(french.entities.find((def) => def.key === 'activity')).toMatchObject({ label: 'Activité', labelPlural: 'Activités' });
    expect(trackerPack.entities.find((def) => def.key === 'activity')).toMatchObject({ label: 'Activity', labelPlural: 'Activities' });
  });

  it('still finds the columns of a file written in the language of the pack: the reference label stays among the headers', () => {
    type Column = { label: string; headers?: string[] };
    const columnsOf = (pack: ConfigPack): Column[] => ((pack.features.imports as { profiles: { columns?: Record<string, Column> | Column[] }[] }).profiles ?? []).flatMap((profile) => Object.values(profile.columns ?? {}));
    const english = columnsOf(localizePack(GENERIC_PACK, 'en', engineHas('en')));
    const french = columnsOf(GENERIC_PACK);
    expect(french.length).toBeGreaterThan(0);
    french.forEach((column, at) => {
      if (english[at]!.label !== column.label) expect(english[at]!.headers).toContain(column.label);
    });
  });

  it('switches the language of a workspace without storing anything: the names its users gave stay, the schema follows', async () => {
    const { store, config, lists } = await openWorkspace({ adapter: new MemoryAdapter(), pack: GENERIC_PACK, persist: false });
    const steps = store.undoStack().length;
    config.setLanguage('en', engineHas('en'));
    expect(config.entity('workItem')!.label).toBe('Task');
    expect(config.delivered().entities.find((def) => def.key === 'workItem')!.label).toBe('Task');
    expect(store.schema().find((def) => def.key === 'workItem')!.label).toBe('Task');
    // A name the workspace gave wins in both languages: the words of the users are never translated.
    expect(config.updateOverrides((draft) => { draft.entities = { workItem: { label: 'Chantier' } }; }).ok).toBe(true);
    expect(config.entity('workItem')!.label).toBe('Chantier');
    config.setLanguage('fr', engineHas('fr'));
    expect(config.entity('workItem')!.label).toBe('Chantier');
    expect(config.entity('project')!.label).toBe('Projet');
    expect(config.delivered()).toBe(GENERIC_PACK);
    expect(store.undoStack().length).toBe(steps + 1);
    // The values of a list are stored in the reference wording and read in the language of the user; a label a user typed is left alone.
    const labelOf = (value: string): string | null | undefined => lists.values('PROJECT_STATUS').find((item) => item.value === value)?.label;
    config.setLanguage('en', engineHas('en'));
    expect(labelOf('DRAFT')).toBe('Draft');
    expect(lists.editValue('PROJECT_STATUS', 'ACTIVE', { label: 'Running' }).ok).toBe(true);
    expect([labelOf('DRAFT'), labelOf('ACTIVE')]).toEqual(['Draft', 'Running']);
    config.setLanguage('fr', engineHas('fr'));
    expect([labelOf('DRAFT'), labelOf('ACTIVE')]).toEqual(['En préparation', 'Running']);
  });
});
