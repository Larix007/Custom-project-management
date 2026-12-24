// The import wizard (F-IMP-01..03): a profile and a source (a file or a
// pasted table), the columns of the file mapped to those of the profile, the
// preview of every line with its outcome and its refusals, the choices
// (create, fill, replace, clear) with their counters, then the import as one
// gesture and its report, copied or exported.
import type { JSX } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { commitImport, exportReport, prepareImport, previewImport, reportText, type ImportOutcome, type PreparedImport } from '../../../application/imports/engine';
import { importProfiles, rememberedMapping, rememberMapping } from '../../../application/imports/profiles';
import { formatOf, readSource } from '../../../application/imports/readers';
import { choiceCounts, initialChoices, type ColumnMapping, type ImportChoices, type ImportFormat, type LineStatus, type SourceSheet } from '../../../domain/imports';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { useApp, useDataVersion } from '../../shell/app-context';
import { servicesOf } from './state';

type Step = 'source' | 'mapping' | 'preview' | 'report';
const STEPS: Step[] = ['source', 'mapping', 'preview', 'report'];
const STATUSES: LineStatus[] = ['create', 'update', 'same', 'refused'];
const CHOICES: (keyof ImportChoices)[] = ['create', 'fill', 'replace', 'clear'];
const SHOWN_LINES = 500;

interface Source { fileName: string; sheets: SourceSheet[] }

