// The dialogs of the referential screens: where a record is used, replace it
// everywhere, paste a list, import / export a referential, verify the
// configuration and apply the fixes proposed. Every write is ONE gesture.
import type { JSX } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { applyFixes, fixText, issueText, reportText, runChecks } from '../../../application/referentials/checks';
import { mergeRecords, recordUsage } from '../../../application/referentials/merge';
import { createFromList, pasteLabels, pasteProfile } from '../../../application/referentials/paste';
import { exportReferential, importReferential } from '../../../application/referentials/transfer';
import { isActiveRecord, recordTitle } from '../../../domain/records/policy';
import type { CheckFix } from '../../../domain/referentials/checks';
import { usageTotal } from '../../../domain/referentials/usage';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { Field } from '../../kit/Field';
import { DataGrid, type GridColumn } from '../../kit/grid';
import { Select } from '../../kit/Select';
import { useApp, useDataVersion } from '../../shell/app-context';
import { referentialDialogs, type ReferentialDialogState } from './state';

type UsageLine = ReturnType<typeof recordUsage>[number];

const close = (): void => referentialDialogs.set({});

function UsageList({ entity, id }: { entity: string; id: string }): JSX.Element {
  const app = useApp();
  const lines = recordUsage(app.ws, entity, id);
  if (lines.length === 0) return <p class="dialog__text" data-testid="usage-none">{app.t('referentials.usage.none')}</p>;
  const columns: GridColumn<UsageLine>[] = [
    { id: 'where', title: app.t('referentials.usage.col.where'), kind: 'text', width: 180, value: (line) => line.entityLabel },
    { id: 'field', title: app.t('referentials.usage.col.field'), kind: 'text', width: 160, value: (line) => line.fieldLabel },
    {
      id: 'count', title: app.t('referentials.usage.col.count'), kind: 'integer', width: 110, value: (line) => line.ids.length,
      text: (line) => `${line.ids.length}${line.hidden > 0 ? ` ${app.t('referentials.usage.deleted', { count: line.hidden })}` : ''}`,
    },
    {
      id: 'records', title: app.t('referentials.usage.col.records'), kind: 'text', width: 320,
      value: (line) => `${line.titles.join(', ')}${line.ids.length > line.titles.length ? ` ${app.t('referentials.usage.more', { count: line.ids.length - line.titles.length })}` : ''}`,
    },
  ];
  return (
    // Where a record is used is a table like another (principle B): sorted, filtered, searched, copied, exported.
    <DataGrid<UsageLine>
      testId="usage-table" label={app.t('referentials.usage.col.where')} columns={columns} rows={lines} rowId={(line) => `${line.entity}.${line.field}`}
      selectable={false} embedded={{ maxRows: 8 }} stateKey="referentials.usage" features={{ fill: false }}
    />
  );
}

function UsageDialog({ entity, id }: { entity: string; id: string }): JSX.Element | null {
  const app = useApp();
  const def = app.ws.store.entityDef(entity);
  const rec = app.ws.store.table(entity).get(id);
  if (!def || !rec) return null;
  return (
    <Dialog title={app.t('referentials.usage.title', { record: recordTitle(def, rec, app.ws.store) })} onClose={close} wide testId="usage-dialog" footer={<Button variant="primary" onClick={close}>{app.t('kit.close')}</Button>}>
      <UsageList entity={entity} id={id} />
    </Dialog>
  );
}

