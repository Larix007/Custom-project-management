// The attribute columns of an estimate go to the records they describe,
// never to an activity nor to the rows of the folder: each value to the
// field of the level of its part (a blank one is filled, a different one
// replaced when the box says so), the description of a part only when it is
// blank, the comments of the work table to the block of the folder in the
// comments of the project. Port of the Tracker's Dom_EceInfo, Imp_EceInfo
// (plan) and Imp_EceInfoPlan (R-IMP-48, R-IMP-49, C-IMP-23).
import { clean, normalizeCode } from '../util/text';
import { normalizeLabel, type SourceCell } from './cells';
import { groupedNames } from './diff';
import { parseNumber } from './estimate';
import { hasCellValue, isNumberCell, numberOfCell, valueOf, type EstimateContent } from './estimate-content';
import { folderKey } from './estimate-entries';
import { attributeTarget, type AttributeSetup, type AttributeTarget } from './estimate-seed';
import type { EstimateResult } from './estimate-report';
import type { Say } from './report';

export type ValueReading = { kind: 'none' } | { kind: 'notNumber' } | { kind: 'ok'; value: string | number };

/** R-IMP-48: the value of a cell for its field: a number for a quantity, a clean text otherwise. */
export function readValue(raw: SourceCell, target: AttributeTarget): ValueReading {
  if (!hasCellValue(raw)) return { kind: 'none' };
  if (target.number) {
    if (isNumberCell(raw)) return { kind: 'ok', value: numberOfCell(raw) };
    const number = typeof raw === 'boolean' ? null : parseNumber(raw);
    return number === null ? { kind: 'notNumber' } : { kind: 'ok', value: number };
  }
  const text = clean(raw);
  return text === '' ? { kind: 'none' } : { kind: 'ok', value: text };
}

export type ValueAction = 'fill' | 'same' | 'differs';
const blank = (value: unknown): boolean => value === null || value === undefined || (typeof value === 'string' && value.trim() === '');

/** R-IMP-48: a blank value is filled; two numbers within 1e-7, or two texts spaces and case aside, are the same. */
export function valueAction(current: unknown, fileValue: unknown, target: AttributeTarget): ValueAction {
  if (blank(current)) return 'fill';
  if (target.number) {
    const a = parseNumber(current);
    const b = parseNumber(fileValue);
    if (a !== null && b !== null) return Math.abs(a - b) < 0.0000001 ? 'same' : 'differs';
  }
  return normalizeLabel(clean(current)) === normalizeLabel(clean(fileValue)) ? 'same' : 'differs';
}

const breaks = (text: string): string => text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
const oneLine = (text: string): string => breaks(text).replace(/[\n\t]/g, ' ').replace(/ {2,}/g, ' ').trim();

/** "'text'", cut at 40 characters. */
export function quotedText(value: unknown, max = 40): string {
  const text = oneLine(clean(value));
  return `'${text.length > max ? `${text.slice(0, max)}...` : text}'`;
}

/** "<label or 'Row N'>: <comment on one line>". */
export const commentLine = (label: string, comment: string, row: number, say: Say): string => `${oneLine(label) || say('EST_ROW_NUMBER', { row })}: ${oneLine(comment)}`;
export const blockHead = (folder: string): string => `[${folder.trim()}]`;

interface Block { head: string; body: string; notes: string }

function trimBlankLines(text: string): string {
  const lines = text.split('\n');
  let first = 0;
  let last = lines.length - 1;
  while (first <= last && lines[first]!.trim() === '') first += 1;
  while (last >= first && lines[last]!.trim() === '') last -= 1;
  return lines.slice(first, last + 1).map((line) => line.replace(/\s+$/, '')).join('\n');
}

function headName(line: string): string {
  const trimmed = line.trim();
  if (trimmed.length < 3 || !trimmed.startsWith('[') || !trimmed.endsWith(']') || trimmed.includes(':')) return '';
  return trimmed.slice(1, -1).trim();
}