export function ImportWizard({ profileId, onClose }: { profileId?: string; onClose(): void }): JSX.Element {
  const app = useApp();
  useDataVersion();
  const services = servicesOf(app);
  const profiles = importProfiles(app.ws.config);
  const [step, setStep] = useState<Step>('source');
  const [chosen, setChosen] = useState(profileId ?? profiles[0]?.id ?? '');
  const profile = profiles.find((candidate) => candidate.id === chosen);
  const [source, setSource] = useState<Source | null>(null);
  const [sheetName, setSheetName] = useState<string | undefined>(undefined);
  const [mapping, setMapping] = useState<ColumnMapping | undefined>(undefined);
  const [choices, setChoices] = useState<ImportChoices | null>(null);
  const [year, setYear] = useState<number>(Number(app.ws.clock().slice(0, 4)));
  const [pasted, setPasted] = useState('');
  const [filter, setFilter] = useState<LineStatus | 'all'>('all');
  const [outcome, setOutcome] = useState<ImportOutcome | null>(null);
  const user = app.ws.user();

  const prepared: PreparedImport | null = useMemo(() => {
    if (!profile || !source) return null;
    return prepareImport(profile, source.sheets, source.fileName, { remembered: rememberedMapping(app.env.memory, user, profile.id), mapping, sheet: sheetName });
  }, [profile, source, mapping, sheetName]);
  const active = choices ?? (profile ? initialChoices(profile) : null);
  const plan = useMemo(() => (step === 'preview' && prepared && active ? previewImport(services, prepared, active, year) : null), [step, prepared, choices, year]);
  const usesYear = profile?.targets.some((target) => target.match.some((part) => part.period === 'year')) === true;

  const take = (fileName: string, content: { text?: string; bytes?: Uint8Array }, format?: ImportFormat): void => {
    const read = readSource(app.plugins, { fileName, ...content }, format ?? formatOf(fileName));
    if (!read.ok) { app.notifier.note(app.say(read.refusal), { level: 'warning' }); return; }
    setSource({ fileName, sheets: read.value });
    setSheetName(undefined);
    setMapping(undefined);
  };
  const pick = async (event: Event): Promise<void> => {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    if (formatOf(file.name) === 'xlsx') take(file.name, { bytes: new Uint8Array(await file.arrayBuffer()) });
    else take(file.name, { text: await file.text() });
  };
  const run = (): void => {
    if (!prepared || !active || !profile) return;
    const done = commitImport(services, prepared, active, year);
    if (!done.ok) { app.notifier.note(app.say(done.refusal), { level: 'warning' }); return; }
    rememberMapping(app.env.memory, user, profile.id, prepared.mapping);
    setOutcome(done.value);
    setStep('report');
    app.notifier.note(app.t('imports.done', { created: done.value.created, changed: done.value.changed }));
  };
  const copy = (): void => {
    if (!outcome) return;
    void navigator.clipboard?.writeText(reportText(outcome)).then(() => app.notifier.note(app.t('imports.report.copied')));
  };
  const save = (): void => {
    if (outcome && profile) app.notifier.note(app.t('imports.report.exported', { file: exportReport(app.env.files, services, profile, outcome) }));
  };

  const ready = prepared !== null && prepared.headers !== null;
  const counts = plan ? choiceCounts(plan) : null;
  const lines = plan ? plan.lines.filter((line) => filter === 'all' || line.status === filter) : [];
  const nothing = counts !== null && active !== null && CHOICES.every((key) => !active[key] || counts[key] === 0);

  const footer = (
    <>
      {step !== 'report' && <Button onClick={onClose}>{app.t('imports.cancel')}</Button>}
      {(step === 'mapping' || step === 'preview') && <Button onClick={() => setStep(step === 'preview' ? 'mapping' : 'source')}>{app.t('imports.back')}</Button>}
      {step === 'source' && <Button variant="primary" disabled={!ready} onClick={() => setStep('mapping')}><span data-testid="import-next">{app.t('imports.next')}</span></Button>}
      {step === 'mapping' && <Button variant="primary" disabled={!ready || (prepared?.missing.length ?? 0) > 0} onClick={() => setStep('preview')}><span data-testid="import-next">{app.t('imports.next')}</span></Button>}
      {step === 'preview' && <Button variant="primary" disabled={nothing ? app.t('imports.nothing') : false} onClick={run}><span data-testid="import-run">{app.t('imports.run')}</span></Button>}
      {step === 'report' && <Button onClick={copy}>{app.t('imports.report.copy')}</Button>}
      {step === 'report' && <Button onClick={save}><span data-testid="import-export">{app.t('imports.report.export')}</span></Button>}
      {step === 'report' && <Button variant="primary" onClick={onClose}><span data-autofocus data-testid="import-close">{app.t('imports.close')}</span></Button>}
    </>
  );

  return (
    <Dialog title={profile ? `${app.t('imports.title')} — ${profile.label}` : app.t('imports.title')} onClose={onClose} wide testId="import-wizard" footer={footer}>
      <ol class="imports__steps">
        {STEPS.map((name) => <li key={name} class={`imports__step${name === step ? ' imports__step--current' : ''}`} aria-current={name === step ? 'step' : undefined}>{app.t(`imports.step.${name}`)}</li>)}
      </ol>
      {profiles.length === 0 && <p>{app.t('imports.noProfile')}</p>}

      {step === 'source' && profile && (
        <div class="stack">
          <label class="field__label" style={{ display: 'block' }}>{app.t('imports.profile')}{' '}
            <select class="input" value={chosen} data-testid="import-profile" onChange={(event) => { setChosen((event.target as HTMLSelectElement).value); setMapping(undefined); setChoices(null); }}>
              {profiles.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.label}</option>)}
            </select>
          </label>
          {profile.description && <p class="imports__muted">{profile.description}</p>}
          <label class="field__label" style={{ display: 'block' }}>{app.t('imports.file.choose')}{' '}
            <input type="file" accept=".csv,.tsv,.tab,.txt,.xlsx,.xlsm,.json" data-testid="import-file" onChange={(event) => { void pick(event); }} />
          </label>
          <p class="imports__muted">{app.t('imports.file.hint')}</p>
          <label class="field__label" style={{ display: 'block' }}>{app.t('imports.paste.label')}
            <textarea class="input imports__paste" value={pasted} data-testid="import-paste" onInput={(event) => setPasted((event.target as HTMLTextAreaElement).value)} />
          </label>
          <div><Button size="sm" disabled={pasted.trim() === ''} onClick={() => take(app.t('imports.paste.use'), { text: pasted }, 'paste')}><span data-testid="import-use-paste">{app.t('imports.paste.use')}</span></Button></div>
          {source && prepared && (
            <div data-testid="import-source">
              <strong>{source.fileName}</strong>{' '}
              {source.sheets.length > 1 && (
                <label>{app.t('imports.sheet')}{' '}
                  <select class="input" value={prepared.sheet.name} data-testid="import-sheet" onChange={(event) => { setSheetName((event.target as HTMLSelectElement).value); setMapping(undefined); }}>
                    {source.sheets.map((sheet) => <option key={sheet.name} value={sheet.name}>{sheet.name}</option>)}
                  </select>
                </label>
              )}
              <p>{prepared.headers ? app.t('imports.headersAt', { row: prepared.headers.row, sheet: prepared.sheet.name }) : app.t('imports.noHeaders')}{' '}{app.t('imports.source.rows', { count: prepared.rows.length })}</p>
            </div>
          )}
        </div>
      )}

      {step === 'mapping' && profile && prepared && (
        <div>
          {prepared.missing.length > 0 && <p class="imports__warning" data-testid="import-missing">{app.t('imports.mapping.missing', { columns: prepared.missing.map((column) => column.label).join(', ') })}</p>}
          <div class="imports__scroll">
            <table class="table" data-testid="import-mapping">
              <thead><tr><th>{app.t('imports.mapping.column')}</th><th>{app.t('imports.mapping.header')}</th></tr></thead>
              <tbody>
                {profile.columns.map((column) => (
                  <tr key={column.key}>
                    <td>{column.label}{column.required && <span class="imports__muted"> ({app.t('imports.mapping.required')})</span>}</td>
                    <td>
                      <select class="input" value={prepared.mapping[column.key] ?? ''} data-testid={`import-map-${column.key}`} onChange={(event) => setMapping({ ...prepared.mapping, [column.key]: (event.target as HTMLSelectElement).value })}>
                        <option value="">{app.t('imports.mapping.none')}</option>
                        {(prepared.headers?.headers ?? []).filter((header) => header !== '').map((header) => <option key={header} value={header}>{header}</option>)}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {step === 'preview' && plan && active && counts && (
        <div>
          <p data-testid="import-rows">{app.t('imports.preview.rows', { count: plan.result.rowsRead, eligible: plan.result.rowsEligible })}</p>
          <div class="imports__choices">
            {(profile?.offered ?? CHOICES).map((key) => (
              <label key={key}>
                <input type="checkbox" checked={active[key]} data-testid={`import-choice-${key}`} onChange={(event) => setChoices({ ...active, [key]: (event.target as HTMLInputElement).checked })} />{' '}
                {app.t(`imports.choice.${key}`, { count: counts[key] })}
              </label>
            ))}
            {usesYear && <label>{app.t('imports.year')}{' '}<input class="input" type="number" value={year} data-testid="import-year" onChange={(event) => setYear(Number((event.target as HTMLInputElement).value) || year)} /></label>}
          </div>
          <div class="imports__filters">
            <Button size="sm" pressed={filter === 'all'} onClick={() => setFilter('all')}>{app.t('imports.filter.all')} ({plan.lines.length})</Button>
            {STATUSES.map((status) => (
              <Button key={status} size="sm" pressed={filter === status} onClick={() => setFilter(status)}>
                <span data-testid={`import-count-${status}`}>{app.t(`imports.status.${status}`)} ({plan.lines.filter((line) => line.status === status).length})</span>
              </Button>
            ))}
          </div>
          <div class="imports__scroll">
            <table class="table" data-testid="import-lines">
              <thead><tr><th>{app.t('imports.line.row')}</th><th>{app.t('imports.line.outcome')}</th><th>{app.t('imports.line.notes')}</th></tr></thead>
              <tbody>
                {lines.slice(0, SHOWN_LINES).map((line) => (
                  <tr key={line.row} data-status={line.status}>
                    <td>{line.row}</td>
                    <td><span class={`imports__status imports__status--${line.status}`}>{app.t(`imports.status.${line.status}`)}</span></td>
                    <td>{line.notes.join(' ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {lines.length > SHOWN_LINES && <p class="imports__muted">{app.t('imports.preview.more', { count: lines.length - SHOWN_LINES })}</p>}
          <pre class="imports__report" data-testid="import-preview-report">{plan.result.buildReport()}</pre>
        </div>
      )}

      {step === 'report' && outcome && (
        <div>
          <h3>{outcome.title}</h3>
          <p data-testid="import-status">{outcome.status}</p>
          <pre class="imports__report" data-testid="import-report">{outcome.report}</pre>
        </div>
      )}
    </Dialog>
  );
}
