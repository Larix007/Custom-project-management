// Constraints checked inside the transaction (architecture § 5.2): kinds,
// required fields, uniqueness among the living or deleted included, references.
// A violation is a Refusal, never a technical exception.
import type { Rec, Refusal } from '../model/records';
import { textOf } from '../util/text';
import { itemName, sameKeyValues, uniqueKeyOf, type EntityInfo, type UniqueRule } from './schema-index';
import { deletedPhrase, isDeleted } from './deleted';
import type { ConstraintHost } from './host';
import { isEmptyValue, kindProblem, kindProblemParams, sameValue } from './values';

function labelsOf(info: EntityInfo, fields: readonly string[]): string {
  return fields.map((name) => info.fields.get(name)?.label ?? name).join(' / ');
}

function valuesOf(rec: Rec, fields: readonly string[]): string {
  return fields.map((name) => textOf(rec[name]) || String(rec[name] ?? '')).join(' / ');
}

function checkKinds(info: EntityInfo, rec: Rec): Refusal | null {
  for (const field of info.def.fields) {
    const value = rec[field.key];
    const problem = kindProblem(field, value);
    if (problem) {
      return {
        code: 'INVALID_VALUE', message: `${field.label}: ${problem}.`, entity: info.def.key, id: rec.id,
        field: field.key, params: { label: field.label, ...kindProblemParams(field, value), variant: `${info.def.key}.${field.key}` },
      };
    }
    if (field.required && isEmptyValue(value)) {
      return {
        code: 'REQUIRED', message: `${field.label} is required.`, entity: info.def.key, id: rec.id,
        // `variant`: a pack may word the refusal of one field of one entity (R-SCH-109: "Please select a Project.").
        field: field.key, params: { label: field.label, variant: `${info.def.key}.${field.key}` },
      };
    }
  }
  return null;
}

/** Other records holding the same key as `rec` under a rule. */
export function twinsOf(host: ConstraintHost, info: EntityInfo, rule: UniqueRule, rec: Rec): Rec[] {
  const key = uniqueKeyOf(info, rule, rec);
  const table = host.tableOf(info.def.key);
  if (key === null || !table) return [];
  const ids = table.lookup(`u:${rule.name}`, (other) => uniqueKeyOf(info, rule, other), key);
  const twins: Rec[] = [];
  for (const id of ids) {
    const other = table.get(id);
    if (other && other.id !== rec.id && sameKeyValues(info, rule.fields, other, rec)) twins.push(other);
  }
  return twins;
}

function duplicateRefusal(info: EntityInfo, rule: UniqueRule, rec: Rec, twin: Rec): Refusal {
  const label = labelsOf(info, rule.fields);
  // A pack that words the refusal names the value as it is kept (R-CFG-28: Trim$).
  const value = rule.message ? valuesOf(rec, rule.fields).trim() : valuesOf(rec, rule.fields);
  // `variant`, `stored`: a pack words the refusal of one key of one entity, with the spelling the twin holds (R-CFG-03, R-CFG-12).
  const params = { label, value, item: itemName(info.def), twin: twin.id, rule: rule.name, variant: `${info.def.key}.${rule.fields.join('+')}`, stored: valuesOf(twin, rule.fields) };
  const message = rule.message
    ? rule.message.replace('{label}', label).replace('{value}', value)
    : `${label} '${value}' is already used by another ${itemName(info.def)}.`;
  return { code: 'DUPLICATE', message, entity: info.def.key, id: rec.id, field: rule.fields[0], params };
}

/** R-DAT-38: a deleted element keeps its number. */
function takenByDeletedRefusal(info: EntityInfo, rule: UniqueRule, rec: Rec, twin: Rec): Refusal {
  const label = labelsOf(info, rule.fields);
  const value = valuesOf(rec, rule.fields);
  const deletedOn = String(twin._deletedOn ?? '').slice(0, 10);
  const deletedBy = String(twin._deletedBy ?? '');
  return {
    code: 'TAKEN_BY_DELETED',
    message: `${label} '${value}' belongs to a ${itemName(info.def)} deleted on ${deletedOn} by ${deletedBy}: ` +
      'restore it with Restore Deleted.',
    entity: info.def.key, id: rec.id, field: rule.fields[0],
    // `variant`, `stored`, `phrase`: what a pack needs to word the refusal by entity (R-SCH-83: the number as the deleted record holds it).
    params: {
      label, value, item: itemName(info.def), twin: twin.id, deletedOn, deletedBy, rule: rule.name,
      variant: info.def.key, stored: valuesOf(twin, rule.fields), phrase: deletedPhrase(twin),
    },
  };
}

