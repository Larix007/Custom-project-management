// The grid workbench (#/dev/grid): the grid of the application on generated
// data, at the size of a sample or of a stress test (50,000 rows × 200
// columns). Used to try the grid by hand and by the performance check of the
// smoke tests. Its edits stay in the page: nothing reaches the workspace.
import type { JSX } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { csvOptionsFor } from '../../../application/tables/csv';
import { exportTable } from '../../../application/tables/export';
import { parseDateEntry } from '../../../domain/util/dates';
import { formatCents, parseMoney } from '../../../domain/util/money';
import { numberText, parseNumber } from '../../../domain/util/numbers';
import { Button } from '../../kit/Button';
import {
  DataGrid, EMPTY_VIEW, sanitizeViewState, type CellRefusal, type EditAnswer, type EditBatch, type GridColumn, type GridEntry, type GridViewState,
} from '../../kit/grid';
import { Segmented } from '../../kit/Segmented';
import { useApp } from '../../shell/app-context';
import { GRID_MENU_IDS } from '../../shell/grid-commands';
import { EMPTY_LAB, labBaseValue, labColumns, labKey, labUndo, labWrite, type LabChange, type LabColumn, type LabState } from './grid-lab-data';

type Size = 'demo' | 'stress';
const SIZES: Record<Size, { rows: number; cols: number }> = { demo: { rows: 200, cols: 14 }, stress: { rows: 50000, cols: 200 } };
const MAX_TEXT = 40;
/** Dates before this one are "late" in the workbench: about half of them. */
const LATE_BEFORE = '2025-01-01';

export function GridLab(): JSX.Element {
  const app = useApp();
  const { t } = app;
  const [size, setSize] = useState<Size>('demo');
  const [lab, setLab] = useState<LabState>(EMPTY_LAB);
  const [view, setView] = useState<GridViewState>(EMPTY_VIEW);
  const [dropped, setDropped] = useState<string[]>([]);
  const shape = SIZES[size];
  const rows = useMemo(() => Array.from({ length: shape.rows }, (_unused, index) => index), [shape.rows]);
  const specs = useMemo(() => labColumns(shape.cols), [shape.cols]);

  const columns = useMemo(() => specs.map((spec, col): GridColumn<number> => {
    const value = (row: number): unknown => {
      const key = labKey(row, spec.id);
      return lab.values.has(key) ? lab.values.get(key) : labBaseValue(row, spec, col);
    };
    return {
      id: spec.id, title: spec.title, kind: spec.kind, band: spec.band, value,
      text: (row) => textOf(spec, value(row), t),
      editText: (row) => editTextOf(spec, value(row)),
      editable: () => (spec.locked ? t('gridLab.locked') : true),
      parse: (typed) => parseLab(spec, typed, t),
      choices: spec.choices ? () => spec.choices!.map((choice) => ({ value: choice, label: choice })) : undefined,
    };
  }), [specs, lab.values, t]);

  /** The "use case" of the workbench: every cell of the gesture is written in one history entry, a text too long is refused. */
  const onEdit = (batch: EditBatch<number>): EditAnswer => {
    const refusals: CellRefusal[] = [];
    const changes: LabChange[] = [];
    for (const edit of batch.edits) {
      if (typeof edit.value === 'string' && edit.value.length > MAX_TEXT) {
        refusals.push({ rowId: edit.rowId, columnId: edit.columnId, reason: t('gridLab.tooLong') });
        continue;
      }
      const column = columns.find((other) => other.id === edit.columnId);
      changes.push({ row: edit.row, columnId: edit.columnId, before: column?.value(edit.row), after: edit.value });
    }
    setLab((current) => labWrite(current, t('gridLab.gesture', { kind: batch.kind }), changes));
    return { refusals };
  };

  const pick = (next: Size): void => {
    // The view follows to the other table: what names a column it does not have is dropped, and said.
    const kept = sanitizeViewState(view, labColumns(SIZES[next].cols).map((column) => column.id));
    setView(kept.state);
    setDropped(kept.dropped);
    setSize(next);
  };

  return (
    <div class="page" data-testid="grid-lab">
      <header class="page__header">
        <div class="page__titles">
          <h1 class="page__title">{t('gridLab.title')}</h1>
          <p class="page__lead">{dropped.length > 0 ? t('gridLab.dropped', { columns: dropped.join(', ') }) : t('gridLab.intro')}</p>
        </div>
      </header>
      <section class="page__body records" aria-label={t('gridLab.title')}>
        <div class="records__bar">
          <Segmented<Size>
            options={[{ value: 'demo', label: t('gridLab.demo') }, { value: 'stress', label: t('gridLab.stress') }]}
            value={size} onChange={pick} label={t('gridLab.size')}
          />
          <span class="records__counter" data-testid="lab-history">{t('gridLab.gestures', { count: lab.history.length })}</span>
          <div class="records__actions">
            <Button size="sm" icon="undo" disabled={lab.history.length === 0} data-testid="lab-undo" onClick={() => setLab(labUndo)}>{t('gridLab.undo')}</Button>
          </div>
        </div>
        <div class="records__grid">
          <DataGrid<number>
            key={size} columns={columns} rows={rows} rowId={(row) => String(row)} label={t('gridLab.title')} frozenCount={2} testId="grid-lab-grid"
            viewState={view} onViewStateChange={setView} onEdit={onEdit}
            format={(row, column) => formatOf(column, row)}
            menuItems={() => app.menu(GRID_MENU_IDS)} onMenuRun={(id) => void app.run(id)}
            onExport={(table, format) => {
              const file = exportTable(app.env, table, format, { csv: csvOptionsFor(app.ws.config.pack().locale) });
              app.notifier.note(t('records.exported', { file }));
            }}
          />
        </div>
      </section>
    </div>
  );

  function formatOf(column: GridColumn<number>, row: number) {
    if (column.id !== 'due') return undefined;
    const state = columns[2]?.value(row);
    if (state === 'Done') return { tone: 'good', label: t('gridLab.done') };
    const due = column.value(row);
    return typeof due === 'string' && due < LATE_BEFORE ? { tone: 'bad', label: t('gridLab.late') } : undefined;
  }
}

