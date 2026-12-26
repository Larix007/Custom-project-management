// The templates of derived checkpoints, edited as a working copy (F-CFG-17..19,
// R-CFG-28, R-CFG-29): the copy is read from the store, changed on screen with the
// pure rules, validated as a whole with every reason listed, then written in
// ONE gesture. Nothing is written while a reason stands.
import {
  defaultGates, deleteProblems, gateProblems, saveProblems, type GateDraft, type LevelFacts, type Line, type TemplateCopy, type TemplateUse,
} from '../../domain/checkpoints/templates';
import { splitCodes } from '../../domain/checkpoints/derived';
import { isDeleted } from '../../domain/data/deleted';
import { refusal, refused, type Result } from '../../domain/model/records';
import { clean, textOf } from '../../domain/util/text';
import { isTypeActive, typeLevel, typeName, typesInOrder, type WorkContext } from '../../domain/work/model';
import { contextOf } from '../work/context';
import { checkpointOptions, milestoneSetup, type CheckpointServices } from './context';

const upper = (value: unknown): string => clean(value).toUpperCase();

/** The working copy of the stored templates and of their checkpoints. */
export function loadCopy(services: CheckpointServices): TemplateCopy {
  const ctx = contextOf(services);
  const milestones = milestoneSetup(ctx);
  if (!ctx || !milestones?.templates) return { templates: [], gates: [] };
  const { fields, templates } = milestones;
  return {
    templates: ctx.reader.table(templates.entity).all().map((rec) => ({ id: rec.id, name: textOf(rec[templates.nameField]) })),
    gates: ctx.reader.table(milestones.entity).all().map((rec, index): GateDraft => ({
      id: rec.id, template: textOf(rec[fields.template]), name: textOf(rec[fields.name]), level: upper(rec[fields.level]), closing: upper(rec[fields.closingType]),
      required: splitCodes(rec[fields.requiredTypes]), sort: fields.sort && Number.isFinite(Number(rec[fields.sort])) ? Number(rec[fields.sort]) : (index + 1) * 10,
    })),
  };
}

/** The levels a checkpoint can stand on and the active types of each (what the editor offers, R-CFG-29). */
export function levelFacts(services: CheckpointServices): LevelFacts & { types: { code: string; name: string; level: string }[] } {
  const ctx = contextOf(services);
  const types = ctx ? typesInOrder(ctx).filter((type) => isTypeActive(ctx, type)).map((type) => ({ code: upper(type.id), name: typeName(ctx, type), level: upper(typeLevel(ctx, type)?.key) })) : [];
  const levels = ctx?.levels ?? [];
  return {
    keys: levels.map((level) => upper(level.key)), label: (key) => levels.find((level) => upper(level.key) === key)?.label ?? key,
    active: new Map(types.map((type) => [type.code, type.level])), types,
  };
}

/** R-CFG-28: how many records follow a template: the living ones, and those deleted. */
export function templateUse(ctx: WorkContext, templateId: string): TemplateUse {
  const root = ctx.levels[0];
  const field = milestoneSetup(ctx)?.templates?.projectField;
  if (!root || !field) return { living: 0, deleted: 0 };
  const followers = ctx.reader.table(root.entity).find(field, templateId, { includeDeleted: true });
  const deleted = followers.filter((rec) => isDeleted(rec)).length;
  return { living: followers.length - deleted, deleted };
}

/** R-CFG-28: the delivered checkpoints of a template, as "Restore Defaults" brings them back. */
export function restoredGates(services: CheckpointServices, templateId: string): GateDraft[] {
  const defaults = checkpointOptions(services).derived?.defaults ?? [];
  return defaultGates(templateId, defaults, levelFacts(services).active);
}

