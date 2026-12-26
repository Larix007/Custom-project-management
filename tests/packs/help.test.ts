// The help the packs deliver: complete in both languages, every link leading
// somewhere, a topic for every view and page, and the French guide kept beside
// the application (docs/guide-utilisateur.md) written from the same texts.
import { describe, expect, it } from 'vitest';
import { guideDocument } from '../../src/domain/help/guide-document';
import { linkTarget, linksOf, parseMarkdown } from '../../src/domain/help/markdown';
import { searchHelp } from '../../src/domain/help/search';
import { hasTopicFor, helpProblems, readHelp } from '../../src/domain/help/topics';
import type { ConfigPack } from '../../src/domain/model/pack';
import { GENERIC_PACK } from '../../src/packs/generic';
import { trackerPack } from '../../src/packs/tracker';

const GUIDE_FILES = import.meta.glob('../../docs/guide-utilisateur.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const PAGES = ['projects', 'dashboard', 'templates', 'referentials', 'settings', 'configuration', 'preferences'];
const PACKS: readonly (readonly [string, ConfigPack])[] = [['tracker', trackerPack], ['generic', GENERIC_PACK]];

describe.each(PACKS)('the help of the %s pack', (_name, pack) => {
  const raw = pack.features.help;

  it('is complete in French and in English, without a dead link', () => {
    expect(helpProblems(raw, ['en', 'fr'])).toEqual([]);
    for (const locale of ['en', 'fr']) {
      const help = readHelp(raw, locale, pack.locale);
      expect(help.topics.length).toBeGreaterThan(5);
      expect(help.topics.find((topic) => topic.id === help.home)).toBeDefined();
      for (const topic of help.topics) expect(topic.body.length, `${topic.id} ${locale}`).toBeGreaterThan(200);
    }
  });

  it('has a topic for every view of a project and every page', () => {
    const help = readHelp(raw, pack.locale);
    const orphans = pack.views.filter((view) => !hasTopicFor(help, { view: view.id, kind: view.kind })).map((view) => `${view.id}:${view.kind}`);
    expect(orphans).toEqual([]);
    expect(PAGES.filter((page) => !hasTopicFor(help, { page }))).toEqual([]);
  });

  it('names its views as the pack labels them', () => {
    // A view renamed in the pack must be renamed in its help: each label is found by the search.
    const help = readHelp(raw, pack.locale);
    const unknown = pack.views.filter((view) => searchHelp(help, view.label).length === 0).map((view) => view.label);
    expect(unknown).toEqual([]);
  });

  it('writes the same structure in both languages (headings, tables, links)', () => {
    const shape = (body: string) => {
      const blocks = parseMarkdown(body);
      return { kinds: blocks.map((block) => (block.kind === 'heading' ? `h${block.level}` : block.kind)).join(' '), links: linksOf(blocks).filter((link) => linkTarget(link).kind !== 'external').sort() };
    };
    const en = readHelp(raw, 'en');
    const fr = readHelp(raw, 'fr');
    for (const topic of en.topics) expect(shape(fr.topics.find((other) => other.id === topic.id)!.body), topic.id).toEqual(shape(topic.body));
  });
});

describe('the French help of the Tracker pack', () => {
  it('names the views, the commands and the fields as the French interface shows them (§ 8 bis D)', () => {
    const texts = trackerPack.translations?.fr?.texts ?? {};
    const help = readHelp(trackerPack.features.help, 'fr', 'en');
    const wrong = help.topics.flatMap((topic) => {
      const bold = [...topic.body.matchAll(/\*\*([^*]+)\*\*/g)].map((match) => match[1]!);
      const menus = [...topic.body.matchAll(/(?:[^\s|*(][^|*(\n→.]* → )+/g)].flatMap((match) => match[0].split(' → ').map((part) => part.trim()));
      return [...bold, ...menus].filter((name) => name in texts && texts[name] !== name).map((name) => `${topic.id}: ${name} = ${texts[name]}`);
    });
    expect(wrong).toEqual([]);
  });
});

describe('docs/guide-utilisateur.md', () => {
  it('is the French guide of the Tracker pack, written from the topics of the help (node tools/guide.mjs)', () => {
    const file = Object.values(GUIDE_FILES)[0] ?? '';
    const expected = guideDocument(readHelp(trackerPack.features.help, 'fr', 'en'), { title: 'Guide utilisateur' });
    const body = (text: string) => text.slice(text.indexOf('\n## '));
    expect(file.startsWith('# Guide utilisateur\n')).toBe(true);
    expect(body(file)).toBe(body(expected));
  });
});
