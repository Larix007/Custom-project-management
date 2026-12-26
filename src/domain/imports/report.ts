// What an import says when it is done: counts by record and by field, the
// values replaced or cleared, errors and warnings, the warnings of many rows
// grouped on one line. Port of the Tracker's Imp_WatsResult, the wording
// coming from a table a pack may replace (F-IMP-03, F-IMP-12).
import { fillTemplate } from '../util/text';
import { bulletList, quotedList, sourceLocationOfRows, type FillOutcome } from './diff';

/** The sentences of the engine, in English; a profile replaces any of them by its code. */
export const ENGINE_MESSAGES: Readonly<Record<string, string>> = {
  ROW_REQUIRED: '{column} is required.',
  CODE_IGNORED: '{column} ignored: {reason}.',
  DATE_REFUSED: '{column} refused: only a real Excel date or the text yyyy-mm-dd is read the same way on every machine. Not written.',
  QUANTITY_REFUSED: '{column} refused: only a whole number with no separator is read the same way on every machine. Not written.',
  ENTRY_REFUSED: '{column} refused: {problem} Not written.',
  VALUES_LEAD: ' Values: ',
  DELETED: "{field} '{key}' belongs to a {kind} {phrase}: restore it (Restore Deleted) before importing it again.",
  DELETED_WORD: 'deleted', DELETED_ON: ' on {day}', DELETED_BY: ' by {user}',
  UNKNOWN_RECORD: "{label} does not exist and this import does not create it.",
  MANY_RECORDS: '{label} names {count} records: write its code.',
  NAMED_NONE: "'{value}' names no {kind} of the file nor of the workspace.",
  NAMED_MANY: "'{value}' names {count} records ({kind}).",
  NAMED_LOOP: "{label} and {other} stand under each other in the file: the first one is left at the top.",
  LINK_REFUSED: '{location}: {label} -- {field} was not written: {problem}',
  LINK_MISSING: 'one of the records it names was not created.',
  KEPT_EARLIER: "{label} -- {field} '{value}' from an earlier row of the file is kept.",
  KEPT_EARLIER_LEAD: ' Other values in the file, not applied: ',
  NEW_HAS_EARLIER: "{label} already has {field} '{value}' from an earlier row.",
  NEW_HAS_EARLIER_LEAD: ' Other values in the file, not written: ',
  NOT_REPLACED: "{location}: {label} already has {field} '{current}'. File value '{value}' was not written.",
  LIST_UNKNOWN: "{column} '{value}' is not in the list of the field.",
  LIST_UNKNOWN_LEAD: ' Not written on: ',
  LIST_FALLBACK: "{column} '{value}' is not in the list of the field. {label} gets '{resolved}'.",
  LIST_KEEPS: "{column} '{value}' is not in the list of the field. {label} keeps '{current}'.",
  NEW_NEED_DIFFERENT: "{kind} '{key}' already has value '{value}'.",
  LOOKUP_MISSING: "{label} ignored: '{code}' is not in the catalogue of this workspace.",
  PERSON_NONE: "{column} '{value}' matches no one.",
  PERSON_MANY: "{column} '{value}' matches {count} persons.",
  PERSON_LEAD: ' Not assigned on: ',
  HELD_GAP: '{key} (held: {held}; file: {value})',
  HELD_NONE: 'none',
  STORE_REFUSED: '{label} is not valid ({problem}): the import does not change it.',
  CREATE_REFUSED: '{label} was not created: {problem}',
  DEPENDS: '{label} was not written: {parent} was not created.',
  NOT_CREATED: '{label}',
  REPORT_SOURCE: 'Source: {source}',
  REPORT_OPTIONS: 'Options: {options}',
  REPORT_ROWS_READ: 'Rows read: {n}',
  REPORT_ROWS_ELIGIBLE: 'Rows eligible: {n}',
  REPORT_TARGET: '{plural} created: {created} -- existing completed: {completed}, unchanged: {unchanged}',
  REPORT_TOTALS: 'Errors: {errors} -- warnings: {warnings}',
  REPORT_FIELDS: 'Fields:',
  REPORT_MISSING: 'Columns not in the file (their fields were left as they were): {columns}',
  REPORT_CHANGES: 'Values replaced or cleared ({n}):',
  REPORT_NOT_CREATED: 'Not created -- Create was unchecked ({n}):',
  REPORT_ERRORS: 'Errors ({n}):',
  REPORT_WARNINGS: 'Warnings ({n}):',
  STATUS_OK: 'Import succeeded.',
  STATUS_REJECTIONS: 'Import completed with rejections: {errors} error(s), {refused} value(s) refused. The log below names each one with its row.',
  TITLE_OK: 'Import Completed',
  TITLE_REJECTIONS: 'Import Completed with Rejections',
  COUNT_WRITTEN: 'written', COUNT_SAME: 'same', COUNT_REPLACED: 'replaced', COUNT_CLEARED: 'cleared',
  COUNT_DIFFERENT: 'different, not written', COUNT_REFUSED: 'refused',
  LINE_REPLACED: 'Replaced: {change}', LINE_CLEARED: 'Cleared: {change}',
  CHOICE_CREATE: 'Create', CHOICE_FILL: 'Fill', CHOICE_REPLACE: 'Replace', CHOICE_CLEAR: 'Clear', CHOICE_NONE: 'none',
  NO_HEADERS: 'No sheet of the file carries the headers this import reads. Missing: {columns}.',
  NO_ROWS: 'The file has no row under its headers.',
};

