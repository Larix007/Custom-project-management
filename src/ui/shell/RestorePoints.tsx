// The "Points de restauration" list: the whole workspaces set aside before an
// import or before another workspace was started. Shown in the history panel
// and on the first-run screen, where a workspace left can be taken back.
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { Environment } from '../../application/ports/environment';
import type { RestorePoint } from '../../application/ports/storage';
import { listRestorePoints } from '../../application/workspace/restore-points';
import { Button } from '../kit/Button';
import type { Translate } from '../kit/context';
import { exactTime } from './history-model';

export interface RestorePointsProps {
  env: Pick<Environment, 'restorePoints'>;
  t: Translate;
  /** Restores the point; resolves with what went wrong, if anything. */
  onRestore(id: string): Promise<string | void>;
  /** Erases the point for good (asked and confirmed by the command itself). Absent: not offered. */
  onErase?(id: string): Promise<unknown>;
  /** Takes a point of the workspace as it is now. Absent: not offered. */
  onTake?(): Promise<unknown>;
  /** Shown only when there is at least one point (first-run screen). */
  quiet?: boolean;
}

export function RestorePoints({ env, t, onRestore, onErase, onTake, quiet }: RestorePointsProps): JSX.Element | null {
  const [points, setPoints] = useState<RestorePoint[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const load = (): Promise<void> => listRestorePoints(env).then(setPoints, () => setPoints([]));
  useEffect(() => {
    void load();
  }, [env]);
  const act = (gesture: () => Promise<string | void | unknown>) => (): void => {
    if (busy) return;
    setBusy(true);
    setProblem('');
    void gesture().then(
      (said) => {
        setBusy(false);
        if (typeof said === 'string' && said.length > 0) setProblem(said);
        void load();
      },
      (error: unknown) => {
        setBusy(false);
        setProblem(error instanceof Error ? error.message : String(error));
      },
    );
  };
  if (points === null || (quiet && points.length === 0)) return null;
  return (
    <section class="points" data-testid="restore-points" aria-busy={busy}>
      {quiet ? <h2 class="points__title">{t('history.points')}</h2> : null}
      <p class="muted">{t('history.pointsLead')}</p>
      {problem ? <p class="points__problem" role="alert">{problem}</p> : null}
      {onTake ? <Button icon="save" disabled={busy} onClick={act(onTake)} data-testid="restore-point-take">{t('history.pointTake')}</Button> : null}
      {points.length === 0 ? <p class="muted" data-testid="restore-points-none">{t('history.pointsNone')}</p> : (
        <ul class="points__list">
          {points.map((point) => (
            <li key={point.id} class="points__point" data-testid="restore-point" data-reason={point.reason}>
              <div class="points__what">
                <strong>{t(`history.reason.${point.reason}`)}</strong>
                <span class="muted">
                  {t('history.point', { day: exactTime(point.takenOn), records: point.records, gestures: point.gestures })}
                  {point.takenBy ? ` · ${t('history.pointBy', { user: point.takenBy })}` : ''}
                </span>
              </div>
              <Button size="sm" icon="restore" disabled={busy} onClick={act(() => onRestore(point.id))} data-testid="restore-point-restore">{t('history.pointRestore')}</Button>
              {onErase ? (
                <Button size="sm" variant="ghost" icon="trash" disabled={busy} onClick={act(() => onErase(point.id))} aria-label={t('history.pointDelete')} title={t('history.pointDelete')} data-testid="restore-point-erase" />
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
