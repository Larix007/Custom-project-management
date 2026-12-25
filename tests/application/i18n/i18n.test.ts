import { describe, expect, it } from 'vitest';
import { createI18n, DICTIONARIES, plural, pluralCategory, refusalText } from '../../../src/application/i18n/i18n';

describe('i18n — architecture § 4, principle 9', () => {
  it('translates a key in the locale of the pack', () => {
    expect(createI18n({ locale: 'fr' }).t('common.cancel')).toBe('Annuler');
    expect(createI18n({ locale: 'en' }).t('common.cancel')).toBe('Cancel');
    expect(createI18n({ locale: 'fr' }).locale).toBe('fr');
  });

  it('fills the named parameters and leaves an unknown one as written', () => {
    const en = createI18n({ locale: 'en' });
    expect(en.t('undo.label', { label: 'Add Activity' })).toBe('Undo Add Activity');
    expect(en.t('undo.label')).toBe('Undo {label}');
    expect(en.t('readOnly.banner', { reason: null })).toBe('Read-only: ');
    expect(createI18n({ locale: 'fr' }).t('readOnly.banner', { reason: 'archive' })).toBe('Lecture seule : archive');
  });

  it('falls back to English, then to the key itself', () => {
    const fr = createI18n({ locale: 'fr', extra: { en: { 'only.english': 'English only' } } });
    expect(fr.t('only.english')).toBe('English only');
    expect(fr.t('no.such.key')).toBe('no.such.key');
    expect(fr.has('only.english')).toBe(true);
    expect(fr.has('no.such.key')).toBe(false);
  });

  it('lets the labels of the pack win, read at each call', () => {
    let labels: Record<string, string> = { 'common.cancel': 'Abandon', 'pack.entity.activity': 'Activity' };
    const en = createI18n({ locale: 'en', labels: () => labels });
    expect(en.t('common.cancel')).toBe('Abandon');
    expect(en.t('pack.entity.activity')).toBe('Activity');
    labels = {};
    expect(en.t('common.cancel')).toBe('Cancel');
    expect(createI18n({ locale: 'en', labels: { 'common.ok': 'Fine' } }).t('common.ok')).toBe('Fine');
    // An empty label of the pack is a label: the text is blanked on purpose.
    expect(createI18n({ locale: 'en', labels: { 'common.ok': '' } }).t('common.ok')).toBe('');
  });

  it('chooses the plural form by the count: 0 and 1 are singular in French, only 1 in English', () => {
    expect(pluralCategory('fr', 0)).toBe('one');
    expect(pluralCategory('fr', 1)).toBe('one');
    expect(pluralCategory('fr', 1.5)).toBe('one');
    expect(pluralCategory('fr', 2)).toBe('other');
    expect(pluralCategory('en', 0)).toBe('other');
    expect(pluralCategory('en', 1)).toBe('one');
    expect(pluralCategory('en', -1)).toBe('one');
    expect(pluralCategory('en', 2)).toBe('other');
    expect(plural(1, 'task', 'tasks')).toBe('task');
    expect(plural(0, 'task', 'tasks')).toBe('tasks');
    expect(plural(0, 'tâche', 'tâches', 'fr')).toBe('tâche');
    const fr = createI18n({ locale: 'fr' });
    const en = createI18n({ locale: 'en' });
    expect(fr.plural(3, 'tâche', 'tâches')).toBe('tâches');
    expect(en.t('delete.marked', { count: 1 })).toBe('1 record deleted.');
    expect(en.t('delete.marked', { count: 0 })).toBe('0 records deleted.');
    expect(fr.t('delete.marked', { count: 0 })).toBe('0 enregistrement supprimé.');
    expect(fr.t('delete.marked', { count: 12 })).toBe('12 enregistrements supprimés.');
    // Without plural forms the key itself is used.
    expect(en.t('common.cancel', { count: 2 })).toBe('Cancel');
  });

  it('agrees a word inside a sentence with any of its counts: {name|one|other}', () => {
    const en = createI18n({ locale: 'en', extra: { en: { 'x.point': '{day}, {records} {records|record|records}, {gestures} {gestures|change|changes} in its history' } } });
    expect(en.t('x.point', { day: 'Monday', records: 1, gestures: 0 })).toBe('Monday, 1 record, 0 changes in its history');
    expect(en.t('x.point', { day: 'Monday', records: 12, gestures: 1 })).toBe('Monday, 12 records, 1 change in its history');
    const fr = createI18n({ locale: 'fr', extra: { fr: { 'x.found': '{count} {count|rubrique trouvée|rubriques trouvées}', 'x.kept': '{n} {n||s}' }, en: {} } });
    expect([0, 1, 2].map((count) => fr.t('x.found', { count }))).toEqual(['0 rubrique trouvée', '1 rubrique trouvée', '2 rubriques trouvées']);
    // A form may be empty; a count that was not given leaves the text as written.
    expect(fr.t('x.kept', { n: 2 })).toBe('2 s');
    expect(fr.t('x.kept')).toBe('{n} {n||s}');
    // No engine text of the interface keeps a "(s)": the sentences agree with their counts.
    expect(createI18n({ locale: 'en' }).t('delete.marked', { count: 2 })).not.toContain('(s)');
  });

  it('hears the pack that words a counted sentence itself before the plural forms of the engine', () => {
    const labels = { 'delete.marked': '{count} row(s) deleted.' };
    const en = createI18n({ locale: 'en', labels });
    expect(en.t('delete.marked', { count: 1 })).toBe('1 row(s) deleted.');
    // The pack may also give the two forms.
    const both = createI18n({ locale: 'en', labels: { ...labels, 'delete.marked_one': 'One row deleted.' } });
    expect([both.t('delete.marked', { count: 1 }), both.t('delete.marked', { count: 3 })]).toEqual(['One row deleted.', '3 row(s) deleted.']);
    // A sentence the locale words without plural forms is not answered by the English plural.
    const fr = createI18n({ locale: 'fr', extra: { fr: { 'x.days': '{count} j' }, en: { 'x.days_one': '{count} day', 'x.days_other': '{count} days' } } });
    expect(fr.t('x.days', { count: 3 })).toBe('3 j');
  });

  it('accepts the texts of a feature at run time', () => {
    const fr = createI18n({ locale: 'fr' });
    fr.register('fr', { 'planning.today': "Aujourd'hui", 'planning.days_one': '{count} jour', 'planning.days_other': '{count} jours' });
    fr.register('en', { 'planning.today': 'Today', 'planning.week': 'Week' });
    expect(fr.t('planning.today')).toBe("Aujourd'hui");
    expect(fr.t('planning.week')).toBe('Week');
    expect(fr.t('planning.days', { count: 2 })).toBe('2 jours');
    // Another instance is not touched.
    expect(createI18n({ locale: 'fr' }).has('planning.today')).toBe(false);
  });

  it('offers the same keys in both languages', () => {
    expect(Object.keys(DICTIONARIES.fr).filter((key) => !key.startsWith('refusal.')).sort()).toEqual(Object.keys(DICTIONARIES.en).sort());
    for (const [key, text] of Object.entries(DICTIONARIES.en)) {
      const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
      expect(placeholders(DICTIONARIES.fr[key]!), key).toEqual(placeholders(text));
    }
  });

  it('shows a refusal in the wording it carries, or in its translation when there is one', () => {
    const refusal = { code: 'REQUIRED', message: 'Name is required.', params: { label: 'Name' } };
    expect(refusalText(createI18n({ locale: 'en' }), refusal)).toBe('Name is required.');
    expect(refusalText(createI18n({ locale: 'fr' }), refusal)).toBe('Name est obligatoire.');
    const own = { code: 'GATE_LOCKED', message: 'This gate is locked.' };
    expect(refusalText(createI18n({ locale: 'fr' }), own)).toBe('This gate is locked.');
    const packed = createI18n({ locale: 'en', labels: { 'refusal.GATE_LOCKED': 'Locked gate: {reason}' } });
    expect(refusalText(packed, { ...own, params: { reason: 'review pending' } })).toBe('Locked gate: review pending');
  });
});
