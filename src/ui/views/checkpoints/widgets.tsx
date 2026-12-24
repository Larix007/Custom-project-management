// The checkpoints on a dashboard, from the same queries as the views: the
// derived checkpoints late or due soon, and the approval gates to decide.
import type { JSX } from 'preact';
import { gatesOfProject } from '../../../application/checkpoints/approval';
import { checkpointOptions } from '../../../application/checkpoints/context';
import { readDerived } from '../../../application/checkpoints/derived';
import { Pill } from '../../kit/Pill';
import { useApp, useDataVersion } from '../../shell/app-context';
import type { WidgetProps } from '../../shell/plugins';
import { checkpointUi, servicesOf } from './state';

const SHOWN = 6;

export function CheckpointsWidget({ projectId }: WidgetProps): JSX.Element {
  const app = useApp();
  useDataVersion();
  const { t } = app;
  const derived = readDerived(servicesOf(app), { projectId });
  const rows = (derived?.rows ?? []).filter((row) => row.state === 'late' || row.state === 'soon');
  if (rows.length === 0) return <p class="widget__empty" data-testid="checkpoints-widget">{t(derived ? 'checkpoints.widget.none' : 'checkpoints.empty')}</p>;
  return (
    <ul class="checkpoints-widget" data-testid="checkpoints-widget">
      {rows.slice(0, SHOWN).map((row) => (
        <li key={row.key} class="checkpoints-widget__line">
          <Pill label={t(`checkpoints.state.${row.state}`)} tone={row.state === 'late' ? 'red' : 'orange'} />
          <span class="checkpoints-widget__name">{row.project} · {row.def.name}{row.line ? ` · ${row.line}` : ''}</span>
          <span class="checkpoints-widget__date">{row.date ? app.formats().date(row.date) : ''}</span>
        </li>
      ))}
    </ul>
  );
}

export function GatesWidget({ projectId }: WidgetProps): JSX.Element {
  const app = useApp();
  useDataVersion();
  const { t, ws } = app;
  const options = checkpointOptions(ws).approval;
  const services = servicesOf(app);
  const projects = projectId ? [projectId] : ws.store.table(app.projectEntity).all().filter((rec) => !ws.store.isHidden(app.projectEntity, rec.id)).map((rec) => rec.id);
  const gates = options ? projects.flatMap((id) => gatesOfProject(services, id)).filter((gate) => !gate.decided) : [];
  if (!options || gates.length === 0) return <p class="widget__empty" data-testid="gates-widget">{t('gates.widget.none')}</p>;
  return (
    <ul class="checkpoints-widget" data-testid="gates-widget">
      {gates.slice(0, SHOWN).map((gate) => (
        <li key={gate.gate.id}>
          <button type="button" class="checkpoints-widget__line checkpoints-widget__line--button" onClick={() => checkpointUi.set({ gateId: gate.gate.id })}>
            <Pill label={ws.lists.label(options.statusList, gate.status)} tone={gate.progress.ready && gate.progress.criteria > 0 ? 'accent' : 'neutral'} />
            <span class="checkpoints-widget__name">{gate.name}</span>
            <span class="checkpoints-widget__date">{gate.date ? app.formats().date(gate.date) : ''}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
