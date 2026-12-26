// The windows of the adjustments (F-BUD-26..31): a total typed with its notes,
// its type when the cell does not tell it, and its reason; the window of an
// adjustment of the computed total (typed again, removed, recalculated); the
// list of the totals typed of a project with their drift.
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { saveSubtotal } from '../../../application/budget-adjust/group';
import { adjustmentList, offTargetNoticeOf, recalculate, recalculateAll, type AdjustmentLine } from '../../../application/budget-adjust/overview';
import { editQuestion, removeTotal, saveEdit, type AdjustOutcome } from '../../../application/budget-adjust/total';
import { formatCents } from '../../../domain/util/money';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { Field } from '../../kit/Field';
import { DataGrid, type GridColumn } from '../../kit/grid';
import { TextInput } from '../../kit/inputs';
import { Select } from '../../kit/Select';
import { useApp } from '../../shell/app-context';
import type { App } from '../../shell/app-model';
import { adjustDialogs, servicesOf, type AdjustDialogState } from './state';

const undoOf = (app: App) => ({ label: app.t('shell.undo'), run: () => void app.run('core.undo') });

/** Says what a gesture answered; true when it is done. */
function tell(app: App, outcome: AdjustOutcome<unknown>, title: string): boolean {
  if (outcome.kind === 'refused') { void app.notifier.inform(outcome.message, { level: 'warning', title }); return false; }
  if (outcome.kind === 'done' && outcome.note) app.notifier.note(outcome.note, outcome.changed ? { action: undoOf(app) } : {});
  return outcome.kind === 'done';
}

function AskDialog({ ask, onClose }: { ask: NonNullable<AdjustDialogState['ask']>; onClose(): void }): JSX.Element {
  const app = useApp();
  const services = servicesOf(app);
  const { window: w, cell } = ask;
  const types = 'types' in w ? w.types : [];
  const [type, setType] = useState<string | null>('types' in w ? w.type : null);
  const [reason, setReason] = useState('reason' in w ? w.reason : '');
  const save = (): void => { if (tell(app, saveSubtotal(services, cell, { type: type ?? undefined, reason }), w.title)) onClose(); };
  return (
    <Dialog
      title={w.title} onClose={onClose} testId="adjust-ask"
      footer={<><Button onClick={onClose}>{services.i18n.t('adjust.dialog.cancel')}</Button><Button variant="primary" onClick={save} data-testid="adjust-ask-save">{w.okCaption}</Button></>}
    >
      <div class="stack">
        {w.notes.map((note, index) => <p key={index} class="adjust-note" data-testid="adjust-ask-note">{note}</p>)}
        {types.length > 0 && 'typeLabel' in w ? (
          <Field id="adjust-type" label={w.typeLabel} required>
            <Select id="adjust-type" label={w.typeLabel} choices={types.map((value) => ({ value, label: value }))} value={type} onChange={setType} required />
          </Field>
        ) : null}
        {w.asksReason ? (
          <Field id="adjust-reason" label={services.i18n.t('adjust.ADJ_REASON')} required>
            <TextInput id="adjust-reason" value={reason} onInput={setReason} multiline autoFocus required />
          </Field>
        ) : null}
      </div>
    </Dialog>
  );
}

function EditDialog({ projectId, id, onClose }: { projectId: string; id: string; onClose(): void }): JSX.Element | null {
  const app = useApp();
  const services = servicesOf(app);
  const asked = editQuestion(services, projectId, id);
  const w = asked.kind === 'ask' ? asked.window : undefined;
  const [target, setTarget] = useState(w?.target ?? '');
  const [reason, setReason] = useState(w?.reason ?? '');
  useEffect(() => { if (asked.kind !== 'ask') { tell(app, asked, services.i18n.t('adjust.facts.title')); onClose(); } }, [asked.kind]);
  if (!w) return null;
  const done = (outcome: AdjustOutcome<unknown>): void => { if (tell(app, outcome, w.title)) onClose(); };
  const remove = async (): Promise<void> => { if (await app.notifier.confirm(w.removeQuestion, { title: w.title })) done(removeTotal(services, projectId, id)); };
  const locked = w.locked !== '';
  return (
    <Dialog
      title={w.title} onClose={onClose} testId="adjust-edit"
      footer={(
        <>
          <Button onClick={() => void remove()} disabled={locked ? w.locked : false} data-testid="adjust-edit-remove">{services.i18n.t('adjust.ADJ_REMOVE')}</Button>
          {w.drift ? <Button onClick={() => done(recalculate(services, projectId, id))} disabled={locked ? w.locked : false} title={w.drift} data-testid="adjust-edit-recalculate">{services.i18n.t('adjust.list.recalculate')}</Button> : null}
          <Button onClick={onClose}>{services.i18n.t('adjust.dialog.cancel')}</Button>
          <Button variant="primary" onClick={() => done(saveEdit(services, projectId, id, target, reason))} disabled={locked ? w.locked : false} data-testid="adjust-edit-save">{services.i18n.t('adjust.ADJ_SAVE')}</Button>
        </>
      )}
    >
      <div class="stack">
        {w.notes.map((note, index) => <p key={index} class="adjust-note">{note}</p>)}
        {w.drift ? <p class="adjust-drift" role="status" data-testid="adjust-edit-drift">{w.drift}</p> : null}
        {locked ? <p class="muted">{w.locked}</p> : null}
        <Field id="adjust-target" label={w.fieldLabel} locked={locked}>
          <TextInput id="adjust-target" value={target} onInput={setTarget} readOnly={locked} />
        </Field>
        <Field id="adjust-edit-reason" label={services.i18n.t('adjust.ADJ_REASON')} required locked={locked}>
          <TextInput id="adjust-edit-reason" value={reason} onInput={setReason} multiline readOnly={locked} required />
        </Field>
      </div>
    </Dialog>
  );
}

