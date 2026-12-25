// R-SCH-118: writing the sourcing lines of a line of the project is a FULL
// REPLACEMENT (Sch_Sourcing.StageLines): the lines given are what it holds
// from now on. A line that was there keeps its id and its place and takes
// the values given; a line left out is physically erased, never marked
// deleted; a new line receives an id and comes after the others, in the order
// given. The facade of the line follows (the store rule). ONE gesture of the
// history; a line refused writes nothing.
import { isDeleted } from '../../domain/data/deleted';
import { ok, refused, type Result } from '../../domain/model/records';
import { clean } from '../../domain/util/text';
import { workRefusal } from '../../domain/work/messages';
import { lineLabel } from '../../domain/work/model';
import { contextOf, type WorkServices } from './context';
import { sourcingLines } from './sourcing-rules';

export interface SourcingReplaceOutcome { written: number; kept: number; created: number; erased: number }

export const SOURCING_COMMAND = 'work.sourcing.replace';

/**
 * `lines`: what the line of the project holds from now on. A line that carries the `id` of one
 * that was there replaces it (a field it does not name is kept, one it gives empty is erased);
 * the others are new.
 */
export function replaceSourcingLines(services: WorkServices, lineId: string, lines: readonly Record<string, unknown>[], label = 'Edit suppliers'): Result<SourcingReplaceOutcome> {
  const ctx = contextOf(services);
  const options = ctx?.options.sourcing;
  if (!ctx || !options) return refused(workRefusal('WORK_NOTHING_TO_DO'));
  const level = ctx.levels.find((candidate) => candidate.key === options.level) ?? ctx.levels[ctx.levels.length - 1]!;
  const line = ctx.reader.table(level.entity).get(lineId);
  if (!line || isDeleted(line)) return refused(workRefusal('WORK_LINE_MISSING', { level: level.label, line: line ? lineLabel(ctx, { level, id: lineId }) : lineId }));
  const before = sourcingLines(ctx.reader, options, lineId);
  const known = new Set(before.map((rec) => rec.id));
  const given = lines.map((values) => ({ values, id: known.has(clean(values.id)) ? clean(values.id) : '' }));
  const keptIds = new Set(given.map((entry) => entry.id).filter((id) => id !== ''));
  const outcome: SourcingReplaceOutcome = { written: given.length, kept: keptIds.size, created: given.length - keptIds.size, erased: before.length - keptIds.size };
  const saved = services.store.tryTx({ label, command: SOURCING_COMMAND }, (w) => {
    // Erased first: a supplier that leaves a line may come back on another one of the same role.
    for (const rec of before) if (!keptIds.has(rec.id)) w.remove(options.entity, rec.id);
    for (const { values, id } of given) {
      const typed = Object.fromEntries(Object.entries(values).filter(([key]) => key !== 'id'));
      if (id !== '') w.update(options.entity, id, { ...typed, [options.fields.line]: lineId });
      else w.insert(options.entity, { ...typed, [options.fields.line]: lineId });
    }
  });
  return saved.ok ? ok(outcome) : saved;
}
