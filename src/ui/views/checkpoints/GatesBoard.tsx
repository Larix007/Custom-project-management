// The lifecycle of a project with its approval gates: the board (view kind
// "gates": each phase, then the gates that close it) and the strip of the
// project header. A gate opens its drawer; a phase held by a gate says so.
import type { JSX } from 'preact';
import { gatesOfProject, heldBy, stepsOfProject, type GateView } from '../../../application/checkpoints/approval';
import { checkpointOptions } from '../../../application/checkpoints/context';
import { lifecycleOf } from '../../../domain/checkpoints/approval';
import type { Rec } from '../../../domain/model/records';
import { recordTitle } from '../../../domain/records';
import { Button } from '../../kit/Button';
import { EmptyState } from '../../kit/EmptyState';
import { Icon } from '../../kit/icons';
import { Pill } from '../../kit/Pill';
import { useApp, useDataVersion } from '../../shell/app-context';
import type { ViewProps } from '../../shell/plugins';
import { checkpointUi, servicesOf } from './state';

function useLifecycle(projectId: string) {
  const app = useApp();
  useDataVersion();
  const services = servicesOf(app);
  const options = checkpointOptions(app.ws).approval;
  const steps = options ? stepsOfProject(services, projectId) : [];
  const gates = options ? gatesOfProject(services, projectId) : [];
  return { app, services, options, steps, gates, entries: lifecycleOf(steps, gates) };
}

const gateTone = (gate: GateView): 'green' | 'red' | 'accent' | 'neutral' => (gate.passed ? 'green' : gate.decided ? 'red' : gate.progress.ready && gate.progress.criteria > 0 ? 'accent' : 'neutral');

function GateChip({ gate, statusList }: { gate: GateView; statusList: string }): JSX.Element {
  const app = useApp();
  const { t, ws } = app;
  return (
    <button type="button" class={`gate-chip gate-chip--${gateTone(gate)}`} data-testid={`gate-chip-${gate.gate.id}`} onClick={() => checkpointUi.set({ gateId: gate.gate.id })} title={t('gates.open')}>
      <span class="gate-chip__mark" aria-hidden="true">{gate.passed ? <Icon name="check" size="sm" /> : '◆'}</span>
      <span class="gate-chip__texts">
        <span class="gate-chip__name">{gate.name}</span>
        <span class="gate-chip__state">
          {ws.lists.label(statusList, gate.status)}
          {gate.progress.criteria > 0 && !gate.decided ? ` · ${t('gates.criteria.progress', { met: gate.progress.met, count: gate.progress.criteria })}` : ''}
        </span>
      </span>
    </button>
  );
}

/** The strip of the project header: the gates in the order of the lifecycle, each one click from its drawer. */
export function GateStrip({ projectId }: { projectId: string }): JSX.Element | null {
  const { app, options, gates, entries } = useLifecycle(projectId);
  if (!options || gates.length === 0) return null;
  return (
    <nav class="gate-strip" aria-label={app.t('gates.strip')} data-testid="gate-strip">
      <span class="gate-strip__label">{app.t('gates.title')}</span>
      {entries.map((entry) => (entry.kind === 'gate' ? <GateChip key={entry.gate.gate.id} gate={entry.gate} statusList={options.statusList} /> : null))}
    </nav>
  );
}

