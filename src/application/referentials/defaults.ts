// "Restore the delivered list": the rows the pack delivers for a referential
// replace its list in ONE gesture (port of Ref_Stages.RestoreDefaults —
// F-CFG-16). What the team added goes, a delivered row goes back to its
// delivered values under its id; the records that named a row that goes
// follow the rule of their own field (a type is left without a stage).
import { ok, refused, type GestureInfo, type Rec, type Result } from '../../domain/model/records';
import { referentialOptions, type ReferentialServices } from './context';

type Row = Record<string, unknown>;

/** The delivered rows of an entity the pack lets a user put back (feature option `restore`), none otherwise. */
export function deliveredRows(services: ReferentialServices, entity: string): Row[] {
  if (!(referentialOptions(services).restore ?? []).includes(entity)) return [];
  const rows = services.config.delivered().seeds[entity] ?? [];
  return rows.filter((row): row is Row => typeof row === 'object' && row !== null && typeof (row as Row).id === 'string');
}

export const canRestoreDelivered = (services: ReferentialServices, entity: string): boolean => deliveredRows(services, entity).length > 0;

export interface RestoreOutcome { restored: number; removed: number }

export function restoreDelivered(services: ReferentialServices, entity: string, gesture?: GestureInfo): Result<RestoreOutcome> {
  const def = services.store.entityDef(entity);
  const rows = deliveredRows(services, entity);
  if (!def || rows.length === 0) return refused({ code: 'RESTORE_NOT_OFFERED', entity, message: 'This list has no delivered content to put back.' });
  const delivered = new Map(rows.map((row) => [String(row.id), row]));
  const empty: Row = Object.fromEntries(def.fields.filter((field) => field.key !== 'id' && field.derived === undefined && field.kind !== 'json').map((field) => [field.key, null]));
  return services.store.tryTx(gesture ?? { label: `Restore ${def.labelPlural ?? def.label}` }, (w) => {
    const present: Rec[] = services.store.table(entity).all({ includeDeleted: true });
    let removed = 0;
    for (const rec of present) {
      if (delivered.has(rec.id)) continue;
      w.remove(entity, rec.id);
      removed += 1;
    }
    const kept = new Set(present.map((rec) => rec.id));
    for (const [id, row] of delivered) {
      const { id: _id, ...values } = row;
      if (kept.has(id)) w.update(entity, id, { ...empty, ...values });
      else w.insert(entity, { ...values, id });
    }
    return { restored: delivered.size, removed };
  });
}
