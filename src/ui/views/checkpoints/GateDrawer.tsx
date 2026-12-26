// The drawer of an approval gate: its criteria ticked in place, its
// approvers and their answers, the decision taken here — approve, approve
// with conditions, reject, defer — and the history of the decisions.
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { decideGate, gateView, offeredDecisions, type GateView } from '../../../application/checkpoints/approval';
import { checkpointOptions } from '../../../application/checkpoints/context';
import { createRecord, deleteRecords, updateRecord } from '../../../application/records/actions';
import type { ApprovalOptions } from '../../../domain/checkpoints/options';
import { parseDateEntry } from '../../../domain/util/dates';
import { Button, IconButton } from '../../kit/Button';
import { Drawer } from '../../kit/Drawer';
import { Field } from '../../kit/Field';
import { DateInput, TextInput } from '../../kit/inputs';
import { Pill, ProgressBar } from '../../kit/Pill';
import { Select } from '../../kit/Select';
import { useApp, useDataVersion } from '../../shell/app-context';
import { TemplateAnnouncer } from './Announcer';
import { checkpointUi, servicesOf, warn } from './state';
import { TemplateEditor } from './TemplateEditor';

export function CheckpointOverlays(): JSX.Element | null {
  const [, redraw] = useState(0);
  useEffect(() => checkpointUi.subscribe(() => redraw((n) => n + 1)), []);
  const state = checkpointUi.get();
  return (
    <>
      <TemplateAnnouncer />
      {state.templates ? <TemplateEditor onClose={() => checkpointUi.set({})} /> : state.gateId ? <GateDrawer key={state.gateId} gateId={state.gateId} /> : null}
    </>
  );
}

function GateDrawer({ gateId }: { gateId: string }): JSX.Element | null {
  const app = useApp();
  const { t, ws } = app;
  useDataVersion();
  const services = servicesOf(app);
  const options = checkpointOptions(ws).approval;
  const view = gateView(services, gateId);
  const close = (): void => checkpointUi.set({});
  useEffect(() => { if (!view) close(); });
  if (!options || !view) return null;
  const locked = ws.store.readOnly().on;
  const statusColor = ws.lists.values(options.statusList).find((value) => value.value === view.status)?.color;
  return (
    <Drawer
      title={view.name} eyebrow={t('gates.gate')} onClose={close} testId="gate-drawer" wide
      actions={<Button size="sm" variant="ghost" icon="open" onClick={() => { close(); app.openRecord(options.gate.entity, gateId); }}>{t('gates.open')}</Button>}
    >
      <div class="gate">
        <div class="gate__head">
          <Pill label={ws.lists.label(options.statusList, view.status)} color={statusColor} tone={view.passed ? 'green' : view.decided ? 'red' : 'accent'} />
          {view.date ? <span class="gate__date">{t('gates.target')} : {app.formats().date(view.date)}</span> : null}
          {options.blocking && !view.passed ? <span class="gate__blocks" data-testid="gate-blocks"><span aria-hidden="true">■</span> {t('gates.blocks')}</span> : null}
        </div>
        <Criteria view={view} options={options} locked={locked} />
        <Approvers view={view} options={options} locked={locked} />
        {locked ? null : <DecisionPanel view={view} />}
        <History view={view} options={options} />
      </div>
    </Drawer>
  );
}