/** Every reason the copy cannot be saved, said: one block per template whose checkpoints do not stand, then the copy as a whole. */
export function copyProblems(services: CheckpointServices, copy: TemplateCopy): string {
  const ctx = contextOf(services);
  const t = services.i18n.t;
  const say = (lines: Line[]): string => lines.map((line) => `- ${t(line.key, line.params)}`).join('\n');
  const facts = levelFacts(services);
  const blocks: string[] = [];
  for (const template of copy.templates) {
    const lines = gateProblems(copy, template.id, facts);
    if (lines.length > 0) blocks.push(`${t('checkpoints.problem.keepHeading', { name: clean(template.name) || template.id })}\n\n${say(lines)}`);
  }
  const whole = saveProblems(copy);
  if (whole.length > 0) blocks.push(`${t('checkpoints.problem.saveHeading')}\n\n${say(whole)}`);
  if (ctx) {
    const stored = loadCopy(services).templates;
    const removed = deleteProblems(stored, copy, (id) => templateUse(ctx, id), checkpointOptions(services).derived?.defaultTemplate);
    if (removed.length > 0) blocks.push(`${t('checkpoints.problem.deleteHeading')}\n\n${say(removed)}`);
  }
  return blocks.join('\n\n');
}

export interface SaveReport { templates: number; gates: number; removed: number; assigned: number }

/**
 * F-CFG-17, R-CFG-28: saves the copy as a whole, in ONE gesture: the templates and checkpoints it no
 * longer holds are removed, the others written. `assignTo` then gives a template to the projects
 * that follow none (F-CFG-19). Refused, with every reason, while the copy does not stand.
 */
export function saveCopy(services: CheckpointServices, copy: TemplateCopy, label: string, assignTo?: string): Result<SaveReport> {
  const ctx = contextOf(services);
  const milestones = milestoneSetup(ctx);
  if (!ctx || !milestones?.templates) return refused(refusal('CHECKPOINT_NO_TEMPLATES', 'This workspace has no checkpoint templates.'));
  const problems = copyProblems(services, copy);
  if (problems !== '') return refused(refusal('CHECKPOINT_COPY_INVALID', problems));
  const { fields, templates } = milestones;
  const root = ctx.levels[0];
  return services.store.tryTx({ label, command: 'checkpoints.saveTemplates' }, (w) => {
    const report: SaveReport = { templates: 0, gates: 0, removed: 0, assigned: 0 };
    const same = (rec: Record<string, unknown>, patch: Record<string, unknown>): boolean => Object.entries(patch).every(([key, value]) => JSON.stringify(rec[key] ?? null) === JSON.stringify(value ?? null));
    for (const gate of w.table(milestones.entity).all()) {
      if (!copy.gates.some((kept) => kept.id === gate.id)) { w.remove(milestones.entity, gate.id); report.removed++; }
    }
    for (const template of w.table(templates.entity).all()) {
      if (!copy.templates.some((kept) => kept.id === template.id)) { w.remove(templates.entity, template.id); report.removed++; }
    }
    // Names exchanged between templates: the one that gives its name leaves it first (its id stands in), whatever order they are written in.
    const nameOf = (value: unknown): string => clean(value).toLowerCase();
    for (const template of copy.templates) {
      const held = nameOf(w.table(templates.entity).get(template.id)?.[templates.nameField]);
      const takenOver = held !== '' && held !== nameOf(template.name) && copy.templates.some((other) => other.id !== template.id && nameOf(other.name) === held);
      if (takenOver) w.update(templates.entity, template.id, { [templates.nameField]: template.id });
    }
    for (const template of copy.templates) {
      const patch = { [templates.nameField]: clean(template.name) };
      const stored = w.table(templates.entity).get(template.id);
      if (!stored) w.insert(templates.entity, { id: template.id, ...patch });
      else if (!same(stored, patch)) w.update(templates.entity, template.id, patch);
      else continue;
      report.templates++;
    }
    for (const gate of copy.gates) {
      const patch: Record<string, unknown> = {
        [fields.template]: gate.template, [fields.name]: clean(gate.name), [fields.level]: gate.level, [fields.closingType]: gate.closing === '' ? null : gate.closing,
        [fields.requiredTypes]: gate.required,
      };
      if (fields.sort) patch[fields.sort] = gate.sort;
      const stored = w.table(milestones.entity).get(gate.id);
      if (!stored) w.insert(milestones.entity, { id: gate.id, ...patch });
      else if (!same(stored, patch)) w.update(milestones.entity, gate.id, patch);
      else continue;
      report.gates++;
    }
    if (assignTo !== undefined && root && templates.projectField) {
      for (const project of w.table(root.entity).all()) {
        if (w.isHidden(root.entity, project.id) || textOf(project[templates.projectField]) !== '') continue;
        w.update(root.entity, project.id, { [templates.projectField]: assignTo });
        report.assigned++;
      }
    }
    return report;
  });
}
