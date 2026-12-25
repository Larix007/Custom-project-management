// The baselines of a schedule (F-PLN-10..16): taking a version (name, reason,
// approver; of one project or of every open one), the versions of a project
// with their state, and the comparison of a version with another one or with
// the current dates. No Edit, no Delete: a version never changes.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import {
  approverNames, baselineDetails, baselineProjects, baselineVersions, compareBaselines, CURRENT_DATES, removedVersions, takeBaseline, type Comparison,
} from '../../../application/planning/baselines';
import { planningOptions } from '../../../application/planning/context';
import { csvOptionsFor } from '../../../application/tables/csv';
import { exportTable } from '../../../application/tables/export';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { DataGrid, type GridColumn, type GridProps } from '../../kit/grid';
import { useApp } from '../../shell/app-context';
import type { App } from '../../shell/app-model';
import { servicesOf } from './state';

type CompareRow = Comparison['rows'][number];
type VersionRow = ReturnType<typeof baselineVersions>[number];
/** Rows a window shows before its table scrolls. */
const MAX_ROWS_SHOWN = 10;
const exported = (app: App, name: string): NonNullable<GridProps<unknown>['onExport']> => (table, kind) =>
  app.notifier.note(app.t('records.exported', { file: exportTable(app.env, { ...table, name }, kind, { csv: csvOptionsFor(app.ws.config.pack().locale) }) }));

const ALL = '*';

export function TakeBaselineDialog({ projectId, onClose }: { projectId?: string; onClose(): void }): JSX.Element {
  const app = useApp();
  const services = servicesOf(app);
  const projects = baselineProjects(services, true);
  const [project, setProject] = useState(projectId && projects.some((candidate) => candidate.id === projectId) ? projectId : ALL);
  const [name, setName] = useState('');
  const [reason, setReason] = useState('');
  const [approvedBy, setApprovedBy] = useState('');
  const required = planningOptions(app.ws).baselines?.required ?? [];
  const mark = (key: 'name' | 'reason' | 'approvedBy'): string => (required.includes(key) ? ' *' : '');
  const take = async (): Promise<void> => {
    if (project === ALL && !(await app.notifier.confirm(app.t('plan.BL_TAKE_ALL_Q', { count: projects.length, name: name.trim() })))) return;
    const result = takeBaseline(services, { projectIds: project === ALL ? 'all' : [project], name, reason, approvedBy });
    if (!result.ok) { void app.notifier.inform(result.refusal.message, { level: 'warning' }); return; }
    onClose();
    void app.notifier.inform(result.value.message);
  };
  const text = (event: Event): string => (event.target as HTMLInputElement).value;
  return (
    <Dialog
      title={app.t('planning.baseline.take')} level="question" onClose={onClose} testId="planning-take-baseline"
      footer={<>
        <Button onClick={onClose}>{app.t('planning.preview.cancel')}</Button>
        <Button variant="primary" onClick={() => { void take(); }}><span data-autofocus>{app.t('planning.baseline.takeNow')}</span></Button>
      </>}
    >
      <div class="stack">
      <label class="field__label" style={{ display: 'block' }}>{app.t('planning.baseline.project')}{' '}
        <select class="input" value={project} onChange={(event) => setProject((event.target as HTMLSelectElement).value)} data-testid="planning-baseline-project">
          <option value={ALL}>{app.t('plan.BL_ALL_OPEN')}</option>
          {projects.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.label}</option>)}
        </select>
      </label>
      <label class="field__label" style={{ display: 'block' }}>{app.t('planning.baseline.name')}{mark('name')}{' '}
        <input type="text" class="input" value={name} onInput={(event) => setName(text(event))} data-testid="planning-baseline-name" />
      </label>
      <label class="field__label" style={{ display: 'block' }}>{app.t('planning.baseline.approvedBy')}{mark('approvedBy')}{' '}
        <input type="text" class="input" value={approvedBy} list="planning-approvers" onInput={(event) => setApprovedBy(text(event))} data-testid="planning-baseline-approver" />
        <datalist id="planning-approvers">{approverNames(services).map((person) => <option key={person} value={person} />)}</datalist>
      </label>
      <label class="field__label" style={{ display: 'block' }}>{app.t('planning.baseline.reason')}{mark('reason')}{' '}
        <textarea class="input" value={reason} rows={3} onInput={(event) => setReason(text(event))} data-testid="planning-baseline-reason" />
      </label>
      </div>
    </Dialog>
  );
}

