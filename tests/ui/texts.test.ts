// Every text the interface asks for exists in both languages: a missing key
// would show its own name on screen.
import { describe, expect, it } from 'vitest';
import { DICTIONARIES, type Locale } from '../../src/application/i18n/i18n';
import { GENERIC_PACK } from '../../src/packs/generic';
import { AGENDA_TEXTS } from '../../src/application/agenda/texts';
import { ARCHIVE_TEXTS } from '../../src/application/archive/texts';
import { DOCUMENT_TEXTS } from '../../src/application/documents/texts';
import { BUDGET_TEXTS } from '../../src/application/budget/texts';
import { ADJUST_TEXTS } from '../../src/application/budget-adjust/texts';
import { VERSION_TEXTS } from '../../src/application/budget-versions/texts';
import { CHECKPOINT_TEXTS } from '../../src/application/checkpoints/texts';
import { IMPORT_TEXTS } from '../../src/application/imports/texts';
import { GANTT_TEXTS } from '../../src/application/gantt/texts';
import { GUIDE_TEXTS } from '../../src/application/guide/texts';
import { HELP_TEXTS } from '../../src/application/help/texts';
import { MAINTENANCE_TEXTS } from '../../src/application/maintenance/texts';
import { MATRIX_TEXTS } from '../../src/application/matrix/texts';
import { COMMENT_TEXTS } from '../../src/application/comments/texts';
import { OUTLINE_TEXTS } from '../../src/application/outline/texts';
import { OVERVIEW_TEXTS } from '../../src/application/overview/texts';
import { PROJECTS_TEXTS } from '../../src/application/projects/texts';
import { PLANNING_TEXTS } from '../../src/application/planning/texts';
import { REFERENTIALS_TEXTS } from '../../src/application/referentials/texts';
import { TEMPLATE_TEXTS } from '../../src/application/templates/texts';
import { WORK_TEXTS } from '../../src/application/work/texts';
import { VARIANCE_TEXTS } from '../../src/application/variance/texts';
import { KIT_TEXTS } from '../../src/ui/kit/texts';
import { GRID_TEXTS } from '../../src/ui/kit/grid/texts';
import { KIT_PERSONAL_TEXTS } from '../../src/ui/kit/personal-texts';
import { HISTORY_TEXTS } from '../../src/ui/shell/history-texts';
import { PERSONAL_TEXTS } from '../../src/ui/shell/personal-texts';
import { SHELL_TEXTS } from '../../src/ui/shell/texts';

