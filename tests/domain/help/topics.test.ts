// The help as data of a pack: topics in several languages, the topic that
// explains where the user is, what the team rewrote, the search, the whole
// guide as one document, and the checks the packs run on their own help.
import { describe, expect, it } from 'vitest';
import { guideDocument, headingAnchor } from '../../../src/domain/help/guide-document';
import { foldText, searchHelp, searchWords } from '../../../src/domain/help/search';
import { hasTopicFor, helpProblems, localText, readHelp, topicFor, withLocalText, type HelpFeature } from '../../../src/domain/help/topics';

const FEATURE: HelpFeature = {
  title: { en: 'User guide', fr: 'Guide utilisateur' },
  home: 'start',
  sections: [{ id: 'a', title: { en: 'Basics', fr: 'Bases' } }, { id: 'b', title: { en: 'More', fr: 'Plus' } }],
  topics: [
    { id: 'start', section: 'a', pages: ['projects'], title: { en: 'Start', fr: 'Démarrer' }, body: { en: 'Welcome. See [Budget](help:budget) and the [guide](cmd:guide.open).', fr: 'Bienvenue. Voir [Budget](help:budget).' } },
    { id: 'grid', section: 'a', kinds: ['grid'], title: { en: 'Grids', fr: 'Grilles' }, keywords: { en: 'spreadsheet', fr: 'tableur' }, body: { en: '## Paste\n\nPaste a block of cells.', fr: '## Coller\n\nCollez un bloc de cellules.' } },
    { id: 'budget', section: 'b', views: ['budget'], kinds: ['pivot'], title: { en: 'Budget', fr: 'Budget' }, body: { en: 'Amounts by month. Closed months ask for a reason.', fr: 'Montants par mois. Un mois clôturé demande une raison.' } },
  ],
};