/** Says a sentence of the engine: the wording of the profile when it has one. */
export type Say = (code: string, params?: Record<string, unknown>) => string;

export function sayWith(messages: Readonly<Record<string, string>> = {}, fallback: Say = (code, params) => fillTemplate(ENGINE_MESSAGES[code] ?? code, params)): Say {
  return (code, params) => (messages[code] !== undefined ? fillTemplate(messages[code]!, params) : fallback(code, params));
}

interface WarningGroup {
  book: string;
  sheet: string;
  head: string;
  lead: string;
  rows: number[];
  values: string[];
}

type FieldCounter = 'written' | 'same' | 'different' | 'refused' | 'replaced' | 'cleared';
const COUNTERS: readonly [FieldCounter, string][] = [
  ['written', 'COUNT_WRITTEN'], ['same', 'COUNT_SAME'], ['replaced', 'COUNT_REPLACED'], ['cleared', 'COUNT_CLEARED'],
  ['different', 'COUNT_DIFFERENT'], ['refused', 'COUNT_REFUSED'],
];

export interface TargetCount { label: string; summary?: string; created: number; completed: number; unchanged: number }

/** The log of one import. */
export class ImportResult {
  source = '';
  options = '';
  rowsRead = 0;
  rowsEligible = 0;
  note = '';
  readonly targets = new Map<string, TargetCount>();
  readonly errors: string[] = [];
  readonly notCreated: string[] = [];
  readonly changeLines: string[] = [];
  readonly missingColumns: string[] = [];
  private readonly warnings: (string | WarningGroup)[] = [];
  private readonly groups = new Map<string, WarningGroup>();
  private readonly fieldOrder: string[] = [];
  private readonly counters = new Map<string, Partial<Record<FieldCounter, number>>>();
  refusedCount = 0;

  constructor(readonly say: Say = sayWith()) {}

  addError(message: string): void { if (message.trim() !== '') this.errors.push(message.trim()); }
  addWarning(message: string): void { if (message.trim() !== '') this.warnings.push(message.trim()); }
  addNotCreated(message: string): void { if (message.trim() !== '') this.notCreated.push(message.trim()); }
  addMissingColumn(name: string): void { if (name.trim() !== '') this.missingColumns.push(name.trim()); }

  /** F-IMP-03: the rows that share a finding are one warning: their ranges, the head, then the distinct values. */
  addGroupedWarning(groupKey: string, at: { book: string; sheet: string; row: number }, head: string, lead = '', value = ''): void {
    const fullKey = `${at.book}|${at.sheet}|${groupKey}`.toLowerCase();
    let group = this.groups.get(fullKey);
    if (!group) {
      group = { book: at.book, sheet: at.sheet, head: head.trim(), lead, rows: [], values: [] };
      this.groups.set(fullKey, group);
      this.warnings.push(group);
    }
    if (group.rows[group.rows.length - 1] !== at.row) group.rows.push(at.row);
    const text = value.trim();
    if (text !== '' && !group.values.some((known) => known.toLowerCase() === text.toLowerCase())) group.values.push(text);
  }

