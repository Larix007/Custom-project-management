// The workspace as an import sees it: records with their deleted ones, the
// entry rule of each field (the same as a form, a grid and a paste), the
// lists and how a stored value is shown (R-IMP-15, R-DAT-61).
import { isDeleted } from '../../domain/data/deleted';
import type { ImportWorld, WorldRecord } from '../../domain/imports';
import { activeValues, matchLabel, matchValue } from '../../domain/lists/rules';
import type { Reader } from '../../domain/model/reading';
import { recordTitle, refOptions } from '../../domain/records';
import { parseEntry, type EntryContext } from '../../domain/records/entry';
import { fromCents } from '../../domain/util/money';
import { numberText } from '../../domain/util/numbers';
import { clean, textOf } from '../../domain/util/text';
import type { KernelServices } from '../ports/services';

/** A record as a file names it: its code, else its title. */
export function fileText(reader: Reader, entity: string, id: unknown): string {
  const def = reader.entityDef(entity);
  const rec = reader.table(entity).get(clean(id));
  if (!def || !rec) return clean(id);
  const key = def.businessKey?.[0];
  return key !== undefined && clean(rec[key]) !== '' ? clean(rec[key]) : recordTitle(def, rec, reader);
}

export function worldOf(services: Pick<KernelServices, 'lists'>, reader: Reader, year: number, now?: string): ImportWorld {
  const cache = new Map<string, WorldRecord[]>();
  const context: EntryContext = { lists: services.lists, refs: (field) => refOptions(reader, field) };
  const fieldOf = (entity: string, key: string) => reader.entityDef(entity)?.fields.find((field) => field.key === key);
  const refText = (entity: string, id: unknown): string => fileText(reader, entity, id);
  return {
    year,
    now,
    records(entity) {
      let records = cache.get(entity);
      if (!records) {
        records = reader.table(entity).all({ includeDeleted: true }).map((rec) => ({ id: rec.id, values: rec, deleted: isDeleted(rec) || reader.isHidden(entity, rec.id) }));
        cache.set(entity, records);
      }
      return records;
    },
    read(entity, key, typed) {
      const field = fieldOf(entity, key);
      if (!field) return { ok: false, problem: `Unknown field ${entity}.${key}.` };
      const entry = parseEntry(field, typed, context);
      return entry.ok ? { ok: true, value: entry.value } : { ok: false, problem: entry.problem };
    },
    text(entity, key, value) {
      const field = fieldOf(entity, key);
      if (value === null || value === undefined) return '';
      if (Array.isArray(value)) return field?.kind === 'multiref' && field.ref ? value.map((item) => refText(field.ref!, item)).join('; ') : value.map((item) => textOf(item)).join(', ');
      if (field?.kind === 'money' && typeof value === 'number') return numberText(fromCents(value));
      if (field?.kind === 'ref' && field.ref) return refText(field.ref, value);
      return clean(value);
    },
    list(entity, key) {
      const field = fieldOf(entity, key);
      if (!field?.list) return null;
      const values = services.lists.values(field.list);
      return {
        match: (text) => (matchValue(text, values) ?? matchLabel(text, values))?.value,
        active: activeValues(values).map((item) => item.value),
      };
    },
  };
}