function ComparisonTable({ comparison }: { comparison: Comparison }): JSX.Element {
  const app = useApp();
  const { summary } = comparison;
  const change = (row: CompareRow): string => (row.change === 'added' ? app.t('plan.BL_ADDED') : row.change === 'removed' ? app.t('plan.BL_REMOVED') : '');
  const columns: GridColumn<CompareRow>[] = [
    { id: 'line', title: app.t('planning.compare.line'), kind: 'text', width: 180, value: (row) => row.line },
    { id: 'item', title: app.t('planning.compare.item'), kind: 'text', width: 200, value: (row) => row.label },
    { id: 'dateA', title: app.t('planning.compare.dateA'), kind: 'text', width: 110, value: (row) => row.dateA ?? '' },
    { id: 'dateB', title: app.t('planning.compare.dateB'), kind: 'text', width: 110, value: (row) => row.dateB ?? '' },
    { id: 'gap', title: app.t('planning.compare.gap'), kind: 'number', width: 80, align: 'right', value: (row) => row.gap ?? null },
    { id: 'change', title: app.t('planning.compare.change'), kind: 'text', width: 110, value: change },
    { id: 'statusA', title: app.t('planning.compare.statusA'), kind: 'text', width: 120, value: (row) => row.statusA },
    { id: 'statusB', title: app.t('planning.compare.statusB'), kind: 'text', width: 120, value: (row) => row.statusB },
  ];
  return (
    <div data-testid="planning-comparison">
      <p>{comparison.project} - {comparison.labelA} / {comparison.labelB}</p>
      <p>{app.t('planning.compare.summary', {
        late: summary.late, slip: summary.slip, slipLabel: summary.slipLabel === '' ? '' : `(${summary.slipLabel})`, endA: summary.endA ?? '-', endB: summary.endB ?? '-',
        endGap: summary.endGap ?? '-', added: summary.added, removed: summary.removed,
      })}</p>
      {/* PLAIN-TABLES-OUTSIDE-THE-SHARED-GRID: the comparison is a table like another - sorted, filtered, searched, copied, exported. */}
      <div style={{ height: `calc(var(--row-height) * ${Math.min(comparison.rows.length, MAX_ROWS_SHOWN) + 1} + 64px)` }}>
        <DataGrid<CompareRow>
          testId="planning-compare-rows" label={`${comparison.project} - ${comparison.labelA} / ${comparison.labelB}`} columns={columns} rows={comparison.rows} rowId={(row) => row.key}
          selectable={false} features={{ fill: false, group: false }} onExport={exported(app, comparison.project)}
        />
      </div>
    </div>
  );
}

export function BaselineVersionsDialog({ projectId, onClose }: { projectId: string; onClose(): void }): JSX.Element {
  const app = useApp();
  const services = servicesOf(app);
  const versions = baselineVersions(services, projectId);
  const removed = removedVersions(services, projectId);
  const project = baselineProjects(services, false).find((candidate) => candidate.id === projectId)?.label ?? projectId;
  const latest = versions[versions.length - 1]?.id ?? '';
  const [a, setA] = useState(latest);
  const [b, setB] = useState(CURRENT_DATES);
  const [comparison, setComparison] = useState<Comparison | undefined>(undefined);
  const compare = async (): Promise<void> => {
    const result = compareBaselines(services, projectId, a, b);
    if (!result.ok) { void app.notifier.inform(result.refusal.message, { level: 'warning' }); return; }
    if (result.value.altered && !(await app.notifier.confirm(app.t('plan.BL_ALTERED_Q')))) return;
    setComparison(result.value);
  };
  const details = (id: string): void => {
    const found = baselineDetails(services, id);
    if (found) void app.notifier.report(found.label, [`${app.t('planning.baseline.reason')}: ${found.reason}`, app.t('planning.baseline.lines', { count: found.lineCount, statuses: found.statuses })].join('\n'));
  };
  const versionColumns: GridColumn<VersionRow>[] = [
    { id: 'version', title: app.t('planning.baseline.version'), kind: 'text', width: 90, value: (version) => version.version },
    { id: 'name', title: app.t('planning.baseline.name'), kind: 'text', width: 180, value: (version) => version.name },
    { id: 'takenOn', title: app.t('planning.baseline.takenOn'), kind: 'text', width: 150, value: (version) => version.takenOn.slice(0, 16).replace('T', ' ') },
    { id: 'takenBy', title: app.t('planning.baseline.takenBy'), kind: 'text', width: 130, value: (version) => version.takenBy },
    { id: 'approvedBy', title: app.t('planning.baseline.approvedBy'), kind: 'text', width: 130, value: (version) => version.approvedBy },
    { id: 'reason', title: app.t('planning.baseline.reason'), kind: 'text', width: 220, value: (version) => version.reason },
    { id: 'state', title: app.t('planning.baseline.state'), kind: 'text', width: 110, value: (version) => app.t(version.intact ? 'plan.BL_INTACT' : 'plan.BL_ALTERED') },
  ];
  return (
    <Dialog
      title={app.t('planning.baseline.title', { project })} onClose={onClose} wide testId="planning-baselines"
      footer={<Button variant="primary" onClick={onClose}><span data-autofocus>{app.t('planning.baseline.close')}</span></Button>}
    >
      {versions.length === 0 && <p>{app.t('planning.baseline.empty')}</p>}
      {versions.length > 0 && (
        <div style={{ height: `calc(var(--row-height) * ${Math.min(versions.length, MAX_ROWS_SHOWN) + 1} + 64px)` }}>
          <DataGrid<VersionRow>
            testId="planning-versions" label={app.t('planning.baseline.title', { project })} columns={versionColumns} rows={versions} rowId={(version) => version.id}
            selectable={false} features={{ fill: false, group: false }} onOpenRow={(version) => details(version.id)} onExport={exported(app, project)}
          />
        </div>
      )}
      {removed.length > 0 && <p>{app.t('plan.BL_REMOVED_VERSIONS', { versions: removed.join(', ') })}</p>}
      {versions.length > 0 && (
        <p>
          <label>{app.t('planning.baseline.sideA')}{' '}
            <select class="input" value={a} onChange={(event) => setA((event.target as HTMLSelectElement).value)} data-testid="planning-compare-a">
              {versions.map((version) => <option key={version.id} value={version.id}>{version.label}</option>)}
            </select>
          </label>{' '}
          <label>{app.t('planning.baseline.sideB')}{' '}
            <select class="input" value={b} onChange={(event) => setB((event.target as HTMLSelectElement).value)} data-testid="planning-compare-b">
              <option value={CURRENT_DATES}>{app.t('plan.BL_CURRENT')}</option>
              {versions.map((version) => <option key={version.id} value={version.id}>{version.label}</option>)}
            </select>
          </label>{' '}
          <Button onClick={() => { void compare(); }}>{app.t('planning.baseline.compare')}</Button>
        </p>
      )}
      {comparison && <ComparisonTable comparison={comparison} />}
    </Dialog>
  );
}