  private count(field: string, counter: FieldCounter): void {
    if (!this.fieldOrder.includes(field)) this.fieldOrder.push(field);
    const counts = this.counters.get(field) ?? {};
    counts[counter] = (counts[counter] ?? 0) + 1;
    this.counters.set(field, counts);
  }

  recordFill(field: string, outcome: FillOutcome): void {
    if (outcome === 'write') this.count(field, 'written');
    else if (outcome === 'same') this.count(field, 'same');
    else if (outcome === 'different') this.count(field, 'different');
  }

  recordRefusal(field: string): void {
    this.count(field, 'refused');
    this.refusedCount += 1;
  }

  recordChange(kind: 'fill' | 'replace' | 'clear', field: string, description: string): void {
    if (kind === 'fill') return this.count(field, 'written');
    this.count(field, kind === 'replace' ? 'replaced' : 'cleared');
    this.changeLines.push(this.say(kind === 'replace' ? 'LINE_REPLACED' : 'LINE_CLEARED', { change: description }));
  }

  counted(field: string, counter: FieldCounter): number { return this.counters.get(field)?.[counter] ?? 0; }
  target(key: string, label: string, summary?: string): TargetCount {
    let count = this.targets.get(key);
    if (!count) { count = { label, summary, created: 0, completed: 0, unchanged: 0 }; this.targets.set(key, count); }
    return count;
  }

  get errorCount(): number { return this.errors.length; }
  get warningCount(): number { return this.warnings.length; }
  get hasRejections(): boolean { return this.errors.length > 0 || this.refusedCount > 0; }

  warningLines(): string[] {
    return this.warnings.map((item) => {
      if (typeof item === 'string') return item;
      const line = `${sourceLocationOfRows(item.book, item.sheet, item.rows)}: ${item.head}`;
      return item.values.length > 0 ? `${line}${item.lead}${quotedList(item.values, 5)}.` : line;
    });
  }

  /** F-IMP-03: one line that says how the import went. */
  statusLine(): string {
    return this.hasRejections ? this.say('STATUS_REJECTIONS', { errors: this.errors.length, refused: this.refusedCount }) : this.say('STATUS_OK');
  }

  title(): string { return this.say(this.hasRejections ? 'TITLE_REJECTIONS' : 'TITLE_OK'); }

  fieldLines(): string[] {
    return this.fieldOrder.map((field) => {
      const counts = this.counters.get(field) ?? {};
      const parts = COUNTERS.filter(([counter]) => counts[counter] !== undefined).map(([counter, code]) => `${counts[counter]} ${this.say(code)}`);
      return `- ${field}: ${parts.join(', ')}`;
    });
  }

  /** F-IMP-03: the report, section by section; a section with nothing in it is left out. */
  buildReport(): string {
    const say = this.say;
    const head: string[] = [];
    if (this.source !== '') head.push(say('REPORT_SOURCE', { source: this.source }));
    if (this.options !== '') head.push(say('REPORT_OPTIONS', { options: this.options }));
    const counts = [say('REPORT_ROWS_READ', { n: this.rowsRead }), say('REPORT_ROWS_ELIGIBLE', { n: this.rowsEligible })];
    for (const target of this.targets.values()) {
      const params = { plural: target.label, created: target.created, completed: target.completed, unchanged: target.unchanged, updated: target.completed };
      counts.push(target.summary !== undefined ? fillTemplate(target.summary, params) : say('REPORT_TARGET', params));
    }
    counts.push(say('REPORT_TOTALS', { errors: this.errors.length, warnings: this.warnings.length }));
    const sections: string[] = [[...head, '', ...counts].join('\n')];
    if (this.note !== '') sections.push(this.note);
    if (this.fieldOrder.length > 0) sections.push(`${say('REPORT_FIELDS')}\n${this.fieldLines().join('\n')}`);
    if (this.missingColumns.length > 0) sections.push(say('REPORT_MISSING', { columns: this.missingColumns.join(', ') }));
    const listed = (code: string, lines: readonly string[]): void => {
      if (lines.length > 0) sections.push(`${say(code, { n: lines.length })}\n${bulletList(lines)}`);
    };
    listed('REPORT_CHANGES', this.changeLines);
    listed('REPORT_NOT_CREATED', this.notCreated);
    listed('REPORT_ERRORS', this.errors);
    listed('REPORT_WARNINGS', this.warningLines());
    return sections.join('\n\n');
  }
}