const SOURCES = import.meta.glob('../../src/ui/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const LOCALES: Locale[] = ['fr', 'en'];

/** The keys written in the code: t('a.b'), and both branches of t(x ? 'a.b' : 'c.d'). */
function keysUsed(): Map<string, string> {
  const found = new Map<string, string>();
  for (const [path, text] of Object.entries(SOURCES)) {
    if (path.endsWith('/texts.ts')) continue;
    for (const call of text.matchAll(/\bt\(\s*([^,)]*)/g)) {
      for (const literal of call[1]!.matchAll(/'([a-zA-Z][\w]*(?:\.[\w]+)+)'/g)) found.set(literal[1]!, path.replace(/^.*\/src\/ui\//, ''));
    }
  }
  return found;
}

function defined(locale: Locale): Set<string> {
  return new Set(Object.keys({ ...DICTIONARIES[locale], ...DOCUMENT_TEXTS[locale], ...ARCHIVE_TEXTS[locale], ...KIT_TEXTS[locale], ...SHELL_TEXTS[locale], ...MAINTENANCE_TEXTS[locale], ...REFERENTIALS_TEXTS[locale], ...GUIDE_TEXTS[locale], ...HELP_TEXTS[locale], ...WORK_TEXTS[locale], ...MATRIX_TEXTS[locale], ...PLANNING_TEXTS[locale], ...GANTT_TEXTS[locale], ...IMPORT_TEXTS[locale], ...CHECKPOINT_TEXTS[locale], ...AGENDA_TEXTS[locale], ...TEMPLATE_TEXTS[locale], ...OUTLINE_TEXTS[locale], ...OVERVIEW_TEXTS[locale], ...COMMENT_TEXTS[locale], ...PROJECTS_TEXTS[locale], ...BUDGET_TEXTS[locale], ...ADJUST_TEXTS[locale], ...VERSION_TEXTS[locale], ...VARIANCE_TEXTS[locale], ...GENERIC_PACK.labels }));
}

/** A plural text is stored as key_one / key_other. */
const has = (keys: Set<string>, key: string): boolean => keys.has(key) || (keys.has(`${key}_one`) && keys.has(`${key}_other`));

describe('texts of the interface', () => {
  const used = keysUsed();

  it('finds the keys the code uses', () => {
    expect(used.size).toBeGreaterThan(150);
    expect(used.has('records.selectOne')).toBe(true);
    expect(used.has('records.deleteForGood')).toBe(true);
  });

  for (const locale of LOCALES) {
    it(`defines every key used, in ${locale}`, () => {
      const keys = defined(locale);
      const missing = [...used].filter(([key]) => !has(keys, key)).map(([key, file]) => `${key} (${file})`);
      expect(missing).toEqual([]);
    });
  }

  it('defines the same keys in both languages', () => {
    for (const texts of [DOCUMENT_TEXTS, ARCHIVE_TEXTS, KIT_TEXTS, SHELL_TEXTS, REFERENTIALS_TEXTS, GUIDE_TEXTS, HELP_TEXTS, WORK_TEXTS, MATRIX_TEXTS, PLANNING_TEXTS, GANTT_TEXTS, IMPORT_TEXTS, CHECKPOINT_TEXTS, AGENDA_TEXTS, TEMPLATE_TEXTS, OUTLINE_TEXTS, OVERVIEW_TEXTS, COMMENT_TEXTS, PROJECTS_TEXTS, BUDGET_TEXTS, VARIANCE_TEXTS]) {
      const onlyEn = Object.keys(texts.en).filter((key) => !(key in texts.fr));
      // English is the wording the kernel already carries for its refusals: French alone translates those.
      const onlyFr = Object.keys(texts.fr).filter((key) => !(key in texts.en) && !key.startsWith('refusal.'));
      expect({ onlyEn, onlyFr }).toEqual({ onlyEn: [], onlyFr: [] });
    }
  });

  it('keeps the same placeholders in both languages', () => {
    const holes = (text: string): string[] => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]!).sort();
    for (const texts of [DOCUMENT_TEXTS, ARCHIVE_TEXTS, KIT_TEXTS, SHELL_TEXTS, REFERENTIALS_TEXTS, GUIDE_TEXTS, HELP_TEXTS, WORK_TEXTS, MATRIX_TEXTS, PLANNING_TEXTS, GANTT_TEXTS, IMPORT_TEXTS, CHECKPOINT_TEXTS, AGENDA_TEXTS, TEMPLATE_TEXTS, OUTLINE_TEXTS, OVERVIEW_TEXTS, COMMENT_TEXTS, PROJECTS_TEXTS, BUDGET_TEXTS, VARIANCE_TEXTS]) {
      for (const [key, english] of Object.entries(texts.en)) {
        const french = texts.fr[key];
        if (french !== undefined) expect([key, holes(french)]).toEqual([key, holes(english)]);
      }
    }
  });

  it('agrees every sentence of the shell and of the kit with its counts: none keeps a "(s)"', () => {
    for (const texts of [KIT_TEXTS, KIT_PERSONAL_TEXTS, GRID_TEXTS, SHELL_TEXTS, PERSONAL_TEXTS, HISTORY_TEXTS, HELP_TEXTS]) {
      for (const locale of LOCALES) {
        const left = Object.entries(texts[locale]).filter(([, text]) => /\((s|es|ies|x)\)/.test(text)).map(([key]) => `${locale} ${key}`);
        expect(left).toEqual([]);
      }
    }
  });

  it('names a gesture for every kind the screens record', () => {
    for (const kind of ['create', 'edit', 'delete', 'activate', 'deactivate', 'moveUp', 'moveDown', 'paste', 'clear', 'demo']) {
      for (const locale of LOCALES) expect(SHELL_TEXTS[locale][`gesture.${kind}`]).toBeTruthy();
    }
  });
});
