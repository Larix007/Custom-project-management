// A line of a lower level keeps its place (R-SCH-109, R-SCH-113, R-SCH-83):
// what makes it unique among the living lines (the Tracker: one part in one
// project) stays taken by a deleted line too. A new line on that place is
// refused, and the refusal NAMES the line that holds it: "P-100 / 0332417130
// already exists", or when and by whom it was deleted and how it comes back.
// The same rule serves the form, the grid, a paste and an import.
import { deletedPhrase, isDeleted } from '../../domain/data/deleted';
import type { Rec } from '../../domain/model/records';
import type { StoreRule } from '../../domain/model/rules';
import { clean } from '../../domain/util/text';
import { workRefusal } from '../../domain/work/messages';
import type { LevelDef } from '../../domain/model/schema';
import { lineLabel, type WorkContext } from '../../domain/work/model';
import { contextOf, type WorkServices } from './context';

const same = (a: unknown, b: unknown): boolean => clean(a).toUpperCase() === clean(b).toUpperCase();

/** The line, living or deleted, that holds the place of `rec` in its level; a living one first. */
export function lineTwin(ctx: WorkContext, level: LevelDef, rec: Record<string, unknown>): Rec | undefined {
  const rules = (ctx.reader.entityDef(level.entity)?.uniques ?? []).filter((rule) => rule.scope === 'live' && rule.fields.length > 0);
  for (const rule of rules) {
    if (rule.fields.some((field) => clean(rec[field]) === '')) continue;
    const twins = ctx.reader.table(level.entity).find(rule.fields[0]!, rec[rule.fields[0]!], { includeDeleted: true })
      .filter((other) => other.id !== rec.id && rule.fields.every((field) => same(other[field], rec[field])));
    const twin = twins.find((other) => !isDeleted(other)) ?? twins[0];
    if (twin) return twin;
  }
  return undefined;
}

/** R-SCH-109, R-SCH-110: a line is created (or moved) on a free place only, a deleted line keeps its place; its texts are stored trimmed. */
export function lineRule(services: WorkServices): StoreRule {
  return {
    name: 'work.lines',
    onWrite(write) {
      if (write.gesture.asStored || isDeleted(write.after)) return;
      const ctx = contextOf(services, write.reader);
      const level = ctx?.levels.find((candidate) => candidate.entity === write.entity);
      if (!ctx || !level || !level.parent) return;
      // R-SCH-110: a text of a line is stored as it reads: trimmed, and empty when only spaces were typed.
      for (const field of write.def.fields) {
        const value = write.after[field.key];
        if ((field.kind !== 'text' && field.kind !== 'code') || field.derived || typeof value !== 'string' || value === value.trim()) continue;
        if (write.before && write.before[field.key] === value) continue;
        write.set(field.key, value.trim() === '' ? null : value.trim());
      }
      const uniques = (write.def.uniques ?? []).filter((rule) => rule.scope === 'live');
      const before = write.before;
      // An edit that leaves the place alone never trips on a twin that was already there.
      if (before && !isDeleted(before) && uniques.every((rule) => rule.fields.every((field) => same(before[field], write.after[field])))) return;
      const twin = lineTwin(ctx, level, write.after);
      if (!twin) return;
      const params = {
        level: level.label, line: lineLabel(ctx, { level, id: twin.id }), phrase: deletedPhrase(twin), variant: level.key,
        deletedOn: clean(twin._deletedOn).slice(0, 10), deletedBy: clean(twin._deletedBy),
      };
      return workRefusal(isDeleted(twin) ? 'WORK_LINE_DELETED_TWIN' : 'WORK_LINE_EXISTS', params, { id: twin.id });
    },
  };
}
