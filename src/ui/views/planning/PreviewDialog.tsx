// The preview of a calculation (F-PLN-07, R-PLN-18..21): what the dates start
// from, every date it would replace (old -> new), what it leaves out and why,
// its notes, then its question. Confirming writes the dates in ONE gesture
// that the history undoes; closing writes nothing.
import type { JSX } from 'preact';
import { applyPlan, type PlanPreview } from '../../../application/planning/plan';
import { csvOptionsFor } from '../../../application/tables/csv';
import { exportTable } from '../../../application/tables/export';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { DataGrid, type GridColumn } from '../../kit/grid';
import { useApp } from '../../shell/app-context';
import { servicesOf } from './state';

type PlanRow = PlanPreview['rows'][number];
/** Rows the window shows before its table scrolls. */
const MAX_ROWS_SHOWN = 10;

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
  const shiftText = (row: PlanRow): string => (row.shift === null ? '' : row.shift > 0 ? `+${row.shift}` : String(row.shift));
  const columns: GridColumn<PlanRow>[] = [
    { id: 'line', title: app.t('planning.preview.line'), kind: 'text', width: 220, value: (row) => row.line },
    { id: 'item', title: app.t('planning.preview.item'), kind: 'text', width: 220, value: (row) => row.type },
    { id: 'old', title: app.t('planning.preview.old'), kind: 'text', width: 120, value: (row) => row.oldDate ?? none },
    { id: 'new', title: app.t('planning.preview.new'), kind: 'text', width: 120, value: (row) => row.newDate },
    { id: 'shift', title: app.t('planning.preview.shift'), kind: 'number', width: 90, align: 'right', value: (row) => row.shift, text: shiftText },
  ];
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
        {/* PLAIN-TABLES-OUTSIDE-THE-SHARED-GRID: the dates to replace are a table like another - sorted, filtered, searched, copied, exported. */}
        <div style={{ height: `calc(var(--row-height) * ${Math.min(preview.rows.length, MAX_ROWS_SHOWN) + 1} + 64px)` }}>
          <DataGrid<PlanRow>
            testId="planning-rows" label={heading} columns={columns} rows={preview.rows} rowId={(row) => row.itemId} selectable={false}
            features={{ fill: false, group: false }}
            onExport={(table, kind) => app.notifier.note(app.t('records.exported', { file: exportTable(app.env, { ...table, name: heading }, kind, { csv: csvOptionsFor(app.ws.config.pack().locale) }) }))}
          />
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
