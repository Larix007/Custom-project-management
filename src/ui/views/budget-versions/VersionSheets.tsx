// A version of the baseline on the shared grid (F-PLN-21, F-PLN-22, F-BUD-33,
// F-BUD-34): consulted read-only, its lines by month — the open draft takes
// amounts there, month by month, a paste or a fill written whole as one entry
// of the history — and two versions compared item by item.
import type { JSX } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { compareVersions, versionList, versionView, type VersionView } from '../../../application/budget-versions/compare';
import { typeDraft } from '../../../application/budget-versions/draft';
import { isMonthKey, type MonthKey } from '../../../domain/util/dates';
import { formatCents, parseMoney } from '../../../domain/util/money';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { DataGrid, type EditAnswer, type EditBatch, type GridColumn } from '../../kit/grid';
import { Select } from '../../kit/Select';
import { useApp } from '../../shell/app-context';
import { servicesOf } from './state';

type Line = VersionView['rows'][number];
const money = (cents: number | null): string => (cents === null ? '' : formatCents(cents, { group: ',' }));
const TOTAL = '#total';

export function ViewDialog({ projectId, versionId, onClose }: { projectId: string; versionId: string; onClose(): void }): JSX.Element | null {
  const app = useApp();
  const services = servicesOf(app);
  const t = services.i18n.t;
  const [revision, refresh] = useState(0);
  const [more, setMore] = useState<MonthKey[]>([]);
  const [month, setMonth] = useState('');
  useEffect(() => app.ws.store.subscribe(() => refresh((n) => n + 1)), []);
  const view = useMemo(() => versionView(services, projectId, versionId, more), [revision, more, versionId]);
  useEffect(() => { if (!view) onClose(); }, [view === undefined]);
  if (!view) return null;
  const totals: Line = { key: TOTAL, label: t('versions.view.total'), typed: false, cells: view.totals.cells, notDated: view.totals.notDated, total: view.totals.total };
  const columns: GridColumn<Line>[] = [
    { id: 'line', title: t('versions.view.item'), kind: 'text', width: 320, value: (row) => row.label, sortable: false, filterable: false },
    ...view.months.map((held, index): GridColumn<Line> => ({
      id: `m:${held.month}`, title: held.label, kind: 'money', width: 110, sortable: false, filterable: false, aggregate: false,
      value: (row) => row.cells[index] ?? null, text: (row) => money(row.cells[index] ?? null), editText: (row) => money(row.cells[index] ?? null).replace(/,/g, ''),
      // R-BUD-82: the lines of the open draft take amounts; the line of the adjustments and the totals never do.
      editable: (row) => view.editable && row.key !== TOTAL && row.dims !== undefined,
      parse: (typed) => { const read = parseMoney(typed); return read.ok ? { ok: true, value: read.cents } : { ok: false, problem: t('versions.VER_NUMERIC') }; },
    })),
    { id: 'notDated', title: t('versions.view.notDated'), kind: 'money', width: 110, value: (row) => row.notDated, text: (row) => money(row.notDated), sortable: false, filterable: false, aggregate: false },
    { id: 'total', title: t('versions.view.total'), kind: 'money', width: 120, value: (row) => row.total, text: (row) => money(row.total), sortable: false, filterable: false, aggregate: false },
  ];
  const rows = [...view.rows, totals];
  const edit = (batch: EditBatch<Line>): EditAnswer => {
    const inputs = batch.edits.map((cell) => {
      const line = view.rows.find((row) => row.key === cell.rowId);
      const held = cell.columnId.startsWith('m:') ? cell.columnId.slice(2) : '';
      return { dims: line?.dims, month: isMonthKey(held) ? held : null, typed: typeof cell.value === 'number' ? { cents: cell.value } : '', label: line?.label };
    });
    const outcome = typeDraft(services, projectId, inputs);
    return { refusals: outcome.kind === 'refused' ? batch.edits.map((cell) => ({ rowId: cell.rowId, columnId: cell.columnId, reason: outcome.message })) : [] };
  };
  const addMonth = (): void => { if (isMonthKey(month) && !more.includes(month)) setMore([...more, month]); setMonth(''); };
  return (
    <Dialog title={view.editable ? t('versions.view.draft', { version: view.number }) : view.title} onClose={onClose} wide testId="versions-view-dialog" footer={<Button variant="primary" onClick={onClose}>{t('versions.manager.close')}</Button>}>
      <div class="stack">
        {view.editable ? (
          <div class="row">
            <p class="muted versions-text">{t('versions.VER_DRAFT_LINE', { version: view.number })}</p>
            <label class="field__label">{t('versions.view.addMonth')}{' '}<input class="input" type="month" value={month} onInput={(event) => setMonth((event.target as HTMLInputElement).value)} data-testid="versions-month" /></label>
            <Button size="sm" onClick={addMonth} disabled={!isMonthKey(month)} data-testid="versions-month-add">{t('versions.view.add')}</Button>
          </div>
        ) : null}
        {view.rows.length === 0 ? <p class="muted">{t('versions.view.empty')}</p> : (
          <div class="versions-grid">
            <DataGrid<Line>
              columns={columns} rows={rows} rowId={(row) => row.key} label={view.title} frozenCount={1} selectable={false} stateKey="budget.versions.sheet" features={{ group: false }}
              // The total stays under the lines whatever the sort and the filters.
              outline={{ depth: () => 0, pinned: (row) => (row.key === TOTAL ? 'bottom' : undefined) }}
              onEdit={view.editable ? edit : undefined} onProblem={(message) => void app.notifier.inform(message, { level: 'warning', title: view.title })}
              rowClass={(row) => (row.key === TOTAL ? 'versions-total' : row.typed ? 'versions-typed' : '')}
            />
          </div>
        )}
        <p class="muted">{view.currency}</p>
      </div>
    </Dialog>
  );
}

