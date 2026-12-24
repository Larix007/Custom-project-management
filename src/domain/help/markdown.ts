// The small Markdown the help topics are written in, read into a tree the
// interface draws itself (no HTML is ever injected). The subset: headings
// (# to ####), paragraphs, bulleted and numbered lists (nested by
// indentation), quotes that are notes ("> " — "> Tip:", "> Warning:" set the
// tone), tables with a header row, fenced code, rules, and in a line **bold**,
// *italic*, `code` and [links](target). A link to "help:<topic>" (or
// "#<topic>") opens another topic, "cmd:<command>" runs a command of the
// application, anything else is an outside address.

export type Inline =
  | { kind: 'text'; text: string }
  | { kind: 'strong'; children: Inline[] }
  | { kind: 'em'; children: Inline[] }
  | { kind: 'code'; text: string }
  | { kind: 'link'; target: string; children: Inline[] };

export interface ListItem {
  children: Inline[];
  /** A list nested under the item. */
  blocks: Block[];
}

export type QuoteTone = 'note' | 'tip' | 'warning';

export type Block =
  | { kind: 'heading'; level: 1 | 2 | 3 | 4; children: Inline[] }
  | { kind: 'paragraph'; children: Inline[] }
  | { kind: 'list'; ordered: boolean; items: ListItem[] }
  | { kind: 'quote'; tone: QuoteTone; blocks: Block[] }
  | { kind: 'code'; text: string }
  | { kind: 'table'; header: Inline[][]; rows: Inline[][][] }
  | { kind: 'rule' };

/** What a link points to. */
export type LinkTarget =
  | { kind: 'topic'; topic: string }
  | { kind: 'command'; command: string }
  | { kind: 'external'; href: string }
  | { kind: 'none' };

export function linkTarget(target: string): LinkTarget {
  const trimmed = target.trim();
  if (trimmed.startsWith('help:')) return { kind: 'topic', topic: trimmed.slice(5) };
  if (trimmed.startsWith('#')) return { kind: 'topic', topic: trimmed.slice(1) };
  if (trimmed.startsWith('cmd:')) return { kind: 'command', command: trimmed.slice(4) };
  // Only addresses that cannot run anything are kept as links.
  if (/^(https?:|mailto:)/i.test(trimmed)) return { kind: 'external', href: trimmed };
  return { kind: 'none' };
}

const text = (value: string): Inline => ({ kind: 'text', text: value });

