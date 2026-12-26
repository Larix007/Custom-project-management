// What a file written under an older version does not carry, given to its rows before they are written: a value
// taken from another column (the Forecasted Total Cost of schema < 17), a duration that keeps a start typed by hand
// (the Start Date of schema < 19). The same for a project archive and for the workbook of the former application.
// R-IMP-88, R-IMP-94, R-DAT-48
import type { SpanUpgradeDef } from '../../domain/archive/options';
import type { Rec } from '../../domain/model/records';
import { recordTitle } from '../../domain/records';
import { convertRow, type ConversionSettings } from '../../domain/work/dates';
import { say, type ArchiveContext, type ArchiveServices } from './context';
import { readerOver, type ReadTable } from './reading';

/** What the translation may do, as the original delivers it (C-SCH-14): no end is added, a duration typed is never replaced. */
const TRANSLATION: ConversionSettings = { createsEnds: false, replacesLeads: false };
/** The starts that could not be kept are named up to this number, then counted (Dat_Steps.MAX_NAMED). */
const MAX_NAMED = 15;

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
  // R-IMP-88, R-DAT-48, R-SCH-30: the starts typed under an older version are kept, translated into the duration that gives them.
  for (const span of context.options.spans) {
    const table = schema < span.below ? tables.find((item) => item.def.key === span.entity) : undefined;
    if (table) notes.push(...translateStarts(services, tables, table, span));
  }
  return notes;
}

/** R-SCH-30 (Dat_StartDates.TranslateRow, Dom_StartDate.ConversionNotice): each start of the rows still open is judged; the notes count every outcome and name the starts that could not be kept. */
function translateStarts(services: ArchiveServices, tables: readonly ReadTable[], table: ReadTable, span: SpanUpgradeDef): string[] {
  const reader = readerOver(services.store, { tables: [...tables], ignored: [] });
  const field = (key: string) => table.def.fields.find((candidate) => candidate.key === key);
  const fallbackOf = (id: unknown): unknown => {
    const entity = span.fallback ? field(span.fallback.via)?.ref : undefined;
    return entity && typeof id === 'string' ? reader.table(entity).get(id)?.[span.fallback!.field] ?? null : null;
  };
  const statusList = span.closed ? field(span.closed.field)?.list : undefined;
  const isOpen = (rec: Record<string, unknown>): boolean => !(span.closed && statusList && services.lists.hasRole(statusList, String(rec[span.closed.field] ?? ''), span.closed.role));
  const nameOf = (rec: Rec): string => {
    const parents = [table.def.parent ?? []].flat().map((link) => {
      const [def, parent] = [reader.entityDef(link.entity), reader.table(link.entity).get(String(rec[link.field] ?? ''))];
      return def && parent ? recordTitle(def, parent, reader) : '';
    }).filter((title) => title !== '');
    return [parents.join(' / '), recordTitle(table.def, rec, reader)].filter((part) => part !== '').join(' - ');
  };
  const counts = { lead: 0, conflict: 0, noEnd: 0, deleted: 0 };
  const refused: string[] = [];
  for (const { rec, deleted } of table.rows) {
    const { verdict, lead } = convertRow(isOpen(rec), rec[span.start], rec[span.end], rec[span.field], span.fallback ? fallbackOf(rec[span.fallback.via]) : null, TRANSLATION);
    if (verdict === 'lead') (rec as Record<string, unknown>)[span.field] = lead;
    if (deleted) { if (verdict === 'conflict' || verdict === 'refused') counts.deleted += 1; continue; }
    if (verdict === 'refused') refused.push(nameOf(rec));
    else if (verdict === 'lead' || verdict === 'conflict' || verdict === 'noEnd') counts[verdict] += 1;
  }
  const labels = { table: table.name, field: field(span.field)?.label ?? span.field, start: field(span.start)?.label ?? span.start, end: field(span.end)?.label ?? span.end };
  const told = (key: string, count: number, more: Record<string, unknown> = {}): string[] => (count > 0 ? [say(services.i18n, key, { count, ...labels, ...more })] : []);
  const list = refused.slice(0, MAX_NAMED).join(', ') + (refused.length > MAX_NAMED ? say(services.i18n, 'archive.note.more', { count: refused.length - MAX_NAMED }) : '');
  return [
    ...told('archive.note.span', counts.lead), ...told('archive.note.spanKept', counts.conflict), ...told('archive.note.spanNoEnd', counts.noEnd),
    ...told('archive.note.spanRefused', refused.length, { list }), ...told('archive.note.spanDeleted', counts.deleted),
  ];
}
