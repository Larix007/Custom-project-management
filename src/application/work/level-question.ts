// R-CFG-23, R-SCH-53: the level of a type is never changed under its items
// without the question. Three doors, one rule: the form and the grid ask (the
// interface opens the question and saves with its answer), and the store refuses
// the write of any other way in - a paste, an import, a command - that did not.
import type { Rec } from '../../domain/model/records';
import type { StoreRule } from '../../domain/model/rules';
import { isDeleted } from '../../domain/data/deleted';
import { clean, isBlank } from '../../domain/util/text';
import { LEVEL_QUESTION } from '../../domain/work/levelchange';
import { workRefusal } from '../../domain/work/messages';
import { levelByKey, typeLevel, typeName } from '../../domain/work/model';
import { contextOf, type WorkServices } from './context';
import { levelImpact, offLevelItems, type LevelImpact, type LevelServices } from './level-impact';
import { levelPastHook } from './level-past';

/**
 * What saving these values of a type must ask first, or undefined. `whole`: the save of its form, that also offers
 * the conversion of the items left on the other level when the level does not change (Ref_LevelConvert.AcceptLevelChange).
 */
export function levelQuestionOf(services: LevelServices, entity: string, write: { before?: Rec; values: Readonly<Record<string, unknown>> }, whole: boolean): LevelImpact | undefined {
  const ctx = contextOf(services);
  const types = ctx?.options.types;
  const level = types?.fields.level;
  if (!ctx || !types || !level || entity !== types.entity || !write.before || ctx.levels.length < 2) return undefined;
  const typed = level in write.values ? write.values[level] : write.before[level];
  if (!whole && !(level in write.values)) return undefined;
  const to = levelByKey(ctx, isBlank(typed) ? ctx.levels[0]!.key : clean(typed));
  if (!to || (!whole && typeLevel(ctx, write.before)?.key === to.key)) return undefined;
  const impact = levelImpact(services, write.before.id, to.key);
  return impact.ok && impact.value.needsQuestion ? impact.value : undefined;
}

/** The store side: a level written while items live on the old one, in a gesture that was not answered, is refused. */
export function levelQuestionRule(services: WorkServices): StoreRule {
  return {
    name: 'work.levelQuestion',
    onWrite(write) {
      const ctx = contextOf(services, write.reader);
      const types = ctx?.options.types;
      if (!ctx || !types?.fields.level || write.entity !== types.entity || !write.before || isDeleted(write.after)) return undefined;
      const { gesture } = write;
      if (gesture.answered === LEVEL_QUESTION || gesture.system || gesture.asStored) return undefined;
      const from = typeLevel(ctx, write.before);
      const to = typeLevel(ctx, write.after);
      if (!to || !from || from.key === to.key) return undefined;
      const count = offLevelItems(ctx, write.before.id, to, levelPastHook(services.store)).length;
      return count > 0 ? { ...workRefusal('WORK_LEVEL_ASKS', { type: typeName(ctx, write.before), count }), field: types.fields.level } : undefined;
    },
  };
}