/** The board: one column per phase, with its state, what holds it, and its gates. */
export function GatesBoard({ projectId }: ViewProps): JSX.Element {
  const { app, services, options, steps, gates } = useLifecycle(projectId);
  const { t, ws } = app;
  if (!options) return <EmptyState icon="list" title={t('gates.board.empty')} />;
  const phases = options.phases;
  const stepDef = phases ? ws.store.entityDef(phases.entity) : undefined;
  const locked = ws.store.readOnly().on;
  const known = new Set(steps.map((step) => step.id));
  const loose = gates.filter((gate) => !known.has(gate.step));
  const addGate = (step?: Rec): void => app.openCreate(options.gate.entity, { [options.gate.fields.project]: projectId, ...(step && options.gate.fields.phase ? { [options.gate.fields.phase]: step.id } : {}) }, [options.gate.fields.project]);
  const column = (key: string, title: JSX.Element | string, body: JSX.Element, step?: Rec): JSX.Element => (
    <section key={key} class="gates-board__column" data-testid={`gates-column-${key}`}>
      <header class="gates-board__head">{title}</header>
      {body}
      {locked ? null : <Button size="sm" variant="ghost" icon="plus" onClick={() => addGate(step)} data-testid="gates-add-gate">{t('gates.board.addGate')}</Button>}
    </section>
  );
  const chips = (list: GateView[]): JSX.Element => (list.length === 0 ? <p class="gates-board__none">{t('gates.board.noGate')}</p> : <div class="gates-board__gates">{list.map((gate) => <GateChip key={gate.gate.id} gate={gate} statusList={options.statusList} />)}</div>);
  if (steps.length === 0 && gates.length === 0) {
    return (
      <EmptyState icon="list" title={t('gates.board.empty')}>
        {locked || !phases ? null : <Button icon="plus" onClick={() => app.openCreate(phases.entity, { [phases.fields.project]: projectId }, [phases.fields.project])} data-testid="gates-add-phase">{t('gates.board.addPhase')}</Button>}
        {locked ? null : app.menu(['templates.addSteps'], { project: projectId }).map((item) => (item.kind === 'command' && item.enabled ? <Button key={item.id} icon="templates" onClick={() => void app.run(item.id, { project: projectId })} data-testid={`empty-${item.id}`}>{item.label}</Button> : null))}
        {locked ? null : <Button icon="plus" onClick={() => addGate()}>{t('gates.board.addGate')}</Button>}
      </EmptyState>
    );
  }
  // The commands of the project that belong with its lifecycle (keep it as a template…), when the pack offers them.
  const actions = app.menu(['templates.addSteps', 'templates.saveProject'], { project: projectId });
  return (
    <div class="gates-board" data-testid="gates-board">
      {actions.length > 0 ? (
        <div class="gates-board__actions">
          {actions.map((item) => (item.kind === 'command' ? (
            <Button key={item.id} size="sm" icon="templates" disabled={item.enabled ? false : item.reason ?? true} onClick={() => void app.run(item.id, { project: projectId })} data-testid={`action-${item.id}`}>{item.label}</Button>
          ) : null))}
        </div>
      ) : null}
      <div class="gates-board__columns">
      {loose.length > 0 ? column('none', t('gates.board.before'), chips(loose)) : null}
      {steps.map((step, index) => {
        const status = phases ? step[phases.fields.status] : undefined;
        const held = heldBy(services, projectId, step.id);
        const title = (
          <>
            <button type="button" class="gates-board__step" onClick={() => phases && app.openRecord(phases.entity, step.id, steps.map((other) => other.id))}>
              <span class="gates-board__index">{index + 1}</span>
              <span class="gates-board__name">{stepDef ? recordTitle(stepDef, step) : step.id}</span>
            </button>
            {phases ? <Pill label={ws.lists.label(phases.statusList, status)} color={ws.lists.values(phases.statusList).find((value) => value.value === status)?.color} /> : null}
            {held ? <p class="gates-board__held" data-testid={`gates-held-${step.id}`}><Icon name="lock" size="sm" /> {t('gates.board.held', { gate: held.name })}</p> : null}
          </>
        );
        return column(step.id, title, chips(gates.filter((gate) => gate.step === step.id)), step);
      })}
      {locked || !phases ? null : (
        <div class="gates-board__more"><Button size="sm" variant="ghost" icon="plus" data-testid="gates-add-phase" onClick={() => app.openCreate(phases.entity, { [phases.fields.project]: projectId }, [phases.fields.project])}>{t('gates.board.addPhase')}</Button></div>
      )}
      </div>
    </div>
  );
}
