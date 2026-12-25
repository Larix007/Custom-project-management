// R-SCH-60: the items that sit on a level their type does not have here (an
// archive of another workspace brought them back, a type changed level since).
// They are NAMED, by type, never converted, moved or deleted for the user
// (port of Dom_LevelChange.OffLevelGroups / OffLevelNote). Pure: the reader is
// the context of the work rules; the sentences are templates of the texts.
import { isDeleted } from '../data/deleted';
import type { Rec } from '../model/records';
import type { LevelDef } from '../model/schema';
import { fillTemplate, isBlank } from '../util/text';
import { lineLabel, lineOf, typeLevel, typeName, typeOfItem, type WorkContext } from './model';

/** The lines named in a sentence before "..." (Dom_LevelConvert.MAX_NAMED_PARTS). */
export const MAX_NAMED_LINES = 8;

export interface OffLevelGroup {
  typeId: string;
  name: string;
  /** The level of the type now. */
  to: LevelDef;
  /** The level its items are on. */
  from: LevelDef;
  /** The lines that carry them, named by their own part of the label ("0332417130"), one per item. */
  lines: string[];
}

/**
 * R-SCH-60: one group per type, in the order met. Left out: a deleted item, one whose type is
 * blank or not in the catalogue, one a change of level kept with its past (R-SCH-58: `isKept`).
 */
export function offLevelGroups(ctx: WorkContext, items: Iterable<Rec>, isKept: (item: Rec) => boolean = () => false): OffLevelGroup[] {
  const groups = new Map<string, OffLevelGroup>();
  const parent = ctx.options.item.fields.parent;
  for (const item of items) {
    if (isDeleted(item) || (parent && !isBlank(item[parent]))) continue;
    const type = typeOfItem(ctx, item);
    const line = lineOf(ctx, item);
    const to = typeLevel(ctx, type);
    if (!type || !line || !to || to.key === line.level.key || isKept(item)) continue;
    let group = groups.get(type.id);
    if (!group) groups.set(type.id, group = { typeId: type.id, name: typeName(ctx, type), to, from: line.level, lines: [] });
    group.lines.push(lineLabel(ctx, line).split(' / ').pop() ?? '');
  }
  return [...groups.values()];
}

/** "100, 200, ..." : the first lines, then "..." (Dom_LevelConvert.PartsText). */
export function namedLines(lines: readonly string[], max = MAX_NAMED_LINES): string {
  return lines.length > max ? `${lines.slice(0, max).join(', ')}, ...` : lines.join(', ');
}

/** The sentences of the note, as templates: {count}, {type}, {from}, {to}, {where}, {level}, {lines}. */
export interface OffLevelWords {
  head: string;
  line: string;
  /** Where the items are, by the key of their level; `onLines` when the level has no sentence of its own. */
  on: Record<string, string>;
  onLines: string;
  tail: string;
}

export const OFF_LEVEL_WORDS: OffLevelWords = {
  head: 'WARNING: {count} item(s) are on a level their type does not have in this workspace (level they are on -> level of the type now):',
  line: '- {type}: {from} -> {to}, {count} item(s) on {where}',
  on: {},
  onLines: '{level} {lines}',
  tail: 'They came back as they were: none was converted, moved or deleted. To convert them, save their type again: the change of level lists them.',
};

/** R-SCH-60: what the report says; '' when no item is off its level. */
export function offLevelNote(groups: readonly OffLevelGroup[], words: OffLevelWords = OFF_LEVEL_WORDS): string {
  if (groups.length === 0) return '';
  const total = groups.reduce((sum, group) => sum + group.lines.length, 0);
  const lines = groups.map((group) => {
    const where = fillTemplate(words.on[group.from.key] ?? words.onLines, { level: group.from.label, lines: namedLines(group.lines) });
    return fillTemplate(words.line, { type: group.name, from: group.from.label, to: group.to.label, count: group.lines.length, where });
  });
  return [fillTemplate(words.head, { count: total }), ...lines, words.tail].join('\n');
}
