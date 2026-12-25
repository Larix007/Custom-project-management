// A data update that moves types to another level (Tracker data update 8,
// Set_LevelUpdate; F-CFG-41, R-CFG-47, C-CFG-52): in a workspace that still
// holds them at their former level - a tracker taken over from a workbook
// that predates the update - the types the pack names become steps of the new
// level and their items are converted project by project, as the change of
// level of a type does by hand (F-SCH-41, R-SCH-53..57). A type that is
// absent, inactive, or reserved to a subset by a template is left, and said.
// Idempotent: a type already at its level, without item left behind, is done.
import { isDeleted } from '../../domain/data/deleted';
import { clean, isBlank } from '../../domain/util/text';
import { levelByKey, typeLevel, typeName } from '../../domain/work/model';
import type { UpdateHandler } from '../config/updates';
import type { Writer } from '../ports/store';
import { contextOf, type WorkServices } from './context';
import { convertLevelIn, levelImpact } from './level-change';

/** The name the procedure is plugged under: a pack update names it in a `custom` operation. */
export const LEVEL_MOVE_HANDLER = 'work.levelMove';

const codesOf = (value: unknown): string[] => (Array.isArray(value) ? value.filter((code): code is string => typeof code === 'string' && code.trim() !== '') : []);

/** The procedure of a workspace. `args.types`: the ids of the types; `args.level`: the key of the level they move to. */
export const levelMoveHandler = (services: WorkServices): UpdateHandler => (w, args) => {
  const labels: string[] = [];
  const level = clean(args.level);
  for (const code of codesOf(args.types)) {
    const ctx = contextOf(services, w);
    const types = ctx?.options.types;
    const to = ctx ? levelByKey(ctx, level) : undefined;
    if (!ctx || !types || !to) return labels;
    const type = w.table(types.entity).get(code);
    // R-CFG-47: a type that is absent, inactive or reserved to a subset by a template is left as it is.
    if (!type || isDeleted(type)) continue;
    const name = typeName(ctx, type);
    const here = typeLevel(ctx, type);
    const impact = levelImpact(services, type.id, to.key);
    if (!impact.ok) continue;
    if (here?.key === to.key && impact.value.itemCount === 0) continue;
    if (types.fields.active && type[types.fields.active] === false) { labels.push(`${name} left on the ${here?.label ?? ''} lines: the type is inactive`); continue; }
    const templates = ctx.options.templates;
    const reserved = templates?.items.fields.subset
      ? w.table(templates.items.entity).find(templates.items.fields.type, type.id).filter((rec) => !isDeleted(rec) && !isBlank(rec[templates.items.fields.subset!])).length : 0;
    if (reserved > 0) { labels.push(`${name} left on the ${here?.label ?? ''} lines: ${reserved} template item(s) reserve it to a subset`); continue; }
    const done = convertLevelIn(services, w, type.id, to.key);
    if (!done.ok) { labels.push(`WARNING: ${name} not moved: ${done.refusal.message}`); continue; }
    labels.push(`${name} is now a ${to.label} step (${done.value.converted} item(s) converted, ${done.value.created} created)`);
    for (const line of done.value.refused) labels.push(`WARNING: ${line}`);
  }
  labels.push(...reviseClosings(services, w, args));
  return labels;
};

interface Closing { id: string; from: string; to: string; fromRequired: string[]; toRequired: string[] }

/**
 * R-CFG-47 (Set_LevelUpdate.ReviseGateB): `args.closings` names the milestones that now close with a moved
 * type. One is revised only while it is still as delivered - it closes with the former type and requires
 * nothing the team added -, while no item of the former closing type exists, and once the new type is an
 * active step of the level of the milestone. Else it keeps its closing type, and its state.
 */
function reviseClosings(services: WorkServices, w: Writer, args: Record<string, unknown>): string[] {
  const ctx = contextOf(services, w);
  const milestones = ctx?.options.milestones;
  const types = ctx?.options.types;
  const labels: string[] = [];
  if (!ctx || !milestones || !types || !milestones.fields.closingType || !milestones.fields.requiredTypes || !Array.isArray(args.closings)) return labels;
  const same = (a: unknown, b: unknown): boolean => clean(a).toUpperCase() === clean(b).toUpperCase();
  for (const closing of args.closings as Closing[]) {
    const rec = w.table(milestones.entity).get(closing.id);
    if (!rec || isDeleted(rec) || !same(rec[milestones.fields.closingType], closing.from)) continue;
    const delivered = new Set([...closing.fromRequired, ...closing.toRequired].map((code) => code.toUpperCase()));
    const required = codesOf(rec[milestones.fields.requiredTypes]);
    if (required.some((code) => !delivered.has(code.toUpperCase()))) continue;
    const type = w.table(types.entity).get(closing.to);
    const level = milestones.fields.level ? levelByKey(ctx, rec[milestones.fields.level]) : undefined;
    const active = !!type && !isDeleted(type) && !(types.fields.active && type[types.fields.active] === false) && (!level || typeLevel(ctx, type)?.key === level.key);
    const former = ctx.options.item.fields.type ? w.table(ctx.options.item.entity).find(ctx.options.item.fields.type, closing.from).length : 0;
    if (!active || former > 0) continue;
    w.update(milestones.entity, rec.id, { [milestones.fields.closingType]: closing.to, [milestones.fields.requiredTypes]: closing.toRequired });
    labels.push(`Milestone ${clean(rec[milestones.fields.name])} now closes with ${typeName(ctx, type!)}`);
  }
  return labels;
}