function Criteria({ view, options, locked }: { view: GateView; options: ApprovalOptions; locked: boolean }): JSX.Element | null {
  const app = useApp();
  const { t, ws } = app;
  const [text, setText] = useState('');
  const spec = options.criteria;
  if (!spec) return null;
  const gesture = (what: 'Add' | 'Met' | 'Open' | 'Remove') => ({ label: t(`gates.gesture.criterion${what}`, { gate: view.name }) });
  const say = (result: { ok: boolean; refusal?: { code: string; message: string } }): void => { if (!result.ok && result.refusal) warn(app, result.refusal); };
  const add = (): void => {
    if (text.trim() === '') return;
    say(createRecord(ws.store, spec.entity, { [spec.fields.gate]: view.gate.id, [spec.fields.label]: text.trim() }, gesture('Add')) as never);
    setText('');
  };
  const { met, criteria } = view.progress;
  return (
    <section class="gate__section" data-testid="gate-criteria">
      <h3 class="gate__title">{t('gates.criteria')} <span class="gate__count">{t('gates.criteria.progress', { met, count: criteria })}</span></h3>
      {criteria > 0 ? <ProgressBar value={(met / criteria) * 100} tone={met === criteria ? 'green' : 'accent'} showValue={false} label={t('gates.criteria.progress', { met, count: criteria })} /> : <p class="gate__none">{t('gates.criteria.none')}</p>}
      <ul class="gate__list">
        {view.criteria.map((criterion) => (
          <li key={criterion.id} class="gate__row">
            <label class="gate__check">
              <input
                type="checkbox" checked={criterion[spec.fields.met] === true} disabled={locked}
                onChange={(event) => say(updateRecord(ws.store, spec.entity, criterion.id, { [spec.fields.met]: event.currentTarget.checked }, { gesture: gesture(event.currentTarget.checked ? 'Met' : 'Open') }) as never)}
              />
              <span>{String(criterion[spec.fields.label] ?? '')}</span>
            </label>
            {locked ? null : <IconButton icon="trash" label={t('gates.criteria.remove')} onClick={() => say(deleteRecords(ws.store, spec.entity, [criterion.id], gesture('Remove')) as never)} />}
          </li>
        ))}
      </ul>
      {locked ? null : (
        <div class="gate__add">
          <TextInput value={text} onInput={setText} placeholder={t('gates.criteria.add')} label={t('gates.criteria.add')} onKeyDown={(event) => { if (event.key === 'Enter') add(); }} />
          <Button size="sm" icon="plus" onClick={add} disabled={text.trim() === ''} data-testid="gate-add-criterion">{t('gates.criteria.add')}</Button>
        </div>
      )}
    </section>
  );
}

function Approvers({ view, options, locked }: { view: GateView; options: ApprovalOptions; locked: boolean }): JSX.Element | null {
  const app = useApp();
  const { t, ws } = app;
  const spec = options.approvers;
  if (!spec) return null;
  const personEntity = ws.store.entityDef(spec.entity)?.fields.find((field) => field.key === spec.fields.person)?.ref;
  const personName = (id: unknown): string => {
    const def = personEntity ? ws.store.entityDef(personEntity) : undefined;
    const rec = personEntity && typeof id === 'string' ? ws.store.table(personEntity).get(id) : undefined;
    return String((rec && def?.titleField ? rec[def.titleField] : undefined) ?? id ?? '');
  };
  const answers = ws.lists.values(spec.list).filter((value) => value.active !== false).map((value) => ({ value: value.value, label: ws.lists.label(spec.list, value.value), color: value.color }));
  const gesture = { label: t('gates.gesture.approver', { gate: view.name }) };
  const today = ws.clock().slice(0, 10);
  return (
    <section class="gate__section" data-testid="gate-approvers">
      <h3 class="gate__title">{t('gates.approvers')} <span class="gate__count">{t('gates.approvers.progress', { approved: view.progress.approved, count: view.progress.approvers })}</span></h3>
      {view.approvers.length === 0 ? <p class="gate__none">{t('gates.approvers.none')}</p> : null}
      <ul class="gate__list">
        {view.approvers.map((approver) => {
          const name = personName(approver[spec.fields.person]);
          return (
            <li key={approver.id} class="gate__row">
              <span class="gate__person">{name}{spec.fields.role && approver[spec.fields.role] ? <span class="gate__role"> · {String(approver[spec.fields.role])}</span> : null}</span>
              <span class="gate__answer">
                <Select
                  label={t('gates.approvers.answer', { name })} choices={answers} value={String(approver[spec.fields.decision] ?? '')} disabled={locked}
                  onChange={(value) => {
                    const patch: Record<string, unknown> = { [spec.fields.decision]: value };
                    if (spec.fields.decidedOn) patch[spec.fields.decidedOn] = value && !ws.lists.hasRole(spec.list, value, 'default') ? today : null;
                    const done = updateRecord(ws.store, spec.entity, approver.id, patch, { gesture });
                    if (!done.ok) warn(app, done.refusal);
                  }}
                />
              </span>
            </li>
          );
        })}
      </ul>
      {locked ? null : <Button size="sm" icon="plus" onClick={() => app.openCreate(spec.entity, { [spec.fields.gate]: view.gate.id }, [spec.fields.gate])} data-testid="gate-add-approver">{t('gates.approvers.add')}</Button>}
    </section>
  );
}

