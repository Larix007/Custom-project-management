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

export function worldOf(services: Pick<KernelServices, 'lists'>, reader: Reader, year: number, now?: string): ImportWorld {
  const cache = new Map<string, WorldRecord[]>();
  const context: EntryContext = { lists: services.lists, refs: (field) => refOptions(reader, field) };
  const fieldOf = (entity: string, key: string) => reader.entityDef(entity)?.fields.find((field) => field.key === key);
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
      if (Array.isArray(value)) return value.map((item) => textOf(item)).join(', ');
      if (field?.kind === 'money' && typeof value === 'number') return numberText(fromCents(value));
      if (field?.kind === 'ref' && field.ref) {
        const def = reader.entityDef(field.ref);
        const rec = reader.table(field.ref).get(clean(value));
        if (!def || !rec) return clean(value);
        const key0 = def.businessKey?.[0];
        return key0 !== undefined && clean(rec[key0]) !== '' ? clean(rec[key0]) : recordTitle(def, rec, reader);
      }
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