interface CompareRow { key: string; label: string; change: string; previous: number; current: number; variance: number }

export function CompareDialog({ projectId, onClose }: { projectId: string; onClose(): void }): JSX.Element {
  const app = useApp();
  const services = servicesOf(app);
  const t = services.i18n.t;
  const versions = versionList(services, projectId);
  const [previous, setPrevious] = useState<string | null>(versions[1] ? String(versions[1].number) : null);
  const [current, setCurrent] = useState<string | null>(versions[0] ? String(versions[0].number) : null);
  const compared = previous !== null && current !== null ? compareVersions(services, projectId, { previous: Number(previous), current: Number(current) }) : compareVersions(services, projectId);
  const choices = versions.map((version) => ({ value: String(version.number), label: `v${version.number} - ${version.stateLabel}` }));
  const rows: CompareRow[] = compared.ok ? compared.value.lines.map((line) => ({ key: line.key, label: line.label, change: line.changeLabel, previous: line.previous, current: line.current, variance: line.current - line.previous })) : [];
  const amount = (id: string, title: string, pick: (row: CompareRow) => number, signed = false): GridColumn<CompareRow> => ({
    id, title, kind: 'money', width: 130, value: pick, text: (row) => `${signed && pick(row) > 0 ? '+' : ''}${money(pick(row))}`,
  });
  const columns: GridColumn<CompareRow>[] = [
    { id: 'change', title: t('versions.compare.change'), kind: 'text', width: 110, value: (row) => row.change },
    { id: 'item', title: t('versions.compare.item'), kind: 'text', width: 340, value: (row) => row.label },
    amount('previous', compared.ok ? `v${compared.value.previous}` : '', (row) => row.previous), amount('current', compared.ok ? `v${compared.value.current}` : '', (row) => row.current),
    amount('variance', t('versions.compare.variance'), (row) => row.variance, true),
  ];
  const copy = (): void => { if (compared.ok) void app.notifier.report(t('versions.compare.title'), compared.value.summary); };
  return (
    <Dialog
      title={t('versions.compare.title')} onClose={onClose} wide testId="versions-compare"
      footer={<>{compared.ok ? <Button onClick={copy} data-testid="versions-compare-report">{t('versions.compare.report')}</Button> : null}<Button variant="primary" onClick={onClose}>{t('versions.manager.close')}</Button></>}
    >
      <div class="stack">
        {versions.length >= 2 ? (
          <div class="row">
            <label class="field__label" for="versions-previous">{t('versions.compare.previous')}</label>
            <Select id="versions-previous" label={t('versions.compare.previous')} choices={choices} value={previous} onChange={setPrevious} />
            <label class="field__label" for="versions-current">{t('versions.compare.current')}</label>
            <Select id="versions-current" label={t('versions.compare.current')} choices={choices} value={current} onChange={setCurrent} />
          </div>
        ) : null}
        {!compared.ok ? <p class="versions-text" data-testid="versions-compare-message">{compared.message}</p> : rows.length === 0 ? <p class="versions-text" data-testid="versions-compare-message">{compared.value.summary}</p> : (
          <>
            <p class="versions-text" data-testid="versions-compare-head">{compared.value.summary.split('\n\n')[0]}</p>
            <div class="versions-grid">
              <DataGrid<CompareRow> columns={columns} rows={rows} rowId={(row) => row.key} label={t('versions.compare.title')} frozenCount={2} selectable={false} stateKey="budget.versions.compare" />
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
}
