// The preview of a calculation (F-PLN-07, R-PLN-18..21): what the dates start
// from, every date it would replace (old -> new), what it leaves out and why,
// its notes, then its question. Confirming writes the dates in ONE gesture
// that the history undoes; closing writes nothing.
import type { JSX } from 'preact';
import { applyPlan, type PlanPreview } from '../../../application/planning/plan';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { useApp } from '../../shell/app-context';
import { servicesOf } from './state';

export function PreviewDialog({ heading, preview, onClose }: { heading: string; preview: PlanPreview; onClose(): void }): JSX.Element {
  const app = useApp();
  const lines = preview.skips.filter((skip) => skip.kind !== 'noDate');
  const projects = preview.skips.filter((skip) => skip.kind === 'noDate');
  const apply = (): void => {
    const result = applyPlan(servicesOf(app), preview, heading);
    onClose();
    if (!result.ok) { app.notifier.note(result.refusal.message, { level: 'warning' }); return; }
    app.notifier.note(app.t('plan.UPDATED', { count: result.value.written }));
  };
  const none = app.t('planning.preview.none');
  return (
    <Dialog
      title={heading} level="question" onClose={onClose} wide testId="planning-preview"
      footer={<>
        <Button onClick={onClose}>{app.t('planning.preview.cancel')}</Button>
        <Button variant="primary" onClick={apply} disabled={preview.rows.length === 0}><span data-autofocus>{app.t('planning.preview.apply')}</span></Button>
      </>}
    >
      {preview.anchor !== '' && <p data-testid="planning-anchor">{preview.anchor}</p>}
      {preview.rows.length === 0 && <p>{preview.nothing}</p>}
      {preview.rows.length > 0 && <>
        <p>{app.t('planning.preview.count', { count: preview.rows.length })}</p>
        <div style={{ maxHeight: '40vh', overflow: 'auto' }}>
          <table class="table" data-testid="planning-rows">
            <thead><tr>
              <th>{app.t('planning.preview.line')}</th><th>{app.t('planning.preview.item')}</th><th>{app.t('planning.preview.old')}</th>
              <th>{app.t('planning.preview.new')}</th><th>{app.t('planning.preview.shift')}</th>
            </tr></thead>
            <tbody>
              {preview.rows.map((row) => (
                <tr key={row.itemId}>
                  <td>{row.line}</td><td>{row.type}</td><td>{row.oldDate ?? none}</td><td>{row.newDate}</td>
                  <td>{row.shift === null ? '' : row.shift > 0 ? `+${row.shift}` : String(row.shift)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>}
      {projects.length > 0 && <>
        <p>{app.t('planning.preview.skippedProjects', { count: projects.length })}</p>
        <ul>{projects.map((skip) => <li key={skip.label}>{skip.label} - {skip.text}</li>)}</ul>
      </>}
      {lines.length > 0 && <>
        <p>{app.t('planning.preview.skippedLines', { count: lines.length })}</p>
        <ul>{lines.map((skip) => <li key={skip.label}>{skip.label} - {skip.text}</li>)}</ul>
      </>}
      {preview.notes.length > 0 && <ul data-testid="planning-notes">{preview.notes.map((note) => <li key={note}>{note}</li>)}</ul>}
      {preview.rows.length > 0 && <p><strong>{preview.question}</strong></p>}
    </Dialog>
  );
}