function textOf(spec: LabColumn, value: unknown, t: (key: string) => string): string {
  if (value === null || value === undefined || value === '') return '';
  if (spec.kind === 'money' && typeof value === 'number') return formatCents(value, { group: ' ' });
  if (spec.kind === 'percent' && typeof value === 'number') return `${numberText(value)} %`;
  if (spec.kind === 'bool') return value === true ? t('kit.yes') : t('kit.no');
  return typeof value === 'number' ? numberText(value) : String(value);
}

function editTextOf(spec: LabColumn, value: unknown): string {
  if (value === null || value === undefined) return '';
  if (spec.kind === 'money' && typeof value === 'number') return formatCents(value);
  return typeof value === 'number' ? numberText(value) : String(value);
}

function parseLab(spec: LabColumn, typed: string, t: (key: string) => string): GridEntry {
  const text = typed.trim();
  switch (spec.kind) {
    case 'bool': return { ok: true, value: text === 'true' };
    case 'money': {
      const read = parseMoney(text);
      return read.ok ? { ok: true, value: read.cents } : { ok: false, problem: t('gridLab.notNumber') };
    }
    case 'integer': case 'number': case 'percent': {
      if (text.length === 0) return { ok: true, value: null };
      const read = parseNumber(text.replace(/\s*%$/, ''));
      if (read === null) return { ok: false, problem: t('gridLab.notNumber') };
      return { ok: true, value: spec.kind === 'integer' ? Math.round(read) : read };
    }
    case 'date': {
      if (text.length === 0) return { ok: true, value: null };
      const read = parseDateEntry(text);
      return read ? { ok: true, value: read } : { ok: false, problem: t('gridLab.notDate') };
    }
    case 'list': {
      const choice = spec.choices?.find((other) => other.toLowerCase() === text.toLowerCase());
      return text.length === 0 ? { ok: true, value: null } : choice ? { ok: true, value: choice } : { ok: false, problem: t('kit.noMatch') };
    }
    default: return { ok: true, value: typed };
  }
}