/** The blocks of a text of comments: a "[folder]" line opens one; its body ends at the first blank line after text, what follows are notes kept after it. */
function parseBlocks(existing: string): { blocks: Block[]; preamble: string } {
  const blocks: Block[] = [];
  let preamble = '';
  let body: string[] = [];
  let notes: string[] = [];
  let head = '';
  let hasBlock = false;
  let bodyHasText = false;
  let inNotes = false;
  const close = (): void => {
    if (hasBlock) blocks.push({ head, body: trimBlankLines(body.join('\n')), notes: trimBlankLines(notes.join('\n')) });
    else preamble = trimBlankLines(body.join('\n'));
  };
  for (const line of breaks(existing).split('\n')) {
    const name = headName(line);
    if (name !== '') {
      close();
      head = name; hasBlock = true; body = []; notes = []; bodyHasText = false; inNotes = false;
    } else if (inNotes) notes.push(line);
    else if (hasBlock && bodyHasText && line.trim() === '') inNotes = true;
    else {
      body.push(line);
      if (line.trim() !== '') bodyHasText = true;
    }
  }
  close();
  return { blocks, preamble };
}

/** The body of the block of a folder; '' when the text has none. */
export const blockOf = (existing: string, folder: string): string => parseBlocks(existing).blocks.find((block) => folderKey(block.head) === folderKey(folder))?.body ?? '';

/** R-IMP-49: the comments once the block of the folder is replaced by `lines` (removed when there is none); the other blocks, the notes and the preamble stay. */
export function mergeComments(existing: string, oldFolder: string, newFolder: string, lines: readonly string[]): string {
  const { blocks, preamble } = parseBlocks(existing);
  const body = lines.join('\n');
  const pieces: string[] = preamble === '' ? [] : [preamble];
  let placed = false;
  for (const block of blocks) {
    const key = folderKey(block.head);
    if (key === folderKey(oldFolder) || key === folderKey(newFolder)) {
      if (!placed && body !== '') pieces.push(`${blockHead(newFolder)}\n${body}`);
      placed = true;
    } else pieces.push(block.body === '' ? blockHead(block.head) : `${blockHead(block.head)}\n${block.body}`);
    if (block.notes !== '') pieces.push(block.notes);
  }
  if (!placed && body !== '') pieces.push(`${blockHead(newFolder)}\n${body}`);
  return pieces.join('\n\n');
}

/** The block of a folder under the name of another; the text as it is when there is none. */
export function renameBlock(existing: string, oldFolder: string, newFolder: string): string {
  const body = blockOf(existing, oldFolder);
  return body === '' ? existing : mergeComments(existing, oldFolder, newFolder, body.split('\n'));
}

export type CommentsAction = 'same' | 'fill' | 'remove' | 'differs';
export const commentsAction = (oldBody: string, newBody: string): CommentsAction =>
  (breaks(oldBody) === breaks(newBody) ? 'same' : oldBody === '' ? 'fill' : newBody === '' ? 'remove' : 'differs');

/** A text cut at the length a field holds. */
export function capText(text: string, max: number, mark: string): { text: string; cut: boolean } {
  return text.length > max ? { text: text.slice(0, max - mark.length) + mark, cut: true } : { text, cut: false };
}

/** "3 row(s)" or "3 row(s), 2 information change(s)": the counter of a box. */
export const optionCount = (rows: number, values: number, say: Say): string => (values > 0 ? say('EST_OPTION_COUNT_INFO', { rows, values }) : say('EST_OPTION_COUNT', { rows }));

// ───────────── The plan (R-IMP-48, R-IMP-49) ─────────────

export interface InfoRecord { id: string; values: Record<string, unknown> }

/** The workspace as the attribute values see it. */
export interface InfoWorld {
  project: string;
  /** The entity of the levels: its values are replaced when the box says so; any other entity is only filled. */
  levelEntity: string;
  /** The living active level of a part (normalized number), the first when it has two. */
  level(part: string): InfoRecord | undefined;
  /** The living record of another entity for a part. */
  record(entity: string, part: string): InfoRecord | undefined;
  hasField(entity: string, field: string): boolean;
  fieldLabel(entity: string, field: string): string;
  /** The comments of the project: where they are and what they hold; undefined when the workspace has no such field. */
  comments?: { projectId: string; entity: string; field: string; existing: string };
  /** The longest text a field holds, and what marks a cut. */
  maxText: number;
  cutMark: string;
}

