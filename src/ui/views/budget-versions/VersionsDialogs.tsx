// The versions of the baseline of a project (F-PLN-18..22, F-BUD-32, C-PLN-26):
// their list with what each holds, and the gestures of the workflow — Start
// Revision (blank or from the computed scenario), Update Draft, Apply
// Revision (who approves, under which change), Discard Revision — each with
// its question first, what it loses said before it runs.
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { versionList } from '../../../application/budget-versions/compare';
import {
  applyQuestionOf, applyRevision, discardQuestionOf, discardRevision, startQuestionOf, startRevision, updateDraft, updateQuestionOf, type VersionOutcome,
} from '../../../application/budget-versions/revisions';
import type { Origin } from '../../../domain/budget-versions/draft';
import { formatCents } from '../../../domain/util/money';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { Field } from '../../kit/Field';
import { TextInput } from '../../kit/inputs';
import { Segmented } from '../../kit/Segmented';
import { useApp } from '../../shell/app-context';
import type { App } from '../../shell/app-model';
import { CompareDialog, ViewDialog } from './VersionSheets';
import { servicesOf, versionDialogs } from './state';

type Step = { kind: 'start' } | { kind: 'apply' } | null;

function said(app: App, outcome: VersionOutcome, title: string): boolean {
  if (!outcome.ok) { void app.notifier.inform(outcome.message, { level: 'warning', title }); return false; }
  return true;
}

function StartDialog({ projectId, onClose }: { projectId: string; onClose(): void }): JSX.Element | null {
  const app = useApp();
  const services = servicesOf(app);
  const t = services.i18n.t;
  const asked = startQuestionOf(services, projectId);
  const [origin, setOrigin] = useState<Origin>(asked.ok ? asked.origins[0]!.value : 'blank');
  if (!asked.ok) return null;
  const start = (): void => {
    const done = startRevision(services, projectId, origin);
    if (!said(app, done, t('versions.manager.start'))) return;
    onClose();
    if (done.ok) void app.notifier.inform(done.text, { title: t('versions.manager.start') });
  };
  return (
    <Dialog
      title={t('versions.manager.start')} onClose={onClose} testId="versions-start"
      footer={<><Button onClick={onClose}>{t('versions.manager.cancel')}</Button><Button variant="primary" onClick={start} data-testid="versions-start-ok">{t('versions.manager.startOk')}</Button></>}
    >
      <div class="stack">
        <p class="versions-text">{asked.text}</p>
        <Field id="versions-origin" label={asked.field}>
          <Segmented label={asked.field} options={asked.origins.map((choice) => ({ value: choice.value, label: choice.label }))} value={origin} onChange={(value) => setOrigin(value as Origin)} />
        </Field>
      </div>
    </Dialog>
  );
}

function ApplyDialog({ projectId, onClose }: { projectId: string; onClose(): void }): JSX.Element | null {
  const app = useApp();
  const services = servicesOf(app);
  const t = services.i18n.t;
  const asked = applyQuestionOf(services, projectId);
  const [approvedBy, setApprovedBy] = useState(asked.ok ? asked.approver : '');
  const [reference, setReference] = useState('');
  const [comments, setComments] = useState('');
  if (!asked.ok) return null;
  const apply = (): void => {
    const done = applyRevision(services, projectId, { approvedBy, reference, comments });
    if (!said(app, done, t('versions.manager.apply'))) return;
    onClose();
    if (done.ok) app.notifier.note(done.text, { action: { label: app.t('shell.undo'), run: () => void app.run('core.undo') } });
  };
  return (
    <Dialog
      title={t('versions.manager.apply')} onClose={onClose} testId="versions-apply"
      footer={<><Button onClick={onClose}>{t('versions.manager.cancel')}</Button><Button variant="primary" onClick={apply} data-testid="versions-apply-ok">{t('versions.manager.applyOk')}</Button></>}
    >
      <div class="stack">
        <p class="versions-text">{asked.text}</p>
        <Field id="versions-approver" label={t('versions.manager.approvedBy')} required><TextInput id="versions-approver" value={approvedBy} onInput={setApprovedBy} required autoFocus /></Field>
        <Field id="versions-reference" label={t('versions.manager.reference')}><TextInput id="versions-reference" value={reference} onInput={setReference} /></Field>
        <Field id="versions-comments" label={t('versions.manager.comments')}><TextInput id="versions-comments" value={comments} onInput={setComments} multiline /></Field>
      </div>
    </Dialog>
  );
}