function DecisionPanel({ view }: { view: GateView }): JSX.Element {
  const app = useApp();
  const { t } = app;
  const services = servicesOf(app);
  const [comment, setComment] = useState('');
  const [date, setDate] = useState('');
  const offered = offeredDecisions(services, view.gate.id);
  const asksDate = offered.some((entry) => entry.decision.asksDate);
  const decide = (key: string): void => {
    const label = t(`gates.decision.${key}`);
    const done = decideGate(services, { gateId: view.gate.id, decision: key, comment, date: date.trim() === '' ? undefined : parseDateEntry(date.trim()) }, t('gates.gesture.decide', { decision: label }));
    if (!done.ok) { warn(app, done.refusal); return; }
    app.notifier.note(t('gates.decided', { decision: label }));
    setComment('');
    setDate('');
  };
  return (
    <section class="gate__section gate__decision" data-testid="gate-decision">
      <h3 class="gate__title">{t('gates.decision')}</h3>
      <Field id="gate-comment" label={t('gates.decision.comment')}>
        <TextInput id="gate-comment" value={comment} onInput={setComment} multiline />
      </Field>
      {asksDate ? <Field id="gate-date" label={t('gates.decision.date')}><DateInput id="gate-date" value={date} onInput={setDate} /></Field> : null}
      <div class="gate__buttons">
        {offered.map(({ decision, problem }) => (
          <Button
            key={decision.key} data-testid={`gate-decide-${decision.key}`}
            variant={decision.role === 'approved' ? 'primary' : decision.role === 'rejected' ? 'danger' : 'secondary'}
            // A decision that cannot be taken says why; a missing comment is said when it is tried.
            disabled={problem && problem.code !== 'GATE_COMMENT_REQUIRED' ? app.say(problem) : false}
            onClick={() => decide(decision.key)}
          >{t(`gates.decision.${decision.key}`)}</Button>
        ))}
      </div>
    </section>
  );
}

function History({ view, options }: { view: GateView; options: ApprovalOptions }): JSX.Element | null {
  const app = useApp();
  const { t } = app;
  const spec = options.history;
  if (!spec) return null;
  const conditions = options.gate.fields.conditions ? String(view.gate[options.gate.fields.conditions] ?? '') : '';
  return (
    <section class="gate__section" data-testid="gate-history">
      {conditions !== '' ? <><h3 class="gate__title">{t('gates.conditions')}</h3><p class="gate__conditions">{conditions}</p></> : null}
      <h3 class="gate__title">{t('gates.history')}</h3>
      {view.history.length === 0 ? <p class="gate__none">{t('gates.history.none')}</p> : (
        <ol class="gate__history">
          {[...view.history].reverse().map((entry) => (
            <li key={entry.id}>
              <div class="gate__history-line">{t('gates.history.line', {
                date: app.formats().date(String(entry[spec.fields.on] ?? '') as never), by: String(entry[spec.fields.by] ?? ''),
                decision: app.t(`gates.decision.${String(entry[spec.fields.decision])}`),
              })}</div>
              {entry[spec.fields.comment] ? <div class="gate__history-comment">{String(entry[spec.fields.comment])}</div> : null}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