interface PlannedValue { entity: string; id: string; field: string; label: string; part: string; title: string; current: unknown; file: string | number; action: ValueAction; fillOnly: boolean }
export interface InfoWrite { entity: string; id: string; field: string; value: unknown }

export interface InfoInput {
  content: EstimateContent;
  attributes: AttributeSetup;
  world: InfoWorld;
  targetFolder: string;
  isUpdate: boolean;
  isPartRefused(part: string): boolean;
  say: Say;
}

export class InfoPlan {
  /** The boxes of the import screen were shown. */
  optionsShown = false;
  private readonly values: PlannedValue[] = [];
  private readonly warnings: string[] = [];
  private readonly notNumbers: Array<[string, string]> = [];
  private readonly twice: Array<[string, string]> = [];
  private readonly missing: string[] = [];
  private comments?: { merged: string; action: CommentsAction; lines: number; kept: string };
  private readonly say: Say;
  private readonly world: InfoWorld;
  private readonly content: EstimateContent;

  constructor(input: InfoInput) {
    this.say = input.say;
    this.world = input.world;
    this.content = input.content;
    this.planValues(input);
    this.planComments(input);
  }

  private noteMissing(entity: string, field: string): void {
    const name = `${entity}.${field}`;
    if (!this.missing.includes(name)) this.missing.push(name);
  }

  private planValues(input: InfoInput): void {
    const { content, world, attributes } = input;
    if (content.infoColumns.length === 0) return;
    const seen = new Map<string, string | number>();
    const noLevel: string[] = [];
    for (const row of content.partRows) {
      const holdsInfo = content.infoColumns.some((column) => hasCellValue(valueOf(row, column.index)));
      // A part refused by the plan is already told.
      if (!holdsInfo || input.isPartRefused(row.label)) continue;
      const key = normalizeCode(row.label);
      const level = world.level(key);
      if (!level) { if (!noLevel.some((part) => part.toLowerCase() === row.label.toLowerCase())) noLevel.push(row.label); continue; }
      for (const column of content.infoColumns) {
        const target = attributeTarget(column.type, attributes);
        if (!target) continue;
        const raw = valueOf(row, column.index);
        const reading = readValue(raw, target);
        if (reading.kind === 'none') continue;
        if (reading.kind === 'notNumber') { this.notNumbers.push([row.label, `${column.type} ${quotedText(raw)}`]); continue; }
        const record = target.entity === world.levelEntity ? level : world.record(target.entity, key);
        if (!record) continue;
        if (!world.hasField(target.entity, target.field)) { this.noteMissing(target.entity, target.field); continue; }
        // A part listed twice in the file: its first value is kept.
        const cell = `${target.entity}|${record.id}|${target.field}`;
        if (seen.has(cell)) {
          if (valueAction(seen.get(cell), reading.value, target) === 'differs') this.twice.push([row.label, column.type]);
          continue;
        }
        seen.set(cell, reading.value);
        const current = record.values[target.field];
        const action = valueAction(current, reading.value, target);
        if (action === 'same') continue;
        this.values.push({
          entity: target.entity, id: record.id, field: target.field, label: world.fieldLabel(target.entity, target.field), part: row.label, title: column.type,
          current, file: reading.value, action, fillOnly: target.entity !== world.levelEntity,
        });
      }
    }
    if (noLevel.length > 0) this.warnings.push(this.say('EST_INFO_NO_LEVEL', { project: world.project, count: noLevel.length, parts: noLevel.join(', ') }));
  }