/** Reads the marks of one line. A mark that is not closed stays plain text. */
export function parseInline(source: string): Inline[] {
  const out: Inline[] = [];
  let plain = '';
  const flush = (): void => {
    if (plain.length > 0) out.push(text(plain));
    plain = '';
  };
  let i = 0;
  while (i < source.length) {
    const char = source[i]!;
    if (char === '\\' && i + 1 < source.length && /[\\`*_[\]()|#>-]/.test(source[i + 1]!)) {
      plain += source[i + 1];
      i += 2;
      continue;
    }
    if (char === '`') {
      const end = source.indexOf('`', i + 1);
      if (end > i) {
        flush();
        out.push({ kind: 'code', text: source.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }
    if (char === '*') {
      const double = source[i + 1] === '*';
      const mark = double ? '**' : '*';
      const end = source.indexOf(mark, i + mark.length);
      const inner = end > i ? source.slice(i + mark.length, end) : '';
      if (inner.trim().length > 0 && inner === inner.trim()) {
        flush();
        out.push({ kind: double ? 'strong' : 'em', children: parseInline(inner) });
        i = end + mark.length;
        continue;
      }
    }
    if (char === '[') {
      const close = source.indexOf('](', i + 1);
      const end = close > i ? source.indexOf(')', close + 2) : -1;
      if (end > close && !source.slice(i + 1, close).includes('[')) {
        flush();
        out.push({ kind: 'link', target: source.slice(close + 2, end).trim(), children: parseInline(source.slice(i + 1, close)) });
        i = end + 1;
        continue;
      }
    }
    plain += char;
    i += 1;
  }
  flush();
  return out;
}

const HEADING = /^(#{1,4})\s+(.*?)\s*#*\s*$/;
const BULLET = /^(\s*)([-*+])\s+(.*)$/;
const NUMBERED = /^(\s*)(\d{1,3})[.)]\s+(.*)$/;
const RULE = /^\s*(-{3,}|\*{3,}|_{3,})\s*$/;
const FENCE = /^\s*```/;
const TABLE_ROW = /^\s*\|.*\|\s*$/;
const TABLE_SEPARATOR = /^\s*\|(\s*:?-{2,}:?\s*\|)+\s*$/;

const cells = (line: string): string[] => {
  const inner = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return inner.split(/(?<!\\)\|/).map((cell) => cell.trim().replace(/\\\|/g, '|'));
};

const listStart = (line: string): { indent: number; ordered: boolean; rest: string } | undefined => {
  const bullet = BULLET.exec(line);
  if (bullet) return { indent: bullet[1]!.length, ordered: false, rest: bullet[3]! };
  const numbered = NUMBERED.exec(line);
  if (numbered) return { indent: numbered[1]!.length, ordered: true, rest: numbered[3]! };
  return undefined;
};

const startsBlock = (line: string): boolean =>
  line.trim() === '' || HEADING.test(line) || RULE.test(line) || FENCE.test(line) || /^\s*>/.test(line) || TABLE_ROW.test(line) || listStart(line) !== undefined;

function toneOf(first: string): { tone: QuoteTone; rest: string } {
  const match = /^\**\s*(tip|astuce|conseil|warning|attention|important|note|remarque)\s*\**\s*[:：]\s*\**\s*/i.exec(first);
  if (!match) return { tone: 'note', rest: first };
  const word = match[1]!.toLowerCase();
  const tone: QuoteTone = ['tip', 'astuce', 'conseil'].includes(word) ? 'tip' : ['warning', 'attention', 'important'].includes(word) ? 'warning' : 'note';
  // The word itself stays written: it is part of the sentence.
  return { tone, rest: first };
}

/** Reads a whole text into blocks. Never throws: what is not understood is a paragraph. */
export function parseMarkdown(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  return parseLines(lines);
}

function parseLines(lines: string[]): Block[] {
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    if (line.trim() === '') {
      i += 1;
      continue;
    }
    if (FENCE.test(line)) {
      const body: string[] = [];
      i += 1;
      while (i < lines.length && !FENCE.test(lines[i]!)) body.push(lines[i++]!);
      i += 1;
      blocks.push({ kind: 'code', text: body.join('\n') });
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      blocks.push({ kind: 'heading', level: heading[1]!.length as 1 | 2 | 3 | 4, children: parseInline(heading[2]!) });
      i += 1;
      continue;
    }
    if (RULE.test(line)) {
      blocks.push({ kind: 'rule' });
      i += 1;
      continue;
    }
    if (/^\s*>/.test(line)) {
      const inner: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i]!)) inner.push(lines[i++]!.replace(/^\s*>\s?/, ''));
      const { tone } = toneOf(inner[0] ?? '');
      blocks.push({ kind: 'quote', tone, blocks: parseLines(inner) });
      continue;
    }
    if (TABLE_ROW.test(line) && i + 1 < lines.length && TABLE_SEPARATOR.test(lines[i + 1]!)) {
      const header = cells(line).map(parseInline);
      i += 2;
      const rows: Inline[][][] = [];
      while (i < lines.length && TABLE_ROW.test(lines[i]!)) {
        const row = cells(lines[i++]!).map(parseInline);
        while (row.length < header.length) row.push([]);
        rows.push(row.slice(0, header.length));
      }
      blocks.push({ kind: 'table', header, rows });
      continue;
    }
    const start = listStart(line);
    if (start) {
      const items: ListItem[] = [];
      while (i < lines.length) {
        const current = listStart(lines[i]!);
        if (!current || current.indent !== start.indent || current.ordered !== start.ordered) break;
        let sentence = current.rest;
        i += 1;
        const nested: string[] = [];
        while (i < lines.length) {
          const next = lines[i]!;
          const nextStart = listStart(next);
          if (nextStart && nextStart.indent <= start.indent) break;
          if (next.trim() === '') {
            // A blank line ends the list unless an indented line follows.
            const after = lines[i + 1];
            if (after === undefined || after.trim() === '' || after.length - after.trimStart().length <= start.indent) break;
            nested.push('');
            i += 1;
            continue;
          }
          const indent = next.length - next.trimStart().length;
          if (!nextStart && indent <= start.indent && startsBlock(next)) break;
          if (!nextStart && nested.length === 0) sentence += ` ${next.trim()}`;
          else nested.push(next.slice(Math.min(indent, start.indent + 2)));
          i += 1;
        }
        items.push({ children: parseInline(sentence), blocks: nested.length > 0 ? parseLines(nested) : [] });
      }
      blocks.push({ kind: 'list', ordered: start.ordered, items });
      continue;
    }
    const sentence: string[] = [line.trim()];
    i += 1;
    while (i < lines.length && !startsBlock(lines[i]!)) sentence.push(lines[i++]!.trim());
    blocks.push({ kind: 'paragraph', children: parseInline(sentence.join(' ')) });
  }
  return blocks;
}

/** The words of inline marks, without the marks. */
export function inlineText(inlines: readonly Inline[]): string {
  return inlines.map((inline) => (inline.kind === 'text' || inline.kind === 'code' ? inline.text : inlineText(inline.children))).join('');
}

/** The words of a text, without any mark: what the search reads. */
export function plainText(blocks: readonly Block[]): string {
  const parts: string[] = [];
  const walk = (list: readonly Block[]): void => {
    for (const block of list) {
      if (block.kind === 'heading' || block.kind === 'paragraph') parts.push(inlineText(block.children));
      else if (block.kind === 'list') for (const item of block.items) {
        parts.push(inlineText(item.children));
        walk(item.blocks);
      } else if (block.kind === 'quote') walk(block.blocks);
      else if (block.kind === 'code') parts.push(block.text);
      else if (block.kind === 'table') {
        parts.push(block.header.map(inlineText).join(' '));
        for (const row of block.rows) parts.push(row.map(inlineText).join(' '));
      }
    }
  };
  walk(blocks);
  return parts.filter((part) => part.trim().length > 0).join('\n');
}

/** Every link of a text, in reading order. */
export function linksOf(blocks: readonly Block[]): string[] {
  const found: string[] = [];
  const inline = (list: readonly Inline[]): void => {
    for (const item of list) {
      if (item.kind === 'link') found.push(item.target);
      if (item.kind === 'strong' || item.kind === 'em' || item.kind === 'link') inline(item.children);
    }
  };
  const walk = (list: readonly Block[]): void => {
    for (const block of list) {
      if (block.kind === 'heading' || block.kind === 'paragraph') inline(block.children);
      else if (block.kind === 'list') for (const item of block.items) {
        inline(item.children);
        walk(item.blocks);
      } else if (block.kind === 'quote') walk(block.blocks);
      else if (block.kind === 'table') {
        block.header.forEach(inline);
        block.rows.forEach((row) => row.forEach(inline));
      }
    }
  };
  walk(blocks);
  return found;
}
