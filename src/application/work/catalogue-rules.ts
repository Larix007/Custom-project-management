// Store rules of the catalogues around the work items: the predecessors and
// the checklist of a type, the own predecessors of an item, milestones,
// stages, and the item a milestone requires. They run in every transaction,
// whatever wrote: a form, a grid, a paste or an import.
import type { StoreRule, WriteContext } from '../../domain/model/rules';
import { sameValue } from '../../domain/data/values';
import { clean, isBlank } from '../../domain/util/text';
import { keepCodesOfLevel, milestoneProblem, normalizeColor, requiredWithClosing, stageProblem } from '../../domain/work/catalogue';
import { splitCodes } from '../../domain/work/deps/graph';
import { ownPredecessorProblem, typePredecessorProblem } from '../../domain/work/deps/network';
import { normalizeChecklist } from '../../domain/work/items';
import { workRefusal } from '../../domain/work/messages';
import { isTypeActive, levelByKey, lineOf, lineRecord, lineChain, typeLevel, typeOfItem, type WorkContext } from '../../domain/work/model';
import { contextOf, type WorkServices } from './context';
import { nounOf } from '../../domain/records';

const changed = (write: WriteContext, field: string): boolean => !write.before || !sameValue(write.before[field], write.after[field]);

/** A list of codes written back in the form it is stored in (a list or a joined text), normalized (R-SCH-05). */
function storeCodes(write: WriteContext, field: string, codes: string[]): void {
  const stored = write.after[field];
  const value = Array.isArray(stored) || stored === null || stored === undefined ? codes : codes.join(';');
  if (!sameValue(stored ?? [], value) && !(codes.length === 0 && isBlank(stored))) write.set(field, value);
}

/** The level of each active type, by code. */
function activeLevels(ctx: WorkContext): Map<string, string> {
  const out = new Map<string, string>();
  if (!ctx.options.types) return out;
  for (const type of ctx.reader.table(ctx.options.types.entity).all()) {
    const level = typeLevel(ctx, type);
    if (level && isTypeActive(ctx, type)) out.set(String(type.id).toUpperCase(), level.key);
  }
  return out;
}

/** R-SCH-05, R-SCH-06, R-SCH-09, R-SCH-69: the catalogue of types. */
export function typeCatalogueRule(services: WorkServices): StoreRule {
  return {
    name: 'work.types',
    onWrite(write) {
      const ctx = contextOf(services, write.reader);
      const types = ctx?.options.types;
      if (!ctx || !types || write.entity !== types.entity) return;
      const { predecessors, checklist } = types.fields;
      if (predecessors && changed(write, predecessors)) {
        const refusal = typePredecessorProblem(ctx, write.after, write.after[predecessors]);
        if (refusal) return refusal;
        storeCodes(write, predecessors, splitCodes(write.after[predecessors]));
      }
      if (checklist && changed(write, checklist) && !isBlank(write.after[checklist])) {
        const normalized = normalizeChecklist(write.after[checklist], types.checklistSeparator);
        if (normalized !== write.after[checklist]) write.set(checklist, normalized === '' ? null : normalized);
      }
    },
  };
}

/** R-SCH-36: the own predecessors of an item close no loop in the networks of its project. */
export function ownPredecessorRule(services: WorkServices): StoreRule {
  return {
    name: 'work.ownPredecessors',
    onWrite(write) {
      const ctx = contextOf(services, write.reader);
      const field = ctx?.options.item.fields.predecessors;
      if (!ctx || !field || !ctx.options.types || write.entity !== ctx.options.item.entity || !changed(write, field)) return;
      const refusal = ownPredecessorProblem(ctx, write.after, write.after[field]);
      if (refusal) return refusal;
      storeCodes(write, field, splitCodes(write.after[field]));
    },
  };
}

/** The milestones of the template the project of a line follows. */
function milestonesOf(ctx: WorkContext, rootId: string): Record<string, unknown>[] {
  const options = ctx.options.milestones;
  const root = ctx.levels[0];
  if (!options?.templates || !options.fields.template || !root) return [];
  const template = clean(ctx.reader.table(root.entity).get(rootId)?.[options.templates.projectField]);
  if (template === '') return [];
  return ctx.reader.table(options.entity).find(options.fields.template, template);
}

