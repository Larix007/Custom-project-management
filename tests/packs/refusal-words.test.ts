// Architecture § 4 — the message a refusal carries is written in English: every code the application can raise has
// its French words, with the values the refusal carries, so that a French screen never shows an English refusal.
// The refusals the store hands over are worded at the source, for the screens that show them as they come.
import { describe, expect, it } from 'vitest';
import { createI18n, DICTIONARIES, refusalText, wordedRefusal } from '../../src/application/i18n/i18n';
import { REFUSALS_FR } from '../../src/application/i18n/refusals-fr';
import { openingSay } from '../../src/application/workspace/upgrade';
import { MemoryAdapter } from '../../src/infrastructure/storage/adapters';
import { GENERIC_PACK } from '../../src/packs/generic';
import { ENGINE_TEXTS } from '../../src/ui/shell/engine-texts';
import { openWorkspace } from '../support/workspace';

const SOURCES = import.meta.glob('../../src/{domain,application,infrastructure,ui}/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
/** Codes no user reads: a question the caller answers, a trial taken back, a text already written in the language of the interface. */
const INNER = new Set([
  'BUD_ASK', 'PREVIEW_ONLY', 'COMMAND_CANCELLED', 'COMMAND_UNCONFIRMED', 'CONFIG_INVALID', 'CHECKPOINT_COPY_INVALID', 'GRP_LINE_MISSING',
  'HELP_TITLE_REQUIRED', 'MANY_REFUSED', 'PASTE_NOTHING', 'TEMPLATES_REFUSED',
]);

describe('the words of the refusals', () => {
  it('gives every code of a refusal French words', () => {
    const fr: Record<string, string> = { ...DICTIONARIES.fr, ...ENGINE_TEXTS.fr };
    const without: string[] = [];
    for (const [path, source] of Object.entries(SOURCES)) {
      const raised = [
        ...source.matchAll(/code: '([A-Z][A-Z0-9_]{3,})',\s*(?:entity|message|field)/g),
        ...source.matchAll(/\brefusal\(\s*'([A-Z][A-Z0-9_]{3,})'/g),
        ...source.matchAll(/\bfail\(\s*'(LIST_[A-Z0-9_]+)'/g),
      ];
      for (const match of raised) {
        const code = match[1]!;
        // The estimate import words its refusals itself, under its own keys (application/imports/texts).
        if (INNER.has(code) || /^EST_|^ADJ_/.test(code)) continue;
        // What Verify and the lists report is worded under the keys of the report, not as a refusal.
        if (path.endsWith('referentials/checks.ts')) continue;
        if (!Object.keys(fr).some((key) => key === `refusal.${code}` || key.startsWith(`refusal.${code}.`))) without.push(`${path.replace('../../src/', '')}: ${code}`);
      }
    }
    expect([...new Set(without)]).toEqual([]);
  });

  it('gives every message of the domain tables French words (WORK_, MX_, BUD_, PLN_...)', () => {
    const fr: Record<string, string> = { ...DICTIONARIES.fr, ...ENGINE_TEXTS.fr };
    const without: string[] = [];
    for (const [path, source] of Object.entries(SOURCES)) {
      if (!/\/domain\/.*(messages|anchor-date|item-links|\/report)\.ts$/.test(path)) continue;
      for (const match of source.matchAll(/^ {2}([A-Z][A-Z0-9_]{3,}): ['`"](.*)$/gm)) {
        const code = match[1]!;
        // A text made of its values only has no words to translate.
        if (INNER.has(code) || !/[a-z]{2}/i.test(match[2]!.replace(/\{\w+\}|\\n/g, ''))) continue;
        if (!Object.keys(fr).some((key) => key.endsWith(`.${code}`) || key.includes(`.${code}.`))) without.push(`${path.replace('../../src/domain/', '')}: ${code}`);
      }
    }
    expect(without).toEqual([]);
  });

  it('says a refusal of the store in French on a French workspace: the message itself is worded, with its values (R-SCH-83)', async () => {
    const ws = await openWorkspace({ adapter: new MemoryAdapter(), pack: GENERIC_PACK, clock: () => '2027-01-15T10:00:00.000Z', user: () => 'Ana' });
    ws.speak('fr', ENGINE_TEXTS);
    const insert = (code: string) => ws.store.tryTx({ label: 'x' }, (w) => w.insert('project', { code, name: 'Chantier' }));
    const first = insert('PRJ-7');
    expect(first.ok).toBe(true);
    const twin = insert('PRJ-7');
    expect(twin.ok ? '' : twin.refusal.message).toMatch(/« PRJ-7 » est déjà utilisé par un autre élément/);
    if (first.ok) ws.store.softDelete('project', [first.value.id], { label: 'x' });
    const taken = insert('PRJ-7');
    expect(taken.ok ? '' : taken.refusal.message).toMatch(/« PRJ-7 » est celui d’un élément \(projet\) supprimé le 2027-01-15 par Ana/);
    const deleted = first.ok ? ws.store.tryTx({ label: 'x' }, (w) => w.update('project', first.value.id, { name: 'Autre' })) : first;
    expect(deleted.ok ? '' : deleted.refusal.message).toBe('Cet élément (projet) est supprimé : il ne peut pas être modifié.');
    // Worded once more on the way to the screen, it reads the same.
    if (!deleted.ok) expect(refusalText(ws.i18n, deleted.refusal)).toBe(deleted.refusal.message);
  });

  it('says in French that a newer version wrote the workspace, in the words of the pack where it has them (R-GAP-01)', () => {
    const french = openingSay(createI18n({ locale: 'fr' }));
    expect(french('open.tooOld', 'engine reason')).toMatch(/^cet espace de travail a été écrit par une version plus récente/);
    expect(french('open.newer', 'engine notice')).toMatch(/une partie de ses données peut ne pas s’afficher ici/);
    expect(openingSay(createI18n({ locale: 'en' }))('open.tooOld', 'engine reason')).toBe('engine reason');
    expect(openingSay(createI18n({ locale: 'fr', extra: { fr: { 'open.tooOld': 'Schéma {stored}' } } }))('open.tooOld', 'x', { stored: 3 })).toBe('Schéma 3');
  });

  it('keeps the values of the engine text in the French one', () => {
    for (const [key, text] of Object.entries(REFUSALS_FR)) expect([key, /[{}]/.test(text.replace(/\{\w+\}/g, ''))]).toEqual([key, false]);
  });

  it('words each reason of a refusal that gives several, and the sentence a rule adds (R-GAP-07, R-BUD-15)', () => {
    const i18n = createI18n({ locale: 'fr', extra: { fr: { 'refusal.A': 'Raison {n}', 'refusal.B': 'Autre', 'refusal.NOTE': 'Ajout' } } });
    const refusal = wordedRefusal(i18n, { code: 'A', message: 'x', params: { n: 1 }, reasons: [{ code: 'A', message: 'x', params: { n: 1 } }, { code: 'B', message: 'y' }] });
    expect(refusal.message).toBe('Raison 1\nAutre');
    expect(refusalText(i18n, { code: 'B', message: 'y', params: { noteKey: 'refusal.NOTE', note: 'n' } })).toBe('Autre\n\nAjout');
    expect(refusalText(i18n, { code: 'B', message: 'y', params: { noteKey: 'refusal.UNKNOWN', note: 'n' } })).toBe('Autre\n\nn');
  });
});
