// The lifecycle strip of a project: its steps in order, each with its state.
// A default driven by the pack (features.lifecycle.stepEntity); a pack with a
// richer lifecycle plugs its own component into the slot.
import type { JSX } from 'preact';
import { containerField, orderBySort, recordTitle, sortFieldOf, nounOf } from '../../domain/records';
import { Icon } from '../kit/icons';
import { useApp, useDataVersion } from './app-context';

export function LifecycleStrip({ projectId }: { projectId: string }): JSX.Element | null {
  const app = useApp();
  useDataVersion();
  const { ws, t } = app;
  const feature = ws.config.feature<{ stepEntity?: string }>('lifecycle');
  const def = feature?.stepEntity ? ws.store.entityDef(feature.stepEntity) : undefined;
  if (!def) return null;
  const container = containerField(def, app.projectEntity);
  if (!container) return null;
  const steps = orderBySort(
    ws.store.table(def.key).find(container, projectId).filter((rec) => !ws.store.isHidden(def.key, rec.id)), sortFieldOf(def)?.key,
  );
  const statusField = def.fields.find((field) => field.kind === 'list' && field.key === 'status');
  const ids = steps.map((step) => step.id);
  return (
    <nav class="lifecycle" aria-label={t('shell.lifecycle')} data-testid="lifecycle">
      {steps.length === 0 ? <span class="lifecycle__empty">{t('shell.lifecycleEmpty', { items: nounOf(def.labelPlural) })}</span> : null}
      <ol class="lifecycle__steps">
        {steps.map((step, index) => {
          const status = statusField ? step[statusField.key] : undefined;
          const listId = statusField?.list ?? '';
          const done = statusField ? ws.lists.hasRole(listId, status, 'done') : false;
          const closed = statusField ? ws.lists.hasRole(listId, status, 'closed') : false;
          const started = !closed && statusField ? !ws.lists.hasRole(listId, status, 'default') : false;
          const state = done ? 'done' : started ? 'current' : 'todo';
          return (
            <li key={step.id} class={`lifecycle__step lifecycle__step--${state}`}>
              <button type="button" class="lifecycle__button" aria-current={state === 'current' ? 'step' : undefined} onClick={() => app.openRecord(def.key, step.id, ids)}>
                <span class="lifecycle__mark" aria-hidden="true">{done ? <Icon name="check" size="sm" /> : index + 1}</span>
                <span class="lifecycle__texts">
                  <span class="lifecycle__name">{recordTitle(def, step)}</span>
                  {statusField ? <span class="lifecycle__state">{ws.lists.label(listId, status)}</span> : null}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