/** R-SCH-91: the milestone that requires an item, if any: same level, the type among its required types. */
export function requiringMilestone(ctx: WorkContext, item: Record<string, unknown>): Record<string, unknown> | undefined {
  const options = ctx.options.milestones;
  const line = lineOf(ctx, item);
  const type = typeOfItem(ctx, item);
  if (!options?.fields.requiredTypes || !line || !type) return undefined;
  const rootId = lineChain(ctx, line)[0]?.rec.id ?? (lineRecord(ctx, line)?.id ?? '');
  const code = String(type.id).toUpperCase();
  return milestonesOf(ctx, rootId).find((milestone) => {
    const level = options.fields.level ? levelByKey(ctx, clean(milestone[options.fields.level]).toUpperCase()) ?? ctx.levels[ctx.levels.length - 1] : line.level;
    return level?.key === line.level.key && splitCodes(milestone[options.fields.requiredTypes!]).includes(code);
  });
}

/** R-SCH-18, R-SCH-19, R-SCH-91: milestones, and the items they require. */
export function milestoneRule(services: WorkServices): StoreRule {
  return {
    name: 'work.milestones',
    onWrite(write) {
      const ctx = contextOf(services, write.reader);
      const options = ctx?.options.milestones;
      if (!ctx || !options || write.entity !== options.entity) return;
      const fields = options.fields;
      const levels = activeLevels(ctx);
      const levelKeys = ctx.levels.map((level) => level.key);
      const level = fields.level ? clean(write.after[fields.level]).toUpperCase() || (levelKeys[levelKeys.length - 1] ?? '') : levelKeys[0] ?? '';
      const closing = fields.closingType ? write.after[fields.closingType] : '';
      const refusal = milestoneProblem({ name: write.after[fields.name], level, closing }, levelKeys, levels, (key) => levelByKey(ctx, key)?.label ?? key);
      if (refusal) return { ...refusal, field: clean(write.after[fields.name]) === '' ? fields.name : fields.closingType };
      if (fields.requiredTypes) storeCodes(write, fields.requiredTypes, keepCodesOfLevel(requiredWithClosing(write.after[fields.requiredTypes], closing), level, levels));
    },
    onSoftDelete(deletion) {
      const ctx = contextOf(services, deletion.reader);
      if (!ctx?.options.milestones || deletion.entity !== ctx.options.item.entity) return;
      // R-SCH-54: an item left on a level its type no longer has is not the one the milestone waits for: a change of level
      // converts or deletes it, after its question named the milestones that cite the type.
      const line = lineOf(ctx, deletion.rec);
      if (line && typeLevel(ctx, typeOfItem(ctx, deletion.rec))?.key !== line.level.key) return;
      const milestone = requiringMilestone(ctx, deletion.rec);
      if (!milestone) return;
      return workRefusal('WORK_REQUIRED_BY_MILESTONE', {
        item: nounOf(deletion.def.label ?? 'item'), milestone: clean(milestone[ctx.options.milestones.fields.name]),
      });
    },
  };
}

/** R-SCH-17: stages have a name and a colour written #rrggbb. */
export function stageRule(services: WorkServices): StoreRule {
  return {
    name: 'work.stages',
    onWrite(write) {
      const ctx = contextOf(services, write.reader);
      const options = ctx?.options.stages;
      if (!ctx || !options || write.entity !== options.entity) return;
      const color = options.fields.color;
      const refusal = stageProblem(write.after[options.fields.name], color ? write.after[color] : '', write.def.fields.find((field) => field.key === color)?.required === true);
      if (refusal) return { ...refusal, field: refusal.code === 'WORK_COLOR' ? color : options.fields.name };
      const normalized = color ? normalizeColor(write.after[color]) : null;
      if (color && normalized !== null && normalized !== write.after[color]) write.set(color, normalized);
    },
  };
}