function Manager({ projectId, onClose }: { projectId: string; onClose(): void }): JSX.Element {
  const app = useApp();
  const services = servicesOf(app);
  const t = services.i18n.t;
  const [step, setStep] = useState<Step>(null);
  const [, refresh] = useState(0);
  useEffect(() => app.ws.store.subscribe(() => refresh((n) => n + 1)), []);
  const versions = versionList(services, projectId);
  const undo = { label: app.t('shell.undo'), run: () => void app.run('core.undo') };
  const open = (kind: 'start' | 'apply'): void => {
    const asked = kind === 'start' ? startQuestionOf(services, projectId) : applyQuestionOf(services, projectId);
    if (said(app, asked, t(`versions.manager.${kind}`))) setStep({ kind });
  };
  const confirmed = async (kind: 'update' | 'discard'): Promise<void> => {
    const title = t(`versions.manager.${kind}`);
    const asked = kind === 'update' ? updateQuestionOf(services, projectId) : discardQuestionOf(services, projectId);
    if (!said(app, asked, title) || !asked.ok) return;
    if (!(await app.notifier.confirm(asked.text, { title }))) return;
    const done = kind === 'update' ? updateDraft(services, projectId) : discardRevision(services, projectId);
    if (!said(app, done, title) || !done.ok) return;
    if (kind === 'update') void app.notifier.inform(done.text, { title }); else app.notifier.note(done.text, { action: undo });
  };
  if (step?.kind === 'start') return <StartDialog projectId={projectId} onClose={() => setStep(null)} />;
  if (step?.kind === 'apply') return <ApplyDialog projectId={projectId} onClose={() => setStep(null)} />;
  const money = (cents: number): string => formatCents(cents, { group: ',' });
  const when = (stamp: string): string => stamp.slice(0, 10);
  return (
    <Dialog title={t('versions.manager.title')} onClose={onClose} wide testId="versions-manager" footer={<Button variant="primary" onClick={onClose}><span data-autofocus>{t('versions.manager.close')}</span></Button>}>
      <div class="stack">
        <div class="row versions-actions">
          <Button onClick={() => open('start')} data-testid="versions-start-open">{t('versions.manager.start')}</Button>
          <Button onClick={() => void confirmed('update')} data-testid="versions-update">{t('versions.manager.update')}</Button>
          <Button onClick={() => open('apply')} data-testid="versions-apply-open">{t('versions.manager.apply')}</Button>
          <Button onClick={() => void confirmed('discard')} data-testid="versions-discard">{t('versions.manager.discard')}</Button>
          <Button onClick={() => versionDialogs.set({ compare: { projectId } })} data-testid="versions-compare-open">{t('versions.manager.compare')}</Button>
        </div>
        {versions.length === 0 ? <p class="muted" data-testid="versions-empty">{t('versions.manager.empty')}</p> : (
          <table class="versions-table" data-testid="versions-table">
            <thead>
              <tr>{['version', 'state', 'lines', 'total', 'applied', 'approvedBy', 'reference', 'comments'].map((key) => <th key={key} scope="col">{t(`versions.manager.${key}`)}</th>)}<th /></tr>
            </thead>
            <tbody>
              {versions.map((version) => (
                <tr key={version.id} class={`versions-row versions-row--${version.state}`}>
                  <td>v{version.number}</td>
                  <td><span class={`versions-state versions-state--${version.state}`} data-testid="versions-state">{version.stateLabel}</span></td>
                  <td class="versions-num">{version.lines}</td>
                  <td class="versions-num">{money(version.total)}</td>
                  <td>{when(version.appliedOn)}</td>
                  <td>{version.approvedBy}</td>
                  <td>{version.reference}</td>
                  <td>{version.comments}</td>
                  <td><Button size="sm" onClick={() => versionDialogs.set({ view: { projectId, versionId: version.id } })} data-testid="versions-view">{t('versions.manager.view')}</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Dialog>
  );
}

/** The overlay of the versions: shows the window a command asked for. */
export function VersionsDialogs(): JSX.Element | null {
  const [, refresh] = useState(0);
  useEffect(() => versionDialogs.subscribe(() => refresh((n) => n + 1)), []);
  const { manager, view, compare } = versionDialogs.get();
  if (view) return <ViewDialog projectId={view.projectId} versionId={view.versionId} onClose={() => versionDialogs.set({ manager: { projectId: view.projectId } })} />;
  if (compare) return <CompareDialog projectId={compare.projectId} onClose={() => versionDialogs.set({ manager: { projectId: compare.projectId } })} />;
  if (manager) return <Manager projectId={manager.projectId} onClose={() => versionDialogs.set({})} />;
  return null;
}