  /** The comments of the work table: the block of the folder in the comments of the project. */
  private planComments(input: InfoInput): void {
    const { content, world, targetFolder, isUpdate } = input;
    const place = world.comments;
    if (!place) return;
    const cap = (text: string): string => capText(text, world.maxText, world.cutMark).text;
    const existing = place.existing;
    // A file without the comments column leaves the comments as they are; an update still gives the block the name of the new file.
    if (!content.hasWorkComments) {
      if (!isUpdate) return;
      const renamed = renameBlock(existing, targetFolder, content.fileName);
      if (renamed !== existing) this.comments = { merged: renamed, action: 'same', lines: 0, kept: '' };
      return;
    }
    const lines = content.workComments.map((item) => commentLine(item.label, item.comment, item.row, this.say));
    const oldBody = blockOf(existing, targetFolder) || blockOf(existing, content.fileName);
    const action = commentsAction(oldBody, lines.join('\n'));
    let merged: string;
    if (action === 'same') {
      if (!isUpdate) return;
      merged = renameBlock(existing, targetFolder, content.fileName);
    } else merged = mergeComments(existing, targetFolder, content.fileName, lines);
    // Compared as it would be stored: a text already cut is not offered again at each import.
    if (cap(merged) === existing) return;
    let kept = '';
    if (isUpdate) {
      kept = renameBlock(existing, targetFolder, content.fileName);
      if (kept === existing) kept = '';
    }
    this.comments = { merged, action, lines: lines.length, kept };
  }

  private count(action: ValueAction, replaceableOnly: boolean): number {
    return this.values.filter((value) => value.action === action && (!replaceableOnly || !value.fillOnly)).length;
  }
  private commentsCount(action: CommentsAction): number { return this.comments?.action === action ? 1 : 0; }
  addCount(): number { return this.count('fill', false) + this.commentsCount('fill'); }
  replaceCount(): number { return this.count('differs', true) + this.commentsCount('differs'); }
  removeCount(): number { return this.commentsCount('remove'); }

  private commentsLabel(): string { return this.say('EST_COMMENTS_LABEL', { project: this.world.project, block: blockHead(this.content.fileName) }); }
  private commentsVerb(): string {
    const action = this.comments?.action;
    return this.say(action === 'fill' ? 'EST_COMMENTS_WRITTEN' : action === 'differs' ? 'EST_COMMENTS_REPLACED' : action === 'remove' ? 'EST_COMMENTS_REMOVED' : 'EST_COMMENTS_UPDATED');
  }

  /** One line per value Replace would change, and the block Replace or Remove would change. */
  describeChanges(): string[] {
    const lines = this.values.filter((value) => value.action === 'differs' && !value.fillOnly).map((value) => this.say('EST_CHANGE_REPLACE', {
      text: this.say('EST_INFO_CHANGE', { project: this.world.project, part: value.part, field: value.label, before: quotedText(value.current), after: quotedText(value.file) }),
    }));
    if (this.comments?.action === 'differs') lines.push(this.say('EST_CHANGE_REPLACE', { text: this.commentsLabel() }));
    if (this.comments?.action === 'remove') lines.push(this.say('EST_CHANGE_REMOVE', { text: this.commentsLabel() }));
    return lines;
  }

  /** One line for the summary of the import screen; '' when the attribute values change nothing. */
  summaryLine(): string {
    if (this.values.length === 0 && !this.comments) return '';
    const differing = this.count('differs', false) - this.count('differs', true);
    let line = this.say('EST_INFO_SUMMARY', { fill: this.count('fill', false), differ: this.count('differs', true) });
    if (differing > 0) line += `, ${this.say('EST_INFO_SUMMARY_PARTS', { count: differing })}`;
    if (this.comments) line += `; ${this.commentsLabel()}: ${this.commentsVerb()}`;
    return line;
  }

  private keptReason(box: string): string { return this.optionsShown ? this.say('EST_BOX_UNCHECKED', { box: this.say(box) }) : this.say('EST_FIRST_IMPORT_KEPT'); }

