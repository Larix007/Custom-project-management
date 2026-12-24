// The Markdown of the help texts: a small subset read in-house into a tree
// (never into HTML), so that a text a team rewrites can only become text,
// links to a topic, links to a command or plain outside addresses.
import { describe, expect, it } from 'vitest';
import { inlineText, linkTarget, linksOf, parseInline, parseMarkdown, plainText } from '../../../src/domain/help/markdown';

describe('the Markdown subset of the help', () => {
  it('reads headings, paragraphs, lists, tables, notes, code and rules', () => {
    const blocks = parseMarkdown([
      '## Read a cell', '', 'A cell shows a **date**', 'or a *state*.', '',
      '- one', '- two', '  - nested', '', '1. first', '2. second', '',
      '| Colour | Meaning |', '| --- | --- |', '| red | past |', '',
      '> Note: nothing is lost.', '', '```', 'a  b', '```', '', '---',
    ].join('\n'));
    expect(blocks.map((block) => block.kind)).toEqual(['heading', 'paragraph', 'list', 'list', 'table', 'quote', 'code', 'rule']);
    const [heading, paragraph, bullets, numbered, table, quote, code] = blocks;
    expect(heading).toMatchObject({ kind: 'heading', level: 2 });
    expect(paragraph!.kind === 'paragraph' && inlineText(paragraph!.children)).toBe('A cell shows a date or a state.');
    expect(bullets!.kind === 'list' && [bullets!.ordered, bullets!.items.length, bullets!.items[1]!.blocks[0]!.kind]).toEqual([false, 2, 'list']);
    expect(numbered!.kind === 'list' && numbered!.ordered).toBe(true);
    expect(table!.kind === 'table' && [table!.header.map(inlineText), table!.rows.map((row) => row.map(inlineText))]).toEqual([['Colour', 'Meaning'], [['red', 'past']]]);
    expect(quote!.kind === 'quote' && quote!.tone).toBe('note');
    expect(code).toEqual({ kind: 'code', text: 'a  b' });
  });

  it('reads the marks of a line and leaves an unclosed mark as text', () => {
    expect(parseInline('**bold** and *soft* and `code`')).toEqual([
      { kind: 'strong', children: [{ kind: 'text', text: 'bold' }] }, { kind: 'text', text: ' and ' },
      { kind: 'em', children: [{ kind: 'text', text: 'soft' }] }, { kind: 'text', text: ' and ' }, { kind: 'code', text: 'code' },
    ]);
    expect(inlineText(parseInline('2 * 3 and **open'))).toBe('2 * 3 and **open');
    expect(inlineText(parseInline('`a|b` keeps *its* stars: `*x*`'))).toBe('a|b keeps its stars: *x*');
  });

  it('knows three kinds of links, and refuses an address that could run something', () => {
    expect(linkTarget('help:budget')).toEqual({ kind: 'topic', topic: 'budget' });
    expect(linkTarget('#budget')).toEqual({ kind: 'topic', topic: 'budget' });
    expect(linkTarget('cmd:guide.open')).toEqual({ kind: 'command', command: 'guide.open' });
    expect(linkTarget('https://example.org/a')).toEqual({ kind: 'external', href: 'https://example.org/a' });
    expect(linkTarget('javascript:alert(1)')).toEqual({ kind: 'none' });
    expect(linkTarget('data:text/html,x')).toEqual({ kind: 'none' });
    expect(linksOf(parseMarkdown('See [Budget](help:budget).\n\n- [Guide](cmd:guide.open)\n\n| a |\n| --- |\n| [x](#y) |'))).toEqual(['help:budget', 'cmd:guide.open', '#y']);
  });

  it('never yields markup: what looks like HTML stays text', () => {
    const blocks = parseMarkdown('<img src=x onerror=alert(1)> and <b>bold</b>');
    expect(plainText(blocks)).toBe('<img src=x onerror=alert(1)> and <b>bold</b>');
    expect(blocks).toEqual([{ kind: 'paragraph', children: [{ kind: 'text', text: '<img src=x onerror=alert(1)> and <b>bold</b>' }] }]);
  });

  it('gives the plain text the search reads, one line per block or row', () => {
    expect(plainText(parseMarkdown('## Title\n\nSome **text**.\n\n- a\n- b\n\n| h |\n| --- |\n| c |')).split('\n')).toEqual(['Title', 'Some text.', 'a', 'b', 'h', 'c']);
  });
});
