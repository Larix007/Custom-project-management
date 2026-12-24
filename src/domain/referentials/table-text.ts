// A table as text: lines of cells separated by a tab, ";" or "," with the
// quoting of spreadsheets ("a ""quoted"" cell", line breaks inside quotes).

/** The separator of a text: a tab when the first line holds one, else the more frequent of ";" and ",". */
export function separatorOf(text: string): string {
  const first = text.split(/\r?\n/, 1)[0] ?? '';
  if (first.includes('\t')) return '\t';
  return first.split(';').length >= first.split(',').length && first.includes(';') ? ';' : ',';
}

/** Reads the lines of a table; blank lines are left out, cells are trimmed. */
export function parseTable(text: string, separator: string = separatorOf(text)): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let wasQuoted = false;
  const source = text.replace(/^\uFEFF/, '');
  const endCell = (): void => { row.push(wasQuoted ? cell : cell.trim()); cell = ''; wasQuoted = false; };
  const endRow = (): void => { endCell(); if (row.some((value) => value !== '')) rows.push(row); row = []; };
  for (let position = 0; position < source.length; position++) {
    const ch = source[position]!;
    if (quoted) {
      if (ch === '"' && source[position + 1] === '"') { cell += '"'; position++; } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell.trim() === '') { quoted = true; wasQuoted = true; cell = ''; } else if (ch === separator) endCell();
    else if (ch === '\n') endRow();
    else if (ch !== '\r') cell += ch;
  }
  if (cell !== '' || row.length > 0) endRow();
  return rows;
}

function quote(cell: string, separator: string): string {
  return cell.includes(separator) || cell.includes('"') || cell.includes('\n') || cell !== cell.trim() ? `"${cell.split('"').join('""')}"` : cell;
}

export function tableText(rows: readonly (readonly string[])[], separator = '\t'): string {
  return rows.map((row) => row.map((cell) => quote(cell, separator)).join(separator)).join('\n');
}
