// The activity log (Tracker App_Log): one line per operation, warning, error
// or measured duration. Pure rules: the format of a line, the text made safe,
// the retention, the rotation, the tail shown to the user, the filter and the
// export. Where the lines are kept is the business of the application.

export type LogLevel = 'INFO' | 'WARN' | 'ERROR' | 'PERF';
export const LOG_LEVELS: readonly LogLevel[] = ['INFO', 'WARN', 'ERROR', 'PERF'];

export interface LogEntry {
  /** ISO-8601 instant. */
  at: string;
  level: LogLevel;
  source: string;
  message: string;
}

/** The bounds of the Tracker (C-APP-19 to C-APP-22); the retention is a setting of the workspace. */
export interface LogBounds {
  /** Lines kept in the journal (C-APP-20). */
  maxLines: number;
  /** Size at which the journal is put aside as "older lines" (C-APP-19). */
  maxBytes: number;
  /** Longest message written (C-APP-21). */
  maxMessage: number;
  /** What the log window reads from the end (C-APP-22). */
  tailBytes: number;
  tailLines: number;
}

export const DEFAULT_LOG_BOUNDS: LogBounds = { maxLines: 500, maxBytes: 2_000_000, maxMessage: 2000, tailBytes: 65_536, tailLines: 300 };

/**
 * A message as it is written (R-APP-40, R-GAP-09): cut at the longest length,
 * and never read as a formula by a spreadsheet the log is opened in — a text
 * that starts with = + - or @ gets a space in front.
 */
export function safeText(message: string, maxLength: number = DEFAULT_LOG_BOUNDS.maxMessage): string {
  const cut = message.slice(0, maxLength);
  return cut.length > 0 && '=+-@'.includes(cut[0]!) ? ` ${cut}` : cut;
}

/** "<instant>  <LEVEL>  [source] message": one line, two spaces between the parts. */
export function logLine(entry: LogEntry): string {
  const source = entry.source.length > 0 ? `[${entry.source}] ` : '';
  return `${entry.at}  ${entry.level}  ${source}${entry.message.replace(/\r?\n/g, ' ')}`;
}

/** Reads a line written by `logLine`; a line of another shape is kept whole as an INFO message. */
export function parseLogLine(line: string): LogEntry {
  const match = /^(\S+) {2}(INFO|WARN|ERROR|PERF) {2}(?:\[([^\]]*)\] )?(.*)$/.exec(line);
  if (!match) return { at: '', level: 'INFO', source: '', message: line };
  return { at: match[1]!, level: match[2] as LogLevel, source: match[3] ?? '', message: match[4] ?? '' };
}

/** The entry added to the lines kept; the oldest go once there are more than `maxLines` (C-APP-20). */
export function appendEntry(lines: readonly string[], entry: LogEntry, bounds: Pick<LogBounds, 'maxLines' | 'maxMessage'>): string[] {
  const next = [...lines, logLine({ ...entry, message: safeText(entry.message, bounds.maxMessage) })];
  const max = Math.max(1, Math.floor(bounds.maxLines));
  return next.length > max ? next.slice(next.length - max) : next;
}

/** A journal that reached its size is put aside whole as the older lines and starts again empty (C-APP-19). */
export function rotate(current: string, maxBytes: number): { current: string; older: string | null } {
  return current.length < maxBytes ? { current, older: null } : { current: '', older: current };
}

/**
 * The end of a text of lines (App_Log.TailText): the last `maxLines` complete
 * lines; `cutFirst` drops a first line that was read from its middle.
 */
export function tailText(content: string, maxLines: number, cutFirst: boolean): { text: string; lineCount: number } {
  let text = content.replaceAll('\u0000', ' ');
  if (cutFirst) {
    const first = text.indexOf('\n');
    text = first < 0 ? '' : text.slice(first + 1);
  }
  text = text.replace(/[\r\n]+$/, '');
  if (text.length === 0) return { text: '', lineCount: 0 };
  let count = 1;
  let position = text.length - 1;
  let cut = -1;
  while (position >= 0) {
    const feed = text.lastIndexOf('\n', position);
    if (feed < 0) break;
    if (count >= maxLines) {
      cut = feed;
      break;
    }
    count += 1;
    position = feed - 1;
  }
  return { text: cut >= 0 ? text.slice(cut + 1) : text, lineCount: count };
}

