// The guided change of level of a type (R-SCH-53): the new level, what it
// entails project by project, the answer (convert, delete, leave), then the
// report. Everything it writes is one gesture: one undo brings it back.
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { changeTypeLevel, levelImpact } from '../../../application/work/level-change';
import { contextOf } from '../../../application/work/context';
import type { LevelChoice } from '../../../domain/work/levelchange';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { useApp } from '../../shell/app-context';
import { workDialogs } from './state';
import { SubsetDialog } from './SubsetDialog';

function LevelChangeDialog({ typeId, onClose }: { typeId: string; onClose(): void }): JSX.Element | null {
  const app = useApp();
  const ctx = contextOf(app.ws);
  const type = ctx?.options.types ? ctx.reader.table(ctx.options.types.entity).get(typeId) : undefined;
  const levelField = ctx?.options.types?.fields.level;
  const current = String((levelField ? type?.[levelField] : undefined) ?? ctx?.levels[0]?.key ?? '');
  const [level, setLevel] = useState(ctx?.levels.find((candidate) => candidate.key !== current)?.key ?? current);
  const [choice, setChoice] = useState<LevelChoice>('convert');
  if (!ctx || !type) return null;
  const impact = levelImpact(app.ws, typeId, level);
  const value = impact.ok ? impact.value : undefined;
  const apply = (): void => {
    const result = changeTypeLevel(app.ws, { typeId, newLevel: level, choice: value?.choices.includes(choice) ? choice : 'convert' });
    onClose();
    if (!result.ok) { app.notifier.note(app.say(result.refusal), { level: 'warning' }); return; }
    void app.notifier.report(app.t('work.levelChange.title'), [result.value.log, ...result.value.lines, ...result.value.refused].join('\n'));
  };
  return (
    <Dialog
      title={`${app.t('work.levelChange.title')}: ${value?.typeName ?? typeId}`} level="question" onClose={onClose} wide testId="work-level-change"
      footer={<>
        <Button onClick={onClose}>{app.t('work.levelChange.cancel')}</Button>
        <Button variant="primary" onClick={apply} disabled={!value}><span data-autofocus>{app.t('work.levelChange.apply')}</span></Button>
      </>}
    >
      <label>
        {app.t('work.levelChange.newLevel')}{' '}
        <select value={level} onChange={(event) => setLevel((event.target as HTMLSelectElement).value)} data-testid="work-level-select">
          {ctx.levels.map((candidate) => <option key={candidate.key} value={candidate.key}>{candidate.label}</option>)}
        </select>
      </label>
      {!impact.ok && <p>{app.say(impact.refusal)}</p>}
      {value && value.itemCount === 0 && <p>{app.t('work.levelChange.none')}</p>}
      {value && value.itemCount > 0 && <>
        <p>{app.t('work.levelChange.items', { items: value.itemCount, level: value.from.label, subItems: value.subItemCount })}</p>
        <ul>{value.projects.map((project) => <li key={project.projectId}>{project.plan}</li>)}</ul>
        {value.milestones.length > 0 && <p>{app.t('work.levelChange.milestones', { names: value.milestones.join(', ') })}</p>}
        {value.reservedElements > 0 && <p>{app.t('work.levelChange.reserved', { count: value.reservedElements })}</p>}
        {value.ownLinks > 0 && <p>{app.t('work.levelChange.ownLinks', { count: value.ownLinks })}</p>}
        <div role="radiogroup">
          {value.choices.map((option) => (
            <label key={option} style={{ display: 'block' }}>
              <input type="radio" name="work-level-choice" checked={choice === option} onChange={() => setChoice(option)} /> {app.t(`work.levelChange.${option}`)}
            </label>
          ))}
        </div>
      </>}
    </Dialog>
  );
}

/** The overlay of the work feature: shows the dialog a command asked for. */
export function WorkDialogs(): JSX.Element | null {
  const [, refresh] = useState(0);
  useEffect(() => workDialogs.subscribe(() => refresh((n) => n + 1)), []);
  const { levelChange, subset } = workDialogs.get();
  if (subset) return <SubsetDialog ids={subset.ids} onClose={() => workDialogs.set({})} />;
  return levelChange ? <LevelChangeDialog typeId={levelChange.typeId} onClose={() => workDialogs.set({})} /> : null;
}