function MergeDialog({ entity, id }: { entity: string; id: string }): JSX.Element | null {
  const app = useApp();
  const { t, ws } = app;
  const [target, setTarget] = useState<string | null>(null);
  const def = ws.store.entityDef(entity);
  const rec = ws.store.table(entity).get(id);
  if (!def || !rec) return null;
  const title = recordTitle(def, rec, ws.store);
  const choices = ws.store.table(entity).all().filter((other) => other.id !== id && !ws.store.isHidden(entity, other.id))
    .map((other) => ({ value: other.id, label: recordTitle(def, other, ws.store), note: isActiveRecord(def, other) ? undefined : t('referentials.inactive') }));
  const total = usageTotal(recordUsage(ws, entity, id));
  const run = (): void => {
    if (!target) return;
    const done = mergeRecords(ws, entity, id, target, { label: t('referentials.merge.gesture', { record: title }) });
    if (!done.ok) { app.notifier.note(app.say(done.refusal), { level: 'warning' }); return; }
    app.notifier.note(t(`referentials.merge.done.${done.value.retired}`, { record: title, count: done.value.rewritten }));
    close();
  };
  return (
    <Dialog
      title={t('referentials.merge.title', { record: title })} onClose={close} wide testId="merge-dialog"
      footer={<><Button onClick={close}>{t('kit.cancel')}</Button><Button variant="primary" disabled={!target} onClick={run} data-testid="merge-run">{t('referentials.merge.run')}</Button></>}
    >
      <p class="dialog__text">{t('referentials.merge.intro', { record: title, count: total })}</p>
      <Field id="merge-target" label={t('referentials.merge.target')} required>
        <Select id="merge-target" label={t('referentials.merge.target')} choices={choices} value={target} onChange={setTarget} searchable />
      </Field>
      <UsageList entity={entity} id={id} />
    </Dialog>
  );
}

function PasteDialog({ entity }: { entity: string }): JSX.Element | null {
  const app = useApp();
  const { t, ws } = app;
  const [text, setText] = useState('');
  const def = ws.store.entityDef(entity);
  const profile = pasteProfile(ws, entity);
  if (!def || !profile) return null;
  const labels = pasteLabels(def, profile);
  const noun = def.labelPlural ?? def.label;
  const run = (): void => {
    const done = createFromList(ws, entity, text, t, app.gesture('paste', def));
    if (!done.ok) { void app.notifier.inform(app.say(done.refusal), { title: t('referentials.paste.title', { noun }), level: 'warning' }); return; }
    close();
    void app.notifier.report(t('referentials.paste.title', { noun }), done.value.report);
  };
  return (
    <Dialog
      title={t('referentials.paste.title', { noun })} onClose={close} wide testId="paste-dialog"
      footer={<><Button onClick={close}>{t('kit.cancel')}</Button><Button variant="primary" disabled={text.trim() === ''} onClick={run} data-testid="paste-run">{t('referentials.paste.run')}</Button></>}
    >
      <p class="dialog__text">{t('referentials.paste.note', labels)}</p>
      <textarea class="input referentials__box" value={text} onInput={(event) => setText(event.currentTarget.value)} aria-label={t('referentials.paste.title', { noun })} data-testid="paste-box" />
      <p class="dialog__text">{t('referentials.paste.resultNote', labels)}</p>
    </Dialog>
  );
}