  /** What the boxes let the attribute values write; the result receives their section and their warnings. */
  stage(addRows: boolean, replaceRows: boolean, removeRows: boolean, result: EstimateResult): InfoWrite[] {
    const { say } = this;
    const writes: InfoWrite[] = [];
    const byField = new Map<string, number>();
    const levels = new Set<string>();
    const kept: Array<[string, string]> = [];
    const differ: Array<[string, string]> = [];
    let notAdded = 0;
    let filledOnly = 0;
    for (const value of this.values) {
      let write = false;
      if (value.action === 'fill') { if (addRows) write = true; else notAdded += 1; }
      else if (value.fillOnly) differ.push([value.part, say('EST_INFO_DIFFER_PAIR', { current: quotedText(value.current), file: quotedText(value.file) })]);
      else if (replaceRows) write = true;
      else kept.push([value.part, say('EST_INFO_KEPT_PAIR', { field: value.label, current: quotedText(value.current), file: quotedText(value.file) })]);
      if (!write) continue;
      writes.push({ entity: value.entity, id: value.id, field: value.field, value: value.file });
      if (value.fillOnly) filledOnly += 1;
      else { levels.add(value.id); byField.set(value.label, (byField.get(value.label) ?? 0) + 1); }
    }
    const commentsText = this.stageComments(addRows, replaceRows, removeRows, result, writes);
    const { content } = this;
    if (content.infoColumns.length > 0 || content.unknownInfo.length > 0 || commentsText !== '') {
      const perField = [...byField].map(([label, count]) => `${label} ${count}`).join(', ');
      const lines = [say('EST_INFO_HEAD'), `${say('EST_INFO_LEVELS', { count: levels.size })}${perField === '' ? '' : ` -- ${perField}`}`, say('EST_INFO_FILLED', { count: filledOnly })];
      if (notAdded > 0) lines.push(say('EST_INFO_NOT_ADDED', { count: notAdded }));
      if (kept.length > 0) lines.push(say('EST_INFO_KEPT', { reason: this.keptReason('EST_NAME_REPLACE'), count: kept.length }));
      if (differ.length > 0) lines.push(say('EST_INFO_DIFFER', { count: differ.length }));
      if (commentsText !== '') lines.push(say('EST_INFO_COMMENTS', { text: commentsText }));
      if (content.unknownInfo.length > 0) lines.push(say('EST_INFO_IGNORED', { names: content.unknownInfo.join(', ') }));
      result.informationLines = lines;
    }
    const warn = (lead: string, pairs: Array<[string, string]>, params: Record<string, unknown> = {}): void => {
      if (pairs.length > 0) result.addWarning(say('EST_LIST', { lead: say(lead, params), count: pairs.length, names: groupedNames(pairs) }));
    };
    warn('EST_INFO_WARN_DIFFER', differ);
    warn('EST_INFO_WARN_KEPT', kept, { reason: this.keptReason('EST_NAME_REPLACE') });
    warn('EST_INFO_WARN_NOT_NUMBER', this.notNumbers);
    warn('EST_INFO_WARN_TWICE', this.twice);
    if (this.missing.length > 0) result.addWarning(say('EST_INFO_WARN_MISSING', { names: this.missing.join(', ') }));
    for (const warning of this.warnings) result.addWarning(warning);
    return writes;
  }

  private stageComments(addRows: boolean, replaceRows: boolean, removeRows: boolean, result: EstimateResult, writes: InfoWrite[]): string {
    const planned = this.comments;
    const place = this.world.comments;
    if (!planned || !place) return '';
    const head = blockHead(this.content.fileName);
    const [allowed, box] = planned.action === 'fill' ? [addRows, 'EST_NAME_ADD'] : planned.action === 'differs' ? [replaceRows, 'EST_NAME_REPLACE']
      : planned.action === 'remove' ? [removeRows, 'EST_NAME_REMOVE'] : [true, ''];
    const write = (text: string): boolean => {
      const capped = capText(text, this.world.maxText, this.world.cutMark);
      writes.push({ entity: place.entity, id: place.projectId, field: place.field, value: capped.text });
      return capped.cut;
    };
    if (!allowed) {
      let text = this.say('EST_COMMENTS_LEFT', { block: head, reason: this.keptReason(box) });
      // An update: the lines kept take the name of the new file.
      if (planned.kept !== '') { write(planned.kept); text += this.say('EST_COMMENTS_RENAMED'); }
      result.addWarning(this.say('EST_COMMENTS_LEFT_WARNING', { label: this.commentsLabel(), reason: this.keptReason(box) }));
      return text;
    }
    if (write(planned.merged)) result.addWarning(this.say('EST_COMMENTS_CUT', { project: this.world.project, max: this.world.maxText }));
    const text = `${head} ${this.commentsVerb()}`;
    return planned.lines > 0 && planned.action !== 'remove' ? `${text}, ${this.say('EST_COMMENTS_LINES', { count: planned.lines })}` : text;
  }
}
