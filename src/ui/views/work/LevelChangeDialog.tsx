// The guided change of level of a type (R-SCH-53, Ref_LevelConvert.AskChoice):
// the question, what converting does project by project, what else it entails,
// the answer (convert, delete, leave), then the report. Everything it writes is
// one gesture: one undo brings it back. Opened by its command, where the level
// is chosen, or by the save of the type itself, whose level is then known (R-CFG-23).
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { levelImpact } from '../../../application/work/level-change';
import { contextOf } from '../../../application/work/context';
import type { LevelChoice } from '../../../domain/work/levelchange';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { useApp } from '../../shell/app-context';
import { applyLevelChange } from './level-takeover';
import { workDialogs, type WorkDialogState } from './state';
import { ApplyTemplateDialog } from './ApplyTemplateDialog';
import { SubsetDialog } from './SubsetDialog';

type Request = NonNullable<WorkDialogState['levelChange']>;

function LevelChangeDialog({ typeId, newLevel, values, done }: Request): JSX.Element | null {
  const app = useApp();
  const ctx = contextOf(app.ws);
  const type = ctx?.options.types ? ctx.reader.table(ctx.options.types.entity).get(typeId) : undefined;
  const levelField = ctx?.options.types?.fields.level;
  const current = String((levelField ? type?.[levelField] : undefined) ?? ctx?.levels[0]?.key ?? '');
  const [level, setLevel] = useState(newLevel ?? ctx?.levels.find((candidate) => candidate.key !== current)?.key ?? current);
  const [picked, setChoice] = useState<LevelChoice>('convert');
  if (!ctx || !type) return null;
  const { t } = app;
  const impact = levelImpact(app.ws, typeId, level);
  const value = impact.ok ? impact.value : undefined;
  const choice = value?.choices.includes(picked) ? picked : 'convert';
  const close = (saved: boolean): void => { workDialogs.set({}); done?.(saved); };
  const apply = (): void => {
    if (!value) return;
    const saved = applyLevelChange(app, { typeId, newLevel: level, choice, values }) !== undefined;
    // Refused: the reason is said over the question, which stays for another answer.
    if (saved) close(true);
  };
  const names = { root: ctx.levels[0]?.label ?? '' };
  return (
    <Dialog
      title={`${t('work.levelChange.title')}: ${value?.typeName ?? typeId}`} level="question" onClose={() => close(false)} wide testId="work-level-change"
      footer={<>
        <Button onClick={() => close(false)}>{t('work.levelChange.cancel')}</Button>
        <Button variant="primary" onClick={apply} disabled={!value || (!value.levelChanges && value.itemCount === 0)}><span data-autofocus>{t('work.levelChange.apply')}</span></Button>
      </>}
    >
      {newLevel === undefined && <label>
        {t('work.levelChange.newLevel')}{' '}
        <select value={level} onChange={(event) => setLevel(event.currentTarget.value)} data-testid="work-level-select">
          {ctx.levels.map((candidate) => <option key={candidate.key} value={candidate.key}>{candidate.label}</option>)}
        </select>
      </label>}
      {!impact.ok && <p>{app.say(impact.refusal)}</p>}
      {value && <div data-testid="work-level-question">
        {value.question.split('\n').filter((line) => line !== '').map((line) => <p key={line}>{line}</p>)}
        {value.itemCount > 0 && <>
          <p><strong>{t('work.level.ask.list', names)}</strong></p>
          <ul data-testid="work-level-plan">{value.projects.map((project) => <li key={project.projectId}>{project.plan}</li>)}</ul>
        </>}
        {value.facts.map((fact) => <p key={fact}>{fact}</p>)}
        {value.foot.map((line) => <p key={line}>{line}</p>)}
        {value.itemCount > 0 && <div role="radiogroup" aria-label={t('work.level.ask.choice')}>
          <p><strong>{t('work.level.ask.choice')}</strong></p>
          {value.choices.map((option) => (
            <label key={option} style={{ display: 'block' }}>
              <input type="radio" name="work-level-choice" checked={choice === option} onChange={() => setChoice(option)} /> {t(`work.levelChange.${option}`)}
            </label>
          ))}
        </div>}
      </div>}
    </Dialog>
  );
}

/** The overlay of the work feature: shows the dialog a command asked for. */
export function WorkDialogs(): JSX.Element | null {
  const [, refresh] = useState(0);
  useEffect(() => workDialogs.subscribe(() => refresh((n) => n + 1)), []);
  const { applyTemplate, levelChange, subset } = workDialogs.get();
  if (applyTemplate) return <ApplyTemplateDialog {...applyTemplate} onClose={() => workDialogs.set({})} />;
  if (subset) return <SubsetDialog ids={subset.ids} onClose={() => workDialogs.set({})} />;
  return levelChange ? <LevelChangeDialog key={levelChange.typeId} {...levelChange} /> : null;
}
