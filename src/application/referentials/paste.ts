// "Paste a list…": creates the records of a pasted list in ONE gesture
// (port of Ref_Parties.CreatePartList — R-CFG-09). What is already there, what
// is twice in the list and what belongs to a deleted record is skipped and named.
import { ok, refused, type GestureInfo, type Result } from '../../domain/model/records';
import type { EntityDef } from '../../domain/model/schema';
import { nothingRead, pasteReport, readList, type PasteLabels, type PasteProfile, type Say } from '../../domain/referentials/paste';
import { normalizeWith } from '../../domain/util/text';
import { referentialOptions, type ReferentialServices } from './context';

export function pasteProfile(services: Pick<ReferentialServices, 'config'>, entity: string): PasteProfile | undefined {
  return referentialOptions(services).paste?.find((profile) => profile.entity === entity);
}

export function pasteLabels(def: EntityDef, profile: PasteProfile): PasteLabels {
  const label = (key: string): string => def.fields.find((field) => field.key === key)?.label ?? key;
  return { key: label(profile.key), text: label(profile.text), noun: (def.options?.itemName as string | undefined) ?? def.label.toLowerCase(), ...profile.labels };
}

export interface PasteOutcome { created: string[]; skipped: string[]; refused: string[]; report: string }

/** Reads the box and creates what can be created; nothing readable is a refusal that says so. */
export function createFromList(services: ReferentialServices, entity: string, text: string, say: Say, gesture?: GestureInfo): Result<PasteOutcome> {
  const def = services.store.entityDef(entity);
  const profile = pasteProfile(services, entity);
  if (!def || !profile) return refused({ code: 'PASTE_NOT_OFFERED', entity, message: 'This list does not accept a pasted list.' });
  const labels = pasteLabels(def, profile);
  const worded = say;
  // Every sentence may name the columns and the record: the labels ride along with its own parameters.
  say = (key, params) => worded(key, { ...labels, ...params });
  const reading = readList(text, profile, labels, say);
  if (reading.lines.length === 0) return refused({ code: 'PASTE_NOTHING', entity, message: nothingRead(reading.refused, say) });
  const table = services.store.table(entity);
  const normalize = def.fields.find((field) => field.key === profile.key)?.normalize ?? 'code';
  const seen = new Set<string>();
  const skipped: string[] = [];
  const values: Record<string, unknown>[] = [];
  for (const line of reading.lines) {
    const key = normalizeWith(line.key, normalize);
    const existing = table.byKey({ [profile.key]: line.key }, { includeDeleted: true });
    if (seen.has(key)) skipped.push(say('referentials.paste.skip.twice', { key: line.key }));
    else if (existing && services.store.isHidden(entity, existing.id)) skipped.push(say('referentials.paste.skip.deleted', { key: line.key }));
    else if (existing) skipped.push(say('referentials.paste.skip.exists', { key: line.key }));
    else values.push({ ...profile.preset, [profile.key]: line.key, [profile.text]: line.text });
    seen.add(key);
  }
  let created: string[] = [];
  if (values.length > 0) {
    const written = services.store.tryTx(gesture ?? { label: `Paste ${def.labelPlural ?? def.label}` }, (w) => values.map((row) => w.insert(entity, row).id));
    if (!written.ok) return written;
    created = written.value;
  }
  return ok({ created, skipped, refused: reading.refused, report: pasteReport(created.length, skipped, reading.refused, say) });
}
