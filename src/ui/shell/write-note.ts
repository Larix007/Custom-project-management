// What the note of a write says after the name of the gesture: which record,
// and for a single value, the field with its new value ("Modification : Tâche
// - Plan de tests · Prédécesseurs : Recueillir les besoins"). The name alone
// does not tell the user what his gesture did. Pure.
import type { ChangeSet, Rec, RecChange } from '../../domain/model/records';
import type { EntityDef, FieldDef } from '../../domain/model/schema';

export interface WriteNoteContext {
  entityDef(entity: string): EntityDef | undefined;
  /** A value as the user reads it. */
  value(field: FieldDef, value: unknown): string;
  /** "{count} enregistrements". */
  records(count: number): string;
  /** "{field} : {value}", punctuated as the language wants. */
  fieldValue?(field: string, value: string): string;
  /** The title of a record, its references read. */
  title(def: EntityDef, rec: Rec): string;
}

const LONGEST = 60;
const short = (text: string): string => {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length > LONGEST ? `${line.slice(0, LONGEST - 1).trimEnd()}…` : line;
};
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** The fields a change wrote that the user knows: the calculations follow what he typed. */
function typedFields(def: EntityDef, change: RecChange): FieldDef[] {
  return def.fields.filter((field) => !field.derived && !same(change.before?.[field.key], change.after?.[field.key]));
}

/** The words that follow the name of the gesture; '' when there is nothing to add. */
export function writeDetail(change: Pick<ChangeSet, 'changes'>, ctx: WriteNoteContext): string {
  // The table the gesture was made in: what the rules wrote in others follows it. The tables of the application speak for themselves.
  const entity = change.changes[0]?.entity;
  const def = entity === undefined || entity.startsWith('_') ? undefined : ctx.entityDef(entity);
  if (!def) return '';
  const written = change.changes.filter((one) => one.entity === entity);
  const ids = new Set(written.map((one) => one.id));
  if (ids.size > 1) return ctx.records(ids.size);
  const one = written[0]!;
  const rec = one.after ?? one.before;
  const title = rec ? short(ctx.title(def, rec)) : '';
  if (one.op !== 'update') return title;
  const fields = typedFields(def, one);
  const only = fields.length === 1 ? fields[0]! : undefined;
  // The title itself was typed: the record already reads by it.
  if (!only || only.key === def.titleField) return title;
  const value = short(ctx.value(only, one.after?.[only.key])) || '—';
  const said = ctx.fieldValue?.(only.label, value) ?? `${only.label} : ${value}`;
  return title === '' ? said : `${title} · ${said}`;
}