function ListDialog({ projectId, onClose }: { projectId: string; onClose(): void }): JSX.Element {
  const app = useApp();
  const services = servicesOf(app);
  const t = services.i18n.t;
  const [, refresh] = useState(0);
  useEffect(() => app.ws.store.subscribe(() => refresh((n) => n + 1)), []);
  const lines = adjustmentList(services, projectId);
  const off = lines.filter((line) => line.drift !== 0);
  const notice = offTargetNoticeOf(services, projectId);
  const money = (cents: number | null): string => (cents === null ? '' : formatCents(cents, { group: ',' }));
  const run = (outcome: AdjustOutcome<unknown>): void => { tell(app, outcome.kind === 'done' && outcome.changed && !outcome.note ? { ...outcome, note: t('adjust.list.recalculated') } : outcome, t('adjust.list.title')); };
  const amount = (id: string, pick: (line: AdjustmentLine) => number | null): GridColumn<AdjustmentLine> =>
    ({ id, title: t(`adjust.list.${id}`), kind: 'money', width: 120, value: pick, text: (line) => money(pick(line)) });
  const columns: GridColumn<AdjustmentLine>[] = [
    { id: 'month', title: t('adjust.list.month'), kind: 'text', width: 110, value: (line) => line.month, text: (line) => line.monthLabel },
    { id: 'where', title: t('adjust.list.where'), kind: 'text', width: 260, value: (line) => (line.kind === 'total' ? line.where : `${line.where} (${line.scenario})`) },
    amount('amount', (line) => line.amount), amount('target', (line) => line.target), amount('now', (line) => line.now),
    {
      id: 'drift', title: t('adjust.list.drift'), kind: 'money', width: 120, value: (line) => line.drift,
      text: (line) => (line.drift === 0 ? t('adjust.list.onTarget') : `${line.drift > 0 ? '+' : ''}${money(line.drift)}`),
      render: (_line, text) => <span data-testid="adjust-drift">{text}</span>,
    },
    { id: 'reason', title: t('adjust.list.reason'), kind: 'text', width: 200, value: (line) => line.reason },
    { id: 'by', title: t('adjust.list.by'), kind: 'text', width: 130, value: (line) => line.by },
  ];
  return (
    <Dialog
      title={t('adjust.list.title')} onClose={onClose} wide testId="adjust-list"
      footer={(
        <>
          {off.length > 0 ? <Button onClick={() => run(recalculateAll(services, projectId))} data-testid="adjust-recalculate-all">{t('adjust.list.recalculateAll', { count: off.length })}</Button> : null}
          <Button variant="primary" onClick={onClose}><span data-autofocus>{t('adjust.dialog.close')}</span></Button>
        </>
      )}
    >
      <div class="stack">
        {notice ? <p class="adjust-drift" role="status" data-testid="adjust-notice">{notice}</p> : null}
        {lines.length === 0 ? <p class="muted" data-testid="adjust-list-empty">{t('adjust.list.empty')}</p> : (
          // The adjustments are a table like another (principle B): sorted, filtered, searched, copied, exported; the gestures stay on each row.
          <DataGrid<AdjustmentLine>
            testId="adjust-table" label={t('adjust.list.title')} columns={columns} rows={lines} rowId={(line) => line.id} selectable={false}
            embedded stateKey="budget.adjustments" features={{ fill: false }} rowClass={(line) => (line.drift !== 0 ? 'adjust-row adjust-row--off' : 'adjust-row')}
            format={(line, column) => (column.id === 'drift' && line.drift !== 0 ? { tone: 'warn', label: t('adjust.list.drift') } : undefined)}
            rowActionsShown="always" rowActionsWidth={190}
            rowActions={(line) => (
              <>
                {line.drift !== 0 ? <Button size="sm" onClick={() => run(recalculate(services, projectId, line.id))} data-testid="adjust-recalculate">{t('adjust.list.recalculate')}</Button> : null}
                {line.kind === 'total' ? <Button size="sm" onClick={() => adjustDialogs.set({ edit: { projectId, id: line.id, fromList: true } })} data-testid="adjust-open">{t('adjust.list.open')}</Button> : null}
              </>
            )}
          />
        )}
        <p class="muted">{t('adjust.list.hint')}</p>
      </div>
    </Dialog>
  );
}

/** The overlay of the adjustments: shows the window a cell or a command asked for. */
export function AdjustDialogs(): JSX.Element | null {
  const [, refresh] = useState(0);
  useEffect(() => adjustDialogs.subscribe(() => refresh((n) => n + 1)), []);
  const { ask, edit, list } = adjustDialogs.get();
  const close = (): void => adjustDialogs.set({});
  if (ask) return <AskDialog key={`${ask.window.title}|${String(ask.cell.typed)}`} ask={ask} onClose={close} />;
  if (edit) return <EditDialog key={edit.id} projectId={edit.projectId} id={edit.id} onClose={() => adjustDialogs.set(edit.fromList ? { list: { projectId: edit.projectId } } : {})} />;
  if (list) return <ListDialog projectId={list.projectId} onClose={close} />;
  return null;
}
