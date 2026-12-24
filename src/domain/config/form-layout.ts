// The arrangement of a generated form: the order of the fields, their groups
// and the fields left out (architecture § 8 bis D). The workspace gives one
// per entity; a user may lay his own over it when the workspace allows it.
// Pure: the form kit draws what these functions return.
import type { FormLayout } from '../model/pack';
import type { EntityDef, FieldDef } from '../model/schema';

export interface ArrangedField {
  field: FieldDef;
  group: string;
  /** Left out of the form by the layout. */
  hidden: boolean;
  /** A required field is never left out: a record could no longer be created. */
  canHide: boolean;
}

/** True for a field a form may show: not owned by the engine, not hidden by the configuration. */
export function isFormField(field: FieldDef): boolean {
  return field.kind !== 'json' && field.options?.hidden !== true && field.derived === undefined;
}

function mustShow(field: FieldDef): boolean {
  return field.required === true && field.default === undefined;
}

/** The layout the workspace gives an entity, read from its effective definition. */
export function workspaceLayout(def: EntityDef): FormLayout {
  const layout = def.options?.formLayout;
  return typeof layout === 'object' && layout !== null ? (layout as FormLayout) : {};
}

/** A layout with what no longer means anything removed: unknown fields, a required field left out, empty parts. */
export function cleanLayout(def: EntityDef, layout: FormLayout | undefined): FormLayout {
  const fields = new Map(def.fields.filter(isFormField).map((field) => [field.key, field]));
  const clean: FormLayout = {};
  const order = (layout?.order ?? []).filter((key, index, all) => fields.has(key) && all.indexOf(key) === index);
  if (order.length > 0) clean.order = order;
  const groups = Object.entries(layout?.groups ?? {})
    .filter(([key, group]) => fields.has(key) && typeof group === 'string' && group.trim() !== (fields.get(key)!.group ?? ''))
    .map(([key, group]) => [key, group.trim()] as const);
  if (groups.length > 0) clean.groups = Object.fromEntries(groups);
  const hidden = (layout?.hidden ?? []).filter((key, index, all) => fields.has(key) && !mustShow(fields.get(key)!) && all.indexOf(key) === index);
  if (hidden.length > 0) clean.hidden = hidden;
  return clean;
}

/** The layout of the user laid over the one of the workspace: his order and groups win, what either hides is hidden. */
export function mergeLayouts(workspace: FormLayout, user: FormLayout | undefined): FormLayout {
  if (!user) return workspace;
  return {
    order: user.order ?? workspace.order,
    groups: { ...workspace.groups, ...user.groups },
    hidden: Array.from(new Set([...(workspace.hidden ?? []), ...(user.hidden ?? [])])),
  };
}

/** The fields of the form in the order of the layout, each with its group and whether it is left out. */
export function arrangeFields(def: EntityDef, layout: FormLayout = {}): ArrangedField[] {
  const rank = new Map((layout.order ?? []).map((key, index) => [key, index]));
  const hidden = new Set(layout.hidden ?? []);
  const after = layout.order?.length ?? 0;
  return def.fields
    .filter(isFormField)
    .map((field, index) => ({ field, rank: rank.get(field.key) ?? after + index }))
    .sort((a, b) => a.rank - b.rank)
    .map(({ field }) => ({
      field, group: layout.groups?.[field.key] ?? field.group ?? '',
      canHide: !mustShow(field), hidden: hidden.has(field.key) && !mustShow(field),
    }));
}

/** The entity as a form reads it under a layout: fields reordered and regrouped; the keys left out aside. */
export function withLayout(def: EntityDef, layout: FormLayout = {}): { def: EntityDef; hidden: string[] } {
  const arranged = arrangeFields(def, layout);
  const placed = new Set(arranged.map((item) => item.field.key));
  const fields = [
    ...arranged.map((item) => (item.group === (item.field.group ?? '') ? item.field : { ...item.field, group: item.group || undefined })),
    ...def.fields.filter((field) => !placed.has(field.key)),
  ];
  return { def: { ...def, fields }, hidden: arranged.filter((item) => item.hidden).map((item) => item.field.key) };
}

/** Moves a field earlier (-1) or later (+1) in the form. */
export function moveField(def: EntityDef, layout: FormLayout, key: string, delta: number): FormLayout {
  const order = arrangeFields(def, layout).map((item) => item.field.key);
  const from = order.indexOf(key);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= order.length) return layout;
  order.splice(to, 0, ...order.splice(from, 1));
  return cleanLayout(def, { ...layout, order });
}

export function setFieldGroup(def: EntityDef, layout: FormLayout, key: string, group: string): FormLayout {
  return cleanLayout(def, { ...layout, groups: { ...layout.groups, [key]: group.trim() } });
}

export function setFieldHidden(def: EntityDef, layout: FormLayout, key: string, hidden: boolean): FormLayout {
  const rest = (layout.hidden ?? []).filter((item) => item !== key);
  return cleanLayout(def, { ...layout, hidden: hidden ? [...rest, key] : rest });
}

export function isEmptyLayout(layout: FormLayout | undefined): boolean {
  return !layout || (!layout.order?.length && !layout.hidden?.length && Object.keys(layout.groups ?? {}).length === 0);
}
