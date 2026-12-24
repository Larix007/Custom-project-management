// The HTML side of the clipboard: a spreadsheet puts a <table> next to the
// text when it copies, and reads one when it pastes. Writing a block as a
// table, and reading the first table of an HTML fragment back into rows of
// texts. Pure: the HTML is read as text, without a DOM.
import { parseClipboard } from './clipboard';

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', euro: '€', pound: '£', yen: '¥', cent: '¢', copy: '©', reg: '®', deg: '°',
  laquo: '«', raquo: '»', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', hellip: '…', times: '×', micro: 'µ',
};
// The accented letters a spreadsheet may write by name: "&eacute;" is e + acute.
const ACCENTS: Record<string, string> = { grave: '\u0300', acute: '\u0301', circ: '\u0302', tilde: '\u0303', uml: '\u0308', cedil: '\u0327', ring: '\u030a' };
const LIGATURES: Record<string, string> = { aelig: 'æ', AElig: 'Æ', oelig: 'œ', OElig: 'Œ', szlig: 'ß', oslash: 'ø', Oslash: 'Ø' };

function namedEntity(name: string): string | undefined {
  if (LIGATURES[name]) return LIGATURES[name];
  const accented = /^([A-Za-z])(grave|acute|circ|tilde|uml|cedil|ring)$/.exec(name);
  if (accented) return `${accented[1]!}${ACCENTS[accented[2]!]!}`.normalize('NFC');
  return ENTITIES[name.toLowerCase()];
}

export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Named, decimal and hexadecimal character references read back as characters. */
export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name: string) => {
    if (name[0] === '#') {
      const code = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return namedEntity(name) ?? whole;
  });
}

export interface HtmlTableOptions {
  /** Columns whose cells a spreadsheet must keep as text (codes with leading zeros, long numbers). */
  textColumns?: readonly boolean[];
}

/**
 * A block of texts as an HTML table a spreadsheet pastes cell for cell: a
 * line end inside a cell becomes a line break, a text column is marked so
 * that "007" stays "007".
 */
export function toHtmlTable(block: readonly (readonly string[])[], options: HtmlTableOptions = {}): string {
  const rows = block.map((row) => {
    const cells = row.map((cell, index) => {
      const style = options.textColumns?.[index] ? ' style="mso-number-format:\'\\@\'"' : '';
      return `<td${style}>${escapeHtml(cell).replace(/\r?\n/g, '<br>')}</td>`;
    });
    return `<tr>${cells.join('')}</tr>`;
  });
  return `<meta charset="utf-8"><table>${rows.join('')}</table>`;
}

/** The text of a cell: tags dropped, line breaks kept, references decoded, runs of white space folded. */
function cellText(html: string): string {
  const text = html
    // In HTML a line end of the source is a space; only a <br> or a new paragraph breaks the line.
    .replace(/\s+/g, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div)>\s*<(p|div)[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/[ \t\r\f]*\n[ \t\r\f]*/g, '\n')
    .replace(/[ \t\r\f]+/g, ' ');
  return decodeEntities(text).replace(/\u00a0/g, ' ').trim();
}

function spanOf(attributes: string, name: 'colspan' | 'rowspan'): number {
  const match = new RegExp(`${name}\\s*=\\s*["']?(\\d+)`, 'i').exec(attributes);
  return match ? Math.max(1, Math.min(1000, Number(match[1]))) : 1;
}

/**
 * The rows of the first table of an HTML fragment, or null when it holds no
 * table. A merged cell gives its text to its first cell and leaves the
 * others empty, so that every value stays in its column.
 */
export function parseHtmlTable(html: string): string[][] | null {
  const table = /<table[\s\S]*?<\/table>/i.exec(html.replace(/<!--[\s\S]*?-->/g, ''));
  if (!table) return null;
  const rows: string[][] = [];
  // Cells kept busy by a rowspan of a row above: column → rows still to skip.
  const held = new Map<number, number>();
  for (const rowMatch of table[0].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const row: string[] = [];
    let col = 0;
    const skipHeld = (): void => {
      while ((held.get(col) ?? 0) > 0) {
        held.set(col, held.get(col)! - 1);
        row.push('');
        col += 1;
      }
    };
    for (const cellMatch of rowMatch[1]!.matchAll(/<t[dh]([^>]*)>([\s\S]*?)<\/t[dh]>/gi)) {
      skipHeld();
      const colspan = spanOf(cellMatch[1]!, 'colspan');
      const rowspan = spanOf(cellMatch[1]!, 'rowspan');
      for (let index = 0; index < colspan; index++) {
        row.push(index === 0 ? cellText(cellMatch[2]!) : '');
        if (rowspan > 1) held.set(col, rowspan - 1);
        col += 1;
      }
    }
    skipHeld();
    rows.push(row);
  }
  return rows.length > 0 ? rows : null;
}

export interface ClipboardContent {
  plain: string;
  html: string;
}

/**
 * The block a paste brings. The text is what spreadsheets agree on (one line
 * per row, one tab per cell); the table is read when there is no text, or
 * when the text lost the cells (one line without a tab for a table of
 * several cells, as some applications write it).
 */
export function readClipboard(content: ClipboardContent): string[][] {
  const fromText = parseClipboard(content.plain);
  if (!/<table/i.test(content.html)) return fromText;
  const fromTable = parseHtmlTable(content.html);
  if (!fromTable) return fromText;
  if (fromText.length === 0) return fromTable;
  const cells = (block: readonly (readonly string[])[]): number => block.reduce((sum, row) => sum + row.length, 0);
  const textIsFlat = fromText.every((row) => row.length === 1) && cells(fromTable) > cells(fromText);
  return textIsFlat ? fromTable : fromText;
}
