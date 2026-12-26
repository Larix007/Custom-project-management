// R-CFG-23: a type saved with another level - from its form or from a cell of
// the list - is saved by the question its items ask: the same dialog, the same
// answers, the same gesture as the command. Cancel saves nothing.
import type { WriteTakeover } from '../../../application/plugins/plugins';
import { contextOf } from '../../../application/work/context';
import { changeTypeLevel, type LevelChangeReport } from '../../../application/work/level-change';
import type { LevelImpact } from '../../../application/work/level-impact';
import { levelQuestionOf } from '../../../application/work/level-question';
import type { LevelChoice } from '../../../domain/work/levelchange';
import type { App } from '../../shell/app-model';
import { upkeepOf } from '../../shell/upkeep';
import { workDialogs } from './state';

/** Writes the change once answered, says what was done and logs it; undefined when it was refused. */
export function applyLevelChange(app: App, input: { typeId: string; newLevel: string; choice: LevelChoice; values?: Record<string, unknown> }): LevelChangeReport | undefined {
  const result = changeTypeLevel(app.ws, input);
  if (!result.ok) {
    void app.notifier.inform(app.say(result.refusal), { title: app.t('work.levelChange.title'), level: 'warning' });
    return undefined;
  }
  const { head, lines, refused, log } = result.value;
  if (log !== '') upkeepOf(app).log.write(log, refused.length > 0 ? 'WARN' : 'INFO', 'levelChange');
  if (lines.length + refused.length > 0) void app.notifier.report(app.t('work.levelChange.title'), [head, ...lines, ...refused].join('\n'));
  else app.notifier.note(head, { action: { label: app.t('shell.undo'), run: () => void app.run('core.undo') } });
  return result.value;
}

/** No item on the old level: the question is a Yes or a No (Dom_LevelChange.LevelChangeQuestion). */
export async function agreeWithoutItems(app: App, impact: LevelImpact): Promise<boolean> {
  return !impact.needsQuestion || app.notifier.confirm([impact.question, ...impact.facts, app.t('work.level.ask.yesNo')].join('\n\n'), { title: app.t('work.levelChange.title') });
}

export const levelTakeover: WriteTakeover<App> = (app, entity, write, whole) => {
  const impact = levelQuestionOf(app.ws, entity, write, whole);
  const field = contextOf(app.ws)?.options.types?.fields.level;
  if (!impact || !field || !write.before) return undefined;
  const { [field]: _level, ...values } = write.values;
  const { typeId } = impact;
  return async () => {
    if (impact.itemCount === 0) {
      return await agreeWithoutItems(app, impact) && applyLevelChange(app, { typeId, newLevel: impact.to.key, choice: 'convert', values }) !== undefined;
    }
    return new Promise<boolean>((resolve) => workDialogs.set({ levelChange: { typeId, newLevel: impact.to.key, values, done: resolve } }));
  };
};