function TransferDialog({ entity }: { entity: string }): JSX.Element | null {
  const app = useApp();
  const { t, ws } = app;
  const [text, setText] = useState('');
  const def = ws.store.entityDef(entity);
  if (!def) return null;
  const noun = def.labelPlural ?? def.label;
  const exported = (): void => {
    const done = exportReferential(ws, entity, ';');
    if (!done.ok) { app.notifier.note(app.say(done.refusal), { level: 'warning' }); return; }
    app.env.files.saveText(`${done.value.name}.csv`, `\uFEFF${done.value.text}`, 'text/csv;charset=utf-8');
    app.notifier.note(t('referentials.transfer.exported', { count: done.value.rows, noun }));
  };
  const show = (): void => { const done = exportReferential(ws, entity); if (done.ok) setText(done.value.text); };
  const imported = (): void => {
    const done = importReferential(ws, entity, text, { label: t('referentials.transfer.gesture', { noun }) });
    if (!done.ok) { void app.notifier.inform(app.say(done.refusal), { title: t('referentials.transfer.title', { noun }), level: 'warning' }); return; }
    const { created, updated, unchanged, refused } = done.value;
    const summary = t('referentials.transfer.imported', { created, updated, unchanged });
    if (refused.length === 0) { app.notifier.note(summary); close(); return; }
    void app.notifier.report(t('referentials.transfer.title', { noun }), `${summary}\n\n${t('referentials.transfer.refused', { count: refused.length })}\n${refused.map((line) => `- ${line}`).join('\n')}`);
  };
  return (
    <Dialog
      title={t('referentials.transfer.title', { noun })} onClose={close} wide testId="transfer-dialog"
      footer={(
        <>
          <Button onClick={exported} data-testid="transfer-export">{t('referentials.transfer.export')}</Button>
          <Button onClick={show} data-testid="transfer-show">{t('referentials.transfer.show')}</Button>
          <Button variant="primary" disabled={text.trim() === '' || ws.store.readOnly().on} onClick={imported} data-testid="transfer-import">{t('referentials.transfer.import')}</Button>
          <Button onClick={close}>{t('kit.close')}</Button>
        </>
      )}
    >
      <p class="dialog__text">{t('referentials.transfer.note')}</p>
      <textarea class="input referentials__box" value={text} onInput={(event) => setText(event.currentTarget.value)} aria-label={t('referentials.transfer.title', { noun })} data-testid="transfer-box" />
    </Dialog>
  );
}

function ChecksDialog(): JSX.Element {
  const app = useApp();
  const { t, ws } = app;
  const version = useDataVersion();
  const report = useMemo(() => runChecks(ws), [version]);
  const fixes = report.issues.map((issue) => issue.fix).filter((fix): fix is CheckFix => fix !== undefined);
  const fix = (wanted: readonly CheckFix[]): void => {
    const done = applyFixes(ws, wanted, { label: t('referentials.check.gesture') });
    if (!done.ok) app.notifier.note(app.say(done.refusal), { level: 'warning' });
    else app.notifier.note(t('referentials.check.fixed', { count: done.value }));
  };
  const locked = ws.store.readOnly().on;
  return (
    <Dialog
      title={t('referentials.check.title')} onClose={close} wide testId="checks-dialog"
      footer={(
        <>
          <Button onClick={() => void app.notifier.report(t('referentials.check.title'), reportText(ws, report, t))}>{t('referentials.check.report')}</Button>
          <Button disabled={fixes.length === 0 || locked} onClick={() => fix(fixes)} data-testid="checks-fix-all">{t('referentials.check.fixAll', { count: fixes.length })}</Button>
          <Button variant="primary" onClick={close}>{t('kit.close')}</Button>
        </>
      )}
    >
      <p class="dialog__text" data-testid="checks-summary">{report.issues.length === 0 ? t('referentials.check.clean', { count: report.checked }) : t('referentials.check.found', { count: report.issues.length })}</p>
      <ul class="referentials__issues">
        {report.issues.map((issue, index) => (
          <li key={index} data-testid="check-issue">
            <span>{issueText(ws, issue, t)}</span>
            {issue.fix ? <Button size="sm" disabled={locked} onClick={() => fix([issue.fix!])}>{fixText(issue.fix, t)}</Button> : <span class="referentials__fix">{t('referentials.fix.none')}</span>}
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

/** The overlay of the feature: the dialog asked for by a command, if any. */
export function ReferentialDialogs(): JSX.Element | null {
  const [state, setState] = useState<ReferentialDialogState>(referentialDialogs.get());
  useEffect(() => referentialDialogs.subscribe(() => setState(referentialDialogs.get())), []);
  if (state.usage) return <UsageDialog {...state.usage} />;
  if (state.merge) return <MergeDialog {...state.merge} />;
  if (state.paste) return <PasteDialog {...state.paste} />;
  if (state.transfer) return <TransferDialog {...state.transfer} />;
  return state.checks ? <ChecksDialog /> : null;
}