export interface TailTexts {
  /** "Last {count} lines of {name} ({size} KB)" */
  header: string;
  older: string;
  empty: string;
  noLine: string;
  /** "-- end of log -- file: {name}" */
  end: string;
}

export const DEFAULT_TAIL_TEXTS: TailTexts = {
  header: 'Last {count} lines of {name} ({size} KB)',
  older: 'Older lines: {name}.old',
  empty: '(the log is empty)',
  noLine: '(no complete line to show)',
  end: '-- end of log -- file: {name}',
};

/** What the log window shows (App_Log.ReadTail): a header, the last lines, where the log is. */
export function readTail(
  content: string, name: string, hasOlder: boolean, bounds: Pick<LogBounds, 'tailBytes' | 'tailLines'> = DEFAULT_LOG_BOUNDS,
  texts: TailTexts = DEFAULT_TAIL_TEXTS,
): string {
  const total = content.length;
  const first = Math.max(0, total - bounds.tailBytes);
  const tail = total > 0 ? tailText(content.slice(first), bounds.tailLines, first > 0) : { text: '', lineCount: 0 };
  const fill = (text: string): string => text.replace('{count}', String(tail.lineCount)).replace('{name}', name).replace('{size}', String(Math.floor((total + 1023) / 1024)));
  let header = fill(texts.header);
  if (hasOlder) header += `\n${fill(texts.older)}`;
  const body = total === 0 ? texts.empty : tail.lineCount === 0 ? texts.noLine : tail.text;
  return `${header}\n\n${body}\n\n${fill(texts.end)}`;
}

export interface LogFilter {
  levels?: readonly LogLevel[];
  /** Found in the message or in the source, case aside. */
  text?: string;
  /** ISO day or instant: entries from it on. */
  since?: string;
}

export function filterEntries(entries: readonly LogEntry[], filter: LogFilter): LogEntry[] {
  const wanted = (filter.text ?? '').trim().toLowerCase();
  return entries.filter((entry) =>
    (!filter.levels || filter.levels.length === 0 || filter.levels.includes(entry.level))
    && (wanted.length === 0 || entry.message.toLowerCase().includes(wanted) || entry.source.toLowerCase().includes(wanted))
    && (!filter.since || entry.at >= filter.since));
}

/** "PERF <label> 0.000 s": the duration of a measured operation (App_Perf, C-APP-23). */
export function perfMessage(label: string, milliseconds: number): string {
  return `PERF ${label} ${(Math.max(0, milliseconds) / 1000).toFixed(3)} s`;
}

/** Our own codes read better relative to their base ("TRK+12"); any other is shown as it is (C-APP-26). */
export function errorCode(code: number | string, base?: { value: number; prefix: string }): string {
  if (typeof code === 'number' && base && code > base.value && code < base.value + 10_000) return `${base.prefix}+${code - base.value}`;
  return String(code);
}

/** The report of an unexpected failure (App_Errors.Report): where, what, and its code. */
export function errorReport(source: string, description: string, code: string, texts: { wrong: string; code: string }): string {
  let text = `${texts.wrong.replace('{source}', source)}\n\n${description}`;
  if (code.length > 0 && code !== '0') text += `\n\n${texts.code.replace('{code}', code)}`;
  return text;
}

/** One line for the status area: blanks collapsed, cut near the limit with "..." (App_Errors.OneLine). */
export function oneLine(text: string, limit: number): string {
  const line = text.replace(/[\r\n\t]/g, ' ').replace(/ {2,}/g, ' ').trim();
  return line.length > limit ? `${line.slice(0, limit - 3)}...` : line;
}

/** The notes of the status area (V-339): a sentence added stands before the note of its own gesture only. */
export function createStatusNotes(limit: number): { note(message: string): string; add(message: string): string; forget(): void; shown(): string } {
  let base = '';
  let added = '';
  let shown = '';
  const write = (message: string): string => {
    base = message;
    const text = oneLine(`${added} ${message}`, limit);
    if (text.length > 0) shown = text;
    return shown;
  };
  return {
    note: write,
    add(message) {
      if (!added.includes(message)) added = `${added} ${message}`.trim();
      return write(base);
    },
    forget() {
      base = '';
      added = '';
    },
    shown: () => shown,
  };
}
