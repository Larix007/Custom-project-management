// A list of records pasted as text, one per line: a key, a separator, a text
// (port of Dom_Guide.ReadPartList, SplitPartLine, IsHeaderLine, PasteReport —
// R-CFG-09, C-CFG-55). The entity, its two fields and the header words come
// from the pack; the sentences come from the translator handed in.

export type Say = (key: string, params?: Record<string, unknown>) => string;

/** What the pack declares for an entity that accepts a pasted list. */
export interface PasteProfile {
  entity: string;
  /** The field that receives the first column: the number or code of the record. */
  key: string;
  /** The field that receives the rest of the line. */
  text: string;
  /** Header words of the first column, compared without case, spaces or punctuation (C-CFG-55). */
  keyHeaders?: readonly string[];
  textHeaders?: readonly string[];
  /** How the sentences name the two columns and one record, when the labels of the fields do not say it. */
  labels?: Partial<PasteLabels>;
  /** Other values every created record receives. */
  preset?: Record<string, unknown>;
}

/** How the sentences name the two columns and one record ("part"). */
export type PasteLabels = { key: string; text: string; noun: string };
export interface SplitLine { key: string; text: string; problem: string }
export interface PastedLine { key: string; text: string }
export interface PasteReading { lines: PastedLine[]; refused: string[] }

const CELL_BREAK = '\u0001';
const QUOTE = '"';

function trimLineEnd(line: string): string {
  return line.replace(/[ \t\r]+$/, '');
}

function unquoted(cell: string): string {
  let text = cell.trim();
  if (text.length >= 2 && text.startsWith(QUOTE) && text.endsWith(QUOTE)) text = text.slice(1, -1).split(QUOTE + QUOTE).join(QUOTE).trim();
  return text;
}

/** A quoted cell that holds line breaks becomes one line; a lone quote leaves the text as it is. */
function joinQuotedCells(text: string): string {
  let result = '';
  let inQuote = false;
  let atFieldStart = true;
  for (let position = 0; position < text.length; position++) {
    const ch = text[position]!;
    if (inQuote) {
      if (ch === QUOTE) {
        if (text[position + 1] === QUOTE) { result += ch; position++; } else inQuote = false;
        result += ch;
      } else result += ch === '\n' ? CELL_BREAK : ch;
    } else {
      if (ch === QUOTE && atFieldStart) inQuote = true;
      result += ch;
      atFieldStart = ch === '\t' || ch === '\n' || (atFieldStart && ch === ' ');
    }
  }
  return inQuote ? text : result;
}

/** One line: the key ends at the first tab, else at the first ";", else at the first "," (the text keeps its commas). */
export function splitLine(line: string, labels: Pick<PasteLabels, 'key' | 'text'>, say: Say): SplitLine {
  const hadTab = line.includes('\t');
  const text = trimLineEnd(line.replace(/^ +/, ''));
  let cut = text.indexOf('\t');
  let atComma = false;
  let rest: string;
  if (cut >= 0) {
    rest = text.slice(cut + 1);
    if (rest.includes('\t')) return { key: '', text: '', problem: say('referentials.paste.tooManyColumns', labels) };
  } else {
    cut = text.indexOf(';');
    if (cut < 0) { cut = text.indexOf(','); atComma = cut >= 0; }
    if (cut < 0) return { key: '', text: '', problem: say(hadTab ? 'referentials.paste.noText' : 'referentials.paste.noSeparator', labels) };
    rest = text.slice(cut + 1);
  }
  const key = unquoted(text.slice(0, cut));
  const value = unquoted(rest);
  let problem = '';
  if (key.length === 0) problem = say('referentials.paste.noKey', labels);
  else if (value.length === 0) problem = say('referentials.paste.noText', labels);
  else if (key.includes(',') || key.includes(';')) problem = say('referentials.paste.keyHasSeparator', labels);
  else if (atComma && key.includes(' ')) problem = say('referentials.paste.keyHasSpace', labels);
  return { key, text: value, problem };
}

export function isBlankLine(line: string): boolean {
  return line.replace(/[\t\r]/g, ' ').trim().length === 0;
}

const headerKey = (cell: string): string => cell.toLowerCase().replace(/[^a-z0-9]/g, '');

/** True for a first line that names the columns instead of a record. */
export function isHeaderLine(profile: Pick<PasteProfile, 'keyHeaders' | 'textHeaders'>, key: string, text = ''): boolean {
  const first = headerKey(key);
  const second = headerKey(text);
  return (first.length > 0 && (profile.keyHeaders ?? []).some((word) => headerKey(word) === first))
    || (second.length > 0 && (profile.textHeaders ?? []).some((word) => headerKey(word) === second));
}

/** Reads the whole box: blank lines skipped, a header first line left out, the unreadable lines named with their number. */
export function readList(text: string, profile: Pick<PasteProfile, 'keyHeaders' | 'textHeaders'>, labels: Pick<PasteLabels, 'key' | 'text'>, say: Say): PasteReading {
  const lines: PastedLine[] = [];
  const refused: string[] = [];
  let lineNumber = 1;
  let seenLine = false;
  for (const raw of joinQuotedCells(text.replace(/\r\n/g, '\n').replace(/\r/g, '\n')).split('\n')) {
    const breaks = raw.split(CELL_BREAK).length - 1;
    const line = raw.split(CELL_BREAK).join(' ');
    if (!isBlankLine(line)) {
      const read = splitLine(line, labels, say);
      const header = !seenLine && isHeaderLine(profile, read.key, read.text);
      if (!header) {
        if (read.problem.length > 0) refused.push(say('referentials.paste.line', { line: lineNumber, problem: read.problem }));
        else lines.push({ key: read.key, text: read.text });
      }
      seenLine = true;
    }
    lineNumber += 1 + breaks;
  }
  return { lines, refused };
}

const bullets = (items: readonly string[]): string => items.map((item) => `- ${item}`).join('\n');

/** The report of a pasted list: what was created, what was skipped and why, what could not be read. */
export function pasteReport(created: number, skipped: readonly string[], refused: readonly string[], say: Say): string {
  let text = say('referentials.paste.created', { count: created });
  if (skipped.length > 0) text += `\n\n${say('referentials.paste.skipped', { count: skipped.length })}\n${bullets(skipped)}`;
  if (refused.length > 0) text += `\n\n${say('referentials.paste.notRead', { count: refused.length })}\n${bullets(refused)}`;
  return text;
}

export function nothingRead(refused: readonly string[], say: Say): string {
  let text = say('referentials.paste.nothing');
  if (refused.length > 0) text += `\n\n${bullets(refused)}`;
  return `${text}\n\n${say('referentials.paste.nothingHint')}`;
}
