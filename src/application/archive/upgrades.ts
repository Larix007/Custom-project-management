// What a file written under an older version does not carry, given to its rows before they are written: a value
// taken from another column (the Forecasted Total Cost of schema < 17), a duration that keeps a start typed by hand
// (the Start Date of schema < 19). The same for a project archive and for the workbook of the former application.
// R-IMP-88, R-IMP-94, R-DAT-48
import { diffDays, type IsoDate } from '../../domain/util/dates';
import { say, type ArchiveContext, type ArchiveServices } from './context';
import type { ReadTable } from './reading';

/** Completes the rows read, in place; returns what the user is told. */
export function applyUpgrades(services: ArchiveServices, context: ArchiveContext, tables: readonly ReadTable[], schema: number): string[] {
  const notes: string[] = [];
  for (const upgrade of context.options.upgrades) {
    const table = schema < upgrade.below ? tables.find((item) => item.def.key === upgrade.entity) : undefined;
    if (!table) continue;
    let count = 0;
    for (const row of table.rows) {
      if (row.rec[upgrade.field] !== undefined && row.rec[upgrade.field] !== null) continue;
      const from = row.rec[upgrade.from];
      (row.rec as Record<string, unknown>)[upgrade.field] = typeof from === 'number' && from >= (upgrade.floor ?? from) ? from : (upgrade.floor ?? from);
      count += 1;
    }
    const label = (key: string): string => table.def.fields.find((field) => field.key === key)?.label ?? key;
    if (count > 0) notes.push(say(services.i18n, 'archive.note.upgraded', { count, table: table.name, field: label(upgrade.field), from: label(upgrade.from) }));
  }
  // R-IMP-88, R-DAT-48: the starts typed under an older version are kept, translated into the duration that gives them.
  for (const span of context.options.spans) {
    const table = schema < span.below ? tables.find((item) => item.def.key === span.entity) : undefined;
    if (!table) continue;
    const field = (key: string) => table.def.fields.find((candidate) => candidate.key === key);
    const fallbackOf = (id: unknown): unknown => {
      const entity = span.fallback ? field(span.fallback.via)?.ref : undefined;
      if (!entity || typeof id !== 'string') return null;
      const record = services.store.table(entity).get(id) ?? tables.find((item) => item.def.key === entity)?.rows.find((row) => row.rec.id === id)?.rec;
      return record?.[span.fallback!.field] ?? null;
    };
    const counts = { set: 0, kept: 0 };
    for (const row of table.rows) {
      const rec = row.rec as Record<string, unknown>;
      const [start, end, own] = [rec[span.start], rec[span.end], rec[span.field]];
      const statusList = span.closed ? field(span.closed.field)?.list : undefined;
      if (span.closed && statusList && services.lists.hasRole(statusList, String(rec[span.closed.field] ?? ''), span.closed.role)) continue;
      if (typeof start !== 'string' || typeof end !== 'string' || start === '' || end === '') continue;
      const gap = diffDays(start as IsoDate, end as IsoDate);
      const current = typeof own === 'number' ? own : span.fallback ? fallbackOf(rec[span.fallback.via]) : null;
      if ((typeof current === 'number' ? current : 0) === gap) continue;
      if (typeof own === 'number') { counts.kept += 1; continue; }
      if (gap < 0 || gap > (span.max ?? 36500)) continue;
      rec[span.field] = gap;
      counts.set += 1;
    }
    const labels = { table: table.name, field: field(span.field)?.label ?? span.field, start: field(span.start)?.label ?? span.start, end: field(span.end)?.label ?? span.end };
    if (counts.set > 0) notes.push(say(services.i18n, 'archive.note.span', { count: counts.set, ...labels }));
    if (counts.kept > 0) notes.push(say(services.i18n, 'archive.note.spanKept', { count: counts.kept, ...labels }));
  }
  return notes;
}