describe('the help of a pack', () => {
  it('is read in the language asked for, else the language of the pack, else any', () => {
    expect(localText({ en: 'Budget', fr: 'Budget (fr)' }, 'fr')).toBe('Budget (fr)');
    expect(localText({ en: 'Only English' }, 'fr', 'en')).toBe('Only English');
    expect(localText({ de: 'Nur Deutsch' }, 'fr', 'en')).toBe('Nur Deutsch');
    expect(localText('Plain', 'fr')).toBe('Plain');
    expect(withLocalText('Plain', 'fr', 'Simple')).toEqual({ fr: 'Simple' });
    expect(withLocalText({ en: 'A' }, 'fr', 'B')).toEqual({ en: 'A', fr: 'B' });
    const help = readHelp(FEATURE, 'fr', 'en');
    expect([help.title, help.home, help.sections.map((section) => `${section.title}:${section.topics.map((topic) => topic.title).join(',')}`)])
      .toEqual(['Guide utilisateur', 'start', ['Bases:Démarrer,Grilles', 'Plus:Budget']]);
  });

  it('tolerates what is missing or malformed', () => {
    expect(readHelp(undefined, 'en')).toMatchObject({ topics: [], sections: [] });
    const help = readHelp({ topics: [{ id: 'a', title: 'A', body: 'x' }, { id: 'a', title: 'twice', body: 'y' }, { title: 'no id' }, 7], home: 'nowhere' }, 'en');
    expect(help.topics.map((topic) => topic.id)).toEqual(['a']);
    expect(help.home).toBe('a');
  });

  it('finds the topic of a view by its id, else by its kind, else by the page, else the first page', () => {
    const help = readHelp(FEATURE, 'en');
    expect(topicFor(help, { view: 'budget', kind: 'grid' })!.id).toBe('budget');
    expect(topicFor(help, { view: 'myOwnGrid', kind: 'grid' })!.id).toBe('grid');
    expect(topicFor(help, { page: 'projects' })!.id).toBe('start');
    expect(topicFor(help, { view: 'unknown', kind: 'unknown' })!.id).toBe('start');
    expect([hasTopicFor(help, { view: 'budget' }), hasTopicFor(help, { view: 'unknown', kind: 'unknown' })]).toEqual([true, false]);
  });

  it('applies what the team rewrote, in the language it wrote it, and adds its own topics', () => {
    const custom = { budget: { title: { fr: 'Le budget' }, body: { fr: 'Notre règle.' } }, mine: { title: { fr: 'Nos usages' }, body: { fr: 'Texte.' }, section: 'b' } };
    const fr = readHelp({ ...FEATURE, custom }, 'fr', 'en');
    const budget = fr.topics.find((topic) => topic.id === 'budget')!;
    expect([budget.title, budget.body, budget.custom, budget.added]).toEqual(['Le budget', 'Notre règle.', true, false]);
    const mine = fr.topics.find((topic) => topic.id === 'mine')!;
    expect([mine.title, mine.section, mine.custom, mine.added]).toEqual(['Nos usages', 'b', true, true]);
    // The other language keeps the delivered text of a topic rewritten in French only.
    const en = readHelp({ ...FEATURE, custom }, 'en', 'en');
    expect(en.topics.find((topic) => topic.id === 'budget')).toMatchObject({ title: 'Budget', custom: false });
    expect(fr.topics.find((topic) => topic.id === 'start')!.custom).toBe(false);
  });

  it('searches every word, accents and case aside, the title first', () => {
    expect(foldText('  Mois  CLÔTURÉ ')).toBe('mois cloture');
    expect(searchWords('mois, clôturé')).toEqual(['mois', 'cloture']);
    const fr = readHelp(FEATURE, 'fr');
    expect(searchHelp(fr, 'cloture').map((hit) => hit.topic.id)).toEqual(['budget']);
    expect(searchHelp(fr, 'tableur')[0]!.topic.id).toBe('grid');
    expect(searchHelp(fr, 'budget').map((hit) => hit.topic.id)).toEqual(['budget', 'start']);
    expect(searchHelp(fr, 'budget cellules')).toEqual([]);
    expect(searchHelp(fr, '   ')).toEqual([]);
    expect(searchHelp(fr, 'cloture')[0]!.excerpt).toBe('Montants par mois. Un mois clôturé demande une raison.');
  });

  it('writes the whole guide as one document, links between topics kept, command links as text', () => {
    expect(headingAnchor('Ce qui a changé depuis Excel')).toBe('ce-qui-a-changé-depuis-excel');
    expect(guideDocument(readHelp(FEATURE, 'en'), { intro: 'Kept with the application.' })).toBe([
      '# User guide', '', 'Kept with the application.', '', '## Basics', '', '### Start', '',
      'Welcome. See [Budget](#budget) and the guide.', '', '### Grids', '', '#### Paste', '', 'Paste a block of cells.', '',
      '## More', '', '### Budget', '', 'Amounts by month. Closed months ask for a reason.', '',
    ].join('\n'));
  });

  it('names what is wrong in a help: twice the same id, a language left out, a dead link, an unknown section', () => {
    expect(helpProblems(FEATURE, ['en', 'fr'])).toEqual([]);
    const broken = {
      home: 'gone', sections: [{ id: 'a', title: 'A' }],
      topics: [
        { id: 'x', section: 'a', title: { en: 'X' }, body: { en: 'See [y](help:nowhere) and [z](javascript:1).', fr: 'Voir.' } },
        { id: 'x', section: 'zz', title: 'Again', body: '' },
      ],
    };
    expect(helpProblems(broken, ['en', 'fr']).map((problem) => `${problem.problem} ${problem.detail}`)).toEqual([
      'DUPLICATE x', 'BROKEN_LINK en: help:nowhere', 'BROKEN_LINK en: javascript:1', 'MISSING_LANGUAGE title.fr',
      'UNKNOWN_SECTION zz', 'EMPTY body.en', 'EMPTY body.fr', 'BROKEN_LINK home',
    ]);
  });
});
