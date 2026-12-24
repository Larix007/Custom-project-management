// App_Log, App_Perf and App_Errors as pure rules; the status-note oracles are those of Tst_Core.
import { describe, expect, it } from 'vitest';
import {
  appendEntry, createStatusNotes, DEFAULT_LOG_BOUNDS, errorCode, errorReport, filterEntries, logLine, oneLine, parseLogLine, perfMessage, readTail, rotate, safeText, tailText,
  type LogEntry,
} from '../../../src/domain/maintenance/log';

const entry = (message: string, level: LogEntry['level'] = 'INFO', source = '', at = '2026-03-02T08:00:00'): LogEntry => ({ at, level, source, message });

describe('activity log (App_Log)', () => {
  it('C-APP-19 C-APP-20 C-APP-21 C-APP-22 the bounds are those of the Tracker', () => {
    expect(DEFAULT_LOG_BOUNDS).toEqual({ maxLines: 500, maxBytes: 2_000_000, maxMessage: 2000, tailBytes: 65_536, tailLines: 300 });
  });

  it('R-APP-40 a line reads "<instant>  <LEVEL>  [source] message" and is read back', () => {
    const line = logLine(entry('Workbook opened', 'INFO', 'App_Main'));
    expect(line).toBe('2026-03-02T08:00:00  INFO  [App_Main] Workbook opened');
    expect(parseLogLine(line)).toEqual(entry('Workbook opened', 'INFO', 'App_Main'));
    expect(logLine(entry('no source'))).toBe('2026-03-02T08:00:00  INFO  no source');
    expect(logLine(entry('two\r\nlines', 'ERROR', 'X'))).toBe('2026-03-02T08:00:00  ERROR  [X] two lines');
    expect(parseLogLine('free text')).toEqual({ at: '', level: 'INFO', source: '', message: 'free text' });
  });

  it('R-GAP-09 R-APP-40 C-APP-21 a message is cut at its longest length and never reads as a formula', () => {
    expect(safeText('=SUM(A1)')).toBe(' =SUM(A1)');
    expect(safeText('+1')).toBe(' +1');
    expect(safeText('-x')).toBe(' -x');
    expect(safeText('@cmd')).toBe(' @cmd');
    expect(safeText('plain')).toBe('plain');
    expect(safeText('x'.repeat(2500))).toHaveLength(2000);
    expect(safeText('abcdef', 3)).toBe('abc');
  });

  it('R-APP-40 C-APP-20 the journal keeps the last lines only', () => {
    let lines: string[] = [];
    for (let index = 1; index <= 7; index += 1) lines = appendEntry(lines, entry(`m${index}`), { maxLines: 5, maxMessage: 2000 });
    expect(lines).toHaveLength(5);
    expect(parseLogLine(lines[0]!).message).toBe('m3');
    expect(parseLogLine(lines[4]!).message).toBe('m7');
  });

  it('R-APP-40 C-APP-19 a journal that reached its size is put aside as the older lines', () => {
    expect(rotate('abc', 10)).toEqual({ current: 'abc', older: null });
    expect(rotate('abcdefghij', 10)).toEqual({ current: '', older: 'abcdefghij' });
  });

  it('F-APP-25 C-APP-22 tailText keeps the last complete lines; a first line read from its middle is dropped', () => {
    expect(tailText('a\nb\nc\n', 2, false)).toEqual({ text: 'b\nc', lineCount: 2 });
    expect(tailText('a\nb\nc', 10, false)).toEqual({ text: 'a\nb\nc', lineCount: 3 });
    expect(tailText('half\nb\nc\r\n', 10, true)).toEqual({ text: 'b\nc', lineCount: 2 });
    expect(tailText('nofeed', 10, true)).toEqual({ text: '', lineCount: 0 });
    expect(tailText('', 10, false)).toEqual({ text: '', lineCount: 0 });
  });

  it('F-APP-25 C-APP-22 readTail shows a header, the last lines and where the log is', () => {
    expect(readTail('', 'Tracker-log.txt', false)).toBe('Last 0 lines of Tracker-log.txt (0 KB)\n\n(the log is empty)\n\n-- end of log -- file: Tracker-log.txt');
    expect(readTail('l1\nl2\n', 'Tracker-log.txt', true)).toBe(
      'Last 2 lines of Tracker-log.txt (1 KB)\nOlder lines: Tracker-log.txt.old\n\nl1\nl2\n\n-- end of log -- file: Tracker-log.txt',
    );
    const long = `${'x'.repeat(30)}\nkept\n`;
    expect(readTail(long, 'log', false, { tailBytes: 10, tailLines: 300 })).toContain('\n\nkept\n\n');
    expect(readTail('x'.repeat(40), 'log', false, { tailBytes: 10, tailLines: 300 })).toContain('(no complete line to show)');
  });

  it('F-APP-25 the entries are filtered by level, by text (message or source) and by date', () => {
    const entries = [entry('Saved', 'INFO', 'Store', '2026-03-01T10:00:00'), entry('Refused', 'WARN', 'Import', '2026-03-02T10:00:00'), entry('Boom', 'ERROR', 'Gantt', '2026-03-03T10:00:00')];
    expect(filterEntries(entries, { levels: ['WARN', 'ERROR'] }).map((e) => e.message)).toEqual(['Refused', 'Boom']);
    expect(filterEntries(entries, { text: 'gantt' }).map((e) => e.message)).toEqual(['Boom']);
    expect(filterEntries(entries, { since: '2026-03-02' }).map((e) => e.message)).toEqual(['Refused', 'Boom']);
    expect(filterEntries(entries, {})).toHaveLength(3);
  });

  it('F-APP-36 C-APP-23 a measured duration is written "PERF <label> 0.000 s"', () => {
    expect(perfMessage('Gantt.Refresh', 1250)).toBe('PERF Gantt.Refresh 1.250 s');
    expect(perfMessage('x', -5)).toBe('PERF x 0.000 s');
  });
});

