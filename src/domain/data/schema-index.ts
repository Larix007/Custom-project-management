// The schema as the store reads it: fields by key, parent and child links,
// referrers and uniqueness rules, computed once per schema.
import type {
  EntityDef, FieldDef, Normalize, ParentLink, UniqueConstraint,
} from '../model/schema';
import type { Rec } from '../model/records';
import { matches } from '../util/conditions';
import { normalizeWith, sameNumber } from '../util/text';
import { isEmptyValue } from './values';

export interface UniqueRule extends UniqueConstraint {
  name: string;
  ignoreEmpty: boolean;
  deletedTwin: 'refuse' | 'allow';
}

export interface ChildLink {
  entity: string;
  field: string;
  cascade: boolean;
}

export interface EntityInfo {
  def: EntityDef;
  fields: Map<string, FieldDef>;
  parents: ParentLink[];
  /** Entities that declare this one as a parent. */
  children: ChildLink[];
  /** Every `ref` / `multiref` field, in any entity, that points to this entity. */
  referrers: { entity: string; field: FieldDef }[];
  refFields: FieldDef[];
  derivedFields: FieldDef[];
  uniques: UniqueRule[];
}

/** The comparison form of a field when the pack names none (R-DAT-08). */
export function defaultNormalize(field: FieldDef | undefined): Normalize {
  if (!field) return 'none';
  if (field.normalize) return field.normalize;
  switch (field.kind) {
    case 'code': return 'code';
    case 'list': return 'listKey';
    case 'text': case 'longtext': return 'text';
    default: return 'none';
  }
}

function parentLinks(def: EntityDef): ParentLink[] {
  if (!def.parent) return [];
  return Array.isArray(def.parent) ? def.parent : [def.parent];
}

function uniqueRules(def: EntityDef): UniqueRule[] {
  const rules: UniqueRule[] = [];
  const seen = new Set<string>();
  const add = (constraint: UniqueConstraint): void => {
    const name = constraint.name ?? constraint.fields.join('+');
    const signature = `${constraint.scope}:${constraint.fields.join('+')}:${JSON.stringify(constraint.where ?? null)}`;
    if (seen.has(signature)) return;
    seen.add(signature);
    rules.push({
      ...constraint,
      name,
      ignoreEmpty: constraint.ignoreEmpty ?? true,
      deletedTwin: constraint.deletedTwin ?? 'refuse',
    });
  };
  if (def.businessKey && def.businessKey.length > 0) {
    add({ name: 'businessKey', fields: def.businessKey, scope: 'live' });
  }
  for (const constraint of def.uniques ?? []) add(constraint);
  for (const field of def.fields) {
    if (field.unique) add({ fields: [field.key], scope: field.unique });
  }
  return rules;
}

export class SchemaIndex {
  private readonly infos = new Map<string, EntityInfo>();

  constructor(entities: readonly EntityDef[]) {
    for (const def of entities) {
      if (this.infos.has(def.key)) throw new Error(`Entity '${def.key}' is declared twice.`);
      const fields = new Map<string, FieldDef>();
      for (const field of def.fields) {
        if (fields.has(field.key)) throw new Error(`Field '${def.key}.${field.key}' is declared twice.`);
        fields.set(field.key, field);
      }
      this.infos.set(def.key, {
        def,
        fields,
        parents: parentLinks(def),
        children: [],
        referrers: [],
        refFields: def.fields.filter((f) => f.kind === 'ref' || f.kind === 'multiref'),
        derivedFields: def.fields.filter((f) => typeof f.derived === 'string' && f.derived.length > 0),
        uniques: uniqueRules(def),
      });
    }
    for (const info of this.infos.values()) {
      for (const link of info.parents) {
        this.infos.get(link.entity)?.children.push({
          entity: info.def.key, field: link.field, cascade: link.cascade !== false,
        });
      }
      for (const field of info.refFields) {
        if (field.ref) this.infos.get(field.ref)?.referrers.push({ entity: info.def.key, field });
      }
    }
  }

  info(entity: string): EntityInfo | undefined {
    return this.infos.get(entity);
  }

  entities(): EntityDef[] {
    return Array.from(this.infos.values(), (info) => info.def);
  }
}

const KEY_SEPARATOR = '\u0001';

/** The comparison key of a record for a set of fields. */
export function keyOfFields(info: EntityInfo | undefined, fields: readonly string[], values: Record<string, unknown>): string {
  return fields
    .map((name) => normalizeWith(values[name], defaultNormalize(info?.fields.get(name))))
    .join(KEY_SEPARATOR);
}

/**
 * True when two records hold the same values under these fields for good: the key of a `number` field brings
 * together the numbers that MAY be the same, `sameNumber` decides ("007" is not "0007": neither lost its zeros to the other).
 */
export function sameKeyValues(info: EntityInfo | undefined, fields: readonly string[], a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  return fields.every((name) => defaultNormalize(info?.fields.get(name)) !== 'number' || sameNumber(a[name], b[name]));
}

/** The key of a record under a uniqueness rule; null when the rule does not apply to it. */
export function uniqueKeyOf(info: EntityInfo, rule: UniqueRule, rec: Rec): string | null {
  if (rule.where && !matches(rec, rule.where)) return null;
  if (rule.ignoreEmpty && rule.fields.some((name) => isEmptyValue(rec[name]))) return null;
  return keyOfFields(info, rule.fields, rec);
}

/** How an entity is named in a message ("activity", "PN Level"). */
export function itemName(def: EntityDef): string {
  const named = def.options?.itemName;
  return typeof named === 'string' && named.length > 0 ? named : def.label;
}
