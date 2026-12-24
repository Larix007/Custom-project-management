// The search of the help: every word typed must be found (accents and case
// aside) in the title, the keywords or the text of a topic. A word found in
// the title weighs more than one in a heading, a keyword or the running text;
// the answer carries the sentence where the first word was found.
import { stripAccents } from '../util/text';
import { parseMarkdown, plainText, inlineText } from './markdown';
import type { Help, HelpTopic } from './topics';

export interface HelpHit {
  topic: HelpTopic;
  score: number;
  /** The line of the text where the words were found; '' when only the title matched. */
  excerpt: string;
}

export const EXCERPT_MAX = 160;
const WEIGHT = { title: 8, keyword: 5, heading: 3, body: 1 } as const;

/** How a text is compared: lower case, no accent, one space between words. */
export function foldText(text: string): string {
  return stripAccents(text).toLowerCase().replace(/\s+/g, ' ').trim();
}

/** The words of a question. */
export function searchWords(query: string): string[] {
  return foldText(query).split(/[\s,;]+/).filter((word) => word.length > 0);
}

function excerptOf(line: string, word: string): string {
  if (line.length <= EXCERPT_MAX) return line;
  const at = Math.max(0, foldText(line).indexOf(word));
  const start = Math.max(0, Math.min(at - 40, line.length - EXCERPT_MAX));
  return `${start > 0 ? '…' : ''}${line.slice(start, start + EXCERPT_MAX).trim()}${start + EXCERPT_MAX < line.length ? '…' : ''}`;
}

/**
 * The topics that answer a question, best first (then in the order of the
 * guide). An empty question finds nothing: the caller shows the contents.
 */
export function searchHelp(help: Help, query: string): HelpHit[] {
  const words = searchWords(query);
  if (words.length === 0) return [];
  const hits: (HelpHit & { order: number })[] = [];
  help.topics.forEach((topic, order) => {
    const blocks = parseMarkdown(topic.body);
    const title = foldText(topic.title);
    const keywords = foldText(topic.keywords);
    const headings = foldText(blocks.flatMap((block) => (block.kind === 'heading' ? [inlineText(block.children)] : [])).join(' \n '));
    const lines = plainText(blocks).split('\n');
    const folded = lines.map(foldText);
    let score = 0;
    let excerpt = '';
    for (const word of words) {
      const inTitle = title.includes(word);
      const inKeywords = keywords.includes(word);
      const inHeadings = headings.includes(word);
      const line = folded.findIndex((candidate) => candidate.includes(word));
      if (!inTitle && !inKeywords && !inHeadings && line < 0) return;
      score += (inTitle ? WEIGHT.title : 0) + (inKeywords ? WEIGHT.keyword : 0) + (inHeadings ? WEIGHT.heading : 0) + (line >= 0 ? WEIGHT.body : 0);
      if (excerpt === '' && line >= 0) excerpt = excerptOf(lines[line]!, word);
    }
    hits.push({ topic, score, excerpt, order });
  });
  return hits.sort((a, b) => b.score - a.score || a.order - b.order).map(({ topic, score, excerpt }) => ({ topic, score, excerpt }));
}