describe('error report and status notes (App_Errors)', () => {
  it('F-APP-35 C-APP-26 an error of the application reads relative to its base, any other as it is', () => {
    const base = { value: -2147221504 + 3000, prefix: 'TRK' };
    expect(errorCode(base.value + 12, base)).toBe('TRK+12');
    expect(errorCode(base.value, base)).toBe(String(base.value));
    expect(errorCode(base.value + 10_000, base)).toBe(String(base.value + 10_000));
    expect(errorCode(9)).toBe('9');
    expect(errorCode('TypeError')).toBe('TypeError');
  });

  it('F-APP-35 C-APP-26 the report says where, what and the code', () => {
    const texts = { wrong: 'Something went wrong in {source}.', code: '(error {code})' };
    expect(errorReport('Gantt', 'Out of range', 'TRK+12', texts)).toBe('Something went wrong in Gantt.\n\nOut of range\n\n(error TRK+12)');
    expect(errorReport('Gantt', 'Out of range', '', texts)).toBe('Something went wrong in Gantt.\n\nOut of range');
    expect(errorReport('Gantt', 'Out of range', '0', texts)).toBe('Something went wrong in Gantt.\n\nOut of range');
  });

  it('R-APP-39 C-APP-25 a status note is one line: blanks collapsed, cut near the limit with "..." (Tst_Core)', () => {
    expect(oneLine('Saved.\r\n\r\n  Next   step.', 250)).toBe('Saved. Next step.');
    expect(oneLine('abcdefghij', 7)).toBe('abcd...');
  });

  it('R-APP-39 a sentence added stands before the note of its own gesture only (Tst_Core)', () => {
    const notes = createStatusNotes(250);
    expect(notes.note('Saved.\r\n\r\n  Next   step.')).toBe('Saved. Next step.');
    notes.forget();
    notes.add('Filter removed.');
    expect(notes.note('Saved.')).toBe('Filter removed. Saved.');
    notes.add('Filter removed.');
    expect(notes.shown()).toBe('Filter removed. Saved.');
    notes.forget();
    expect(notes.add('Another one.')).toBe('Another one.');
  });
});
