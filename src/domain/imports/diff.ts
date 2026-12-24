// What an import decides for one value, and how it says it: fill a blank,
// replace, clear, leave alone; the texts of the report. Port of the Tracker's
// Dom_ImportDiff (R-IMP-09, F-IMP-02, F-IMP-03, C-IMP-04).
import { clean, normalizeCode } from '../util/text';

/** What the file brings to a field of a record: nothing, a value for a blank, the same value, another value. */
export type FillOutcome = 'nothing' | 'write' | 'same' | 'different';

/** R-IMP-09: a blank of the file never writes; a blank of the record is filled; texts compare trimmed, without case. */
export function decideFill(current: unknown, file: unknown): FillOutcome {
  const fileText = clean(file);
  if (fileText === '') return 'nothing';
  const currentText = clean(current);
  if (currentText === '') return 'write';
  return currentText.toLowerCase() === fileText.toLowerCase() ? 'same' : 'different';
}

export type ChangeKind = 'none' | 'fill' | 'replace' | 'clear' | 'same';

export interface ChangeFacts {
  /** The field may be emptied by a blank of the file (C-IMP-05). */
  clearable: boolean;
  /** The column is in the file: a column that is absent never clears. */
  columnPresent: boolean;
  /** The value of the file was refused: a refused value is not a blank. */
  refused: boolean;
}

/** R-IMP-09: the change a value of the file asks of a value of the workspace. */
export function classifyChange(current: unknown, file: unknown, facts: ChangeFacts): ChangeKind {
  const outcome = decideFill(current, file);
  if (outcome === 'nothing') {
    return facts.clearable && facts.columnPresent && !facts.refused && clean(current) !== '' ? 'clear' : 'none';
  }
  if (outcome === 'write') return 'fill';
  return outcome === 'same' ? 'same' : 'replace';
}

/** The choices of the user: what an import may do (C-IMP-04). */
export interface ImportChoices {
  create: boolean;
  fill: boolean;
  replace: boolean;
  clear: boolean;
}

/** F-IMP-02: a change is applied only when its choice is checked. */
export function choicesAllow(kind: ChangeKind, choices: Pick<ImportChoices, 'fill' | 'replace' | 'clear'>): boolean {
  if (kind === 'fill') return choices.fill;
  if (kind === 'replace') return choices.replace;
  if (kind === 'clear') return choices.clear;
  return false;
}

/** "Create, Fill", or "none" when nothing is checked; the names come from the profile. F-IMP-03 */
export function describeChoices(choices: Readonly<Record<string, boolean>>, names: Readonly<Record<string, string>>, none = 'none'): string {
  const checked = Object.keys(names).filter((key) => choices[key] === true).map((key) => names[key]!);
  return checked.length > 0 ? checked.join(', ') : none;
}

/** "Project 'P1'". */
export function recordLabel(kind: string, key: string): string {
  return `${kind} '${key}'`;
}

/** A value between quotes, "(blank)" for none. */
export function quotedValue(value: unknown, blank = '(blank)'): string {
  const text = clean(value);
  return text === '' ? blank : `'${text}'`;
}

/** "Book / Sheet / row 5". F-IMP-03 */
export function sourceLocation(book: string, sheet: string, row: number): string {
  return `${book.trim()} / ${sheet.trim()} / row ${row}`;
}

/** The row of a location, 0 when it names none. */
export function rowOfLocation(location: string): number {
  const match = /row (\d+)\s*$/.exec(location);
  return match ? Number(match[1]) : 0;
}

/** "row 5 | Project 'P1' | Business Unit | 'Ops' -> 'Engineering'". F-IMP-03 */
export function describeChange(location: string, label: string, field: string, before: unknown, after: unknown): string {
  const row = rowOfLocation(location);
  return `${row > 0 ? `row ${row}` : location} | ${label} | ${field} | ${quotedValue(before)} -> ${quotedValue(after)}`;
}

/** "5-9, 12, 14-15": rows in the order they were met, runs joined. */
export function rowRanges(rows: readonly number[]): string {
  if (rows.length === 0) return '';
  const parts: string[] = [];
  let first = rows[0]!;
  let last = first;
  const flush = (): void => void parts.push(first === last ? String(first) : `${first}-${last}`);
  for (const current of rows.slice(1)) {
    if (current === last + 1) { last = current; continue; }
    flush();
    first = current;
    last = current;
  }
  flush();
  return parts.join(', ');
}

/** "B.xlsx / Values / rows 5-9, 12 (6 rows)": one line for the rows that share a warning. F-IMP-03 */
export function sourceLocationOfRows(book: string, sheet: string, rows: readonly number[]): string {
  if (rows.length === 1) return sourceLocation(book, sheet, rows[0]!);
  return `${book.trim()} / ${sheet.trim()} / rows ${rowRanges(rows)} (${rows.length} rows)`;
}

/** "Engineering: Design, Analysis; Quality: FAI; Testing": names under their groups, in the order met, each once. */
export function groupedNames(pairs: readonly (readonly [string, string])[]): string {
  const order: string[] = [];
  const labels = new Map<string, string>();
  const items = new Map<string, string[]>();
  for (const [rawGroup, rawItem] of pairs) {
    let group = rawGroup.trim();
    let item = rawItem.trim();
    let key: string;
    if (group === '') { key = `|${item.toLowerCase()}`; group = item; item = ''; } else key = `G${group.toLowerCase()}`;
    if (!labels.has(key)) { labels.set(key, group); items.set(key, []); order.push(key); }
    const list = items.get(key)!;
    if (item !== '' && !list.some((known) => known.toLowerCase() === item.toLowerCase())) list.push(item);
  }
  return order
    .map((key) => (items.get(key)!.length > 0 ? `${labels.get(key)}: ${items.get(key)!.join(', ')}` : labels.get(key)!))
    .filter((part) => part !== '').join('; ');
}

/** "'Titan', 'TITAN ENGINEERING' and 1 more". */
export function quotedList(values: readonly string[], maxShown: number): string {
  const shown = values.slice(0, maxShown).map((value) => `'${value}'`).join(', ');
  return values.length > maxShown ? `${shown} and ${values.length - maxShown} more` : shown;
}

/** "- a" lines. */
export function bulletList(items: readonly string[]): string {
  return items.map((item) => `- ${item}`).join('\n');
}

/** The key of a record matched on several codes: "P1|A1" (R-IMP-05). */
export function compositeKey(...segments: unknown[]): string {
  return segments.map((segment) => normalizeCode(segment)).join('|');
}

/** The key of a step of a record: codes for the owners, the name in upper case ("P1||GATE A COMPLETION"). */
export function stepKey(owner: unknown, line: unknown, name: unknown): string {
  return `${normalizeCode(owner)}|${normalizeCode(line)}|${clean(name).toUpperCase()}`;
}

/** The value a list falls back on when the file names none it knows: the named one when the list has it, else its first value. R-IMP-12 */
export function fallbackValue(values: readonly string[], preferred: string): string {
  const found = values.find((value) => value.trim().toLowerCase() === preferred.trim().toLowerCase());
  return found ?? values[0] ?? '';
}