function checkUniques(host: ConstraintHost, info: EntityInfo, before: Rec | undefined, after: Rec): Refusal | null {
  for (const rule of info.uniques) {
    const key = uniqueKeyOf(info, rule, after);
    if (key === null) continue;
    if (rule.scope === 'live' && isDeleted(after)) continue;
    // An edit that leaves the key alone never trips on a duplicate that was already there.
    if (before && isDeleted(before) === isDeleted(after) && uniqueKeyOf(info, rule, before) === key) continue;
    const twins = twinsOf(host, info, rule, after);
    if (twins.length === 0) continue;
    if (rule.scope === 'all') return duplicateRefusal(info, rule, after, twins[0]!);
    const living = twins.find((twin) => !isDeleted(twin));
    if (living) return duplicateRefusal(info, rule, after, living);
    if (rule.deletedTwin === 'refuse') return takenByDeletedRefusal(info, rule, after, twins[0]!);
  }
  return null;
}

/** What can be picked in place of a reference that points nowhere: the keys of the living records, while they fit in a sentence. */
function choicesOf(def: EntityInfo['def'], records: readonly Rec[]): string {
  const key = def.businessKey?.length === 1 ? def.businessKey[0]! : 'id';
  const keys = records.filter((rec) => !isDeleted(rec)).map((rec) => textOf(rec[key])).filter((text) => text !== '');
  return keys.length <= 12 ? keys.join(', ') : '';
}

function checkRefs(host: ConstraintHost, info: EntityInfo, before: Rec | undefined, after: Rec): Refusal | null {
  for (const field of info.refFields) {
    const value = after[field.key];
    if (isEmptyValue(value)) continue;
    if (before && sameValue(before[field.key], value)) continue;
    if (!field.ref) continue;
    const targetInfo = host.schema.info(field.ref);
    const table = host.tableOf(field.ref);
    if (!targetInfo || !table) continue;
    const ids = Array.isArray(value) ? (value as unknown[]) : [value];
    for (const id of ids) {
      const target = typeof id === 'string' ? table.get(id) : undefined;
      const item = itemName(targetInfo.def);
      if (!target) {
        return {
          code: 'REF_MISSING', message: `${field.label}: this ${item} no longer exists.`, entity: info.def.key,
          id: after.id, field: field.key,
          // `variant` lets a pack word the refusal by what is pointed to; `choices` names what can be picked (R-SCH-94: the currencies).
          params: { label: field.label, item, target: id, variant: targetInfo.def.key, choices: choicesOf(targetInfo.def, table.all()) },
        };
      }
      if (isDeleted(target) && !isDeleted(after)) {
        return {
          code: 'REF_DELETED', message: `${field.label}: this ${item} is deleted.`, entity: info.def.key,
          id: after.id, field: field.key,
          params: { label: field.label, item, target: id, variant: targetInfo.def.key, key: textOf(target[targetInfo.def.businessKey?.[0] ?? '']), phrase: deletedPhrase(target) },
        };
      }
    }
  }
  return null;
}

/** Every constraint of a record about to be committed; null when it may be stored. */
export function checkRecord(
  host: ConstraintHost, info: EntityInfo, before: Rec | undefined, after: Rec,
): Refusal | null {
  return checkKinds(info, after) ?? checkUniques(host, info, before, after) ?? checkRefs(host, info, before, after);
}

/** Living twins by business key and `live` rules: what forbids a restoration (R-DAT-41). */
export function livingTwin(host: ConstraintHost, info: EntityInfo, rec: Rec): { rule: UniqueRule; twin: Rec } | null {
  for (const rule of info.uniques) {
    if (rule.scope !== 'live') continue;
    const twin = twinsOf(host, info, rule, rec).find((other) => !isDeleted(other));
    if (twin) return { rule, twin };
  }
  return null;
}

/** Records that still reference a record being physically removed, by `restrict` fields. */
export function restrictingReferrers(host: ConstraintHost, info: EntityInfo, id: string): { entity: string; rec: Rec; label: string }[] {
  const found: { entity: string; rec: Rec; label: string }[] = [];
  for (const referrer of info.referrers) {
    if ((referrer.field.onTargetRemoved ?? 'restrict') !== 'restrict') continue;
    const table = host.tableOf(referrer.entity);
    if (!table) continue;
    for (const rec of table.find(referrer.field.key, id, { includeDeleted: true })) {
      found.push({ entity: referrer.entity, rec, label: referrer.field.label });
    }
  }
  return found;
}
