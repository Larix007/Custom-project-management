// The windows of the variance report: its filters (F-VAR-03, one gesture of
// the history for all of them) and the journal of the events of the project,
// whole or for one month (F-VAR-12, F-VAR-13). An event is a record of the
// pack: the generic record screen creates and edits it.
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { varianceContext, type VarianceContext } from '../../../application/variance/context';
import { commentPreset, eventOptions, eventsOf } from '../../../application/variance/events';
import { checkFilters, readFilters, saveFilters, typedFilters, type TypedFilters } from '../../../application/variance/filters';
import { hasVersions, versionsOf } from '../../../application/variance/reader';
import { wordsOf } from '../../../application/variance/report';
import { eventFormChoices } from '../../../application/work/events';
import type { Rec } from '../../../domain/model/records';
import type { MonthKey } from '../../../domain/util/dates';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { Field } from '../../kit/Field';
import { DataGrid, type GridColumn } from '../../kit/grid';
import { TextInput } from '../../kit/inputs';
import { Select } from '../../kit/Select';
import { useApp, useDataVersion } from '../../shell/app-context';
import { OptionsDialog } from './OptionsDialog';
import { servicesOf, varianceUi, warn } from './state';

function FiltersDialog({ ctx, projectId, onClose }: { ctx: VarianceContext; projectId: string; onClose(): void }): JSX.Element {
  const app = useApp();
  const { t } = app;
  const [before] = useState<TypedFilters>(() => typedFilters(readFilters(ctx)));
  const [typed, setTyped] = useState<TypedFilters>(before);
  const [problem, setProblem] = useState<{ field: string; text: string } | null>(null);
  const names = ctx.options.filters;
  const versions = versionsOf(ctx, projectId);
  const apply = (): void => {
    // R-VAR-43: a field left as it was is not checked again; the first refusal is said beside its field.
    const checked = checkFilters(ctx, typed, before);
    if (!checked.ok) { setProblem({ field: checked.refusal.code === 'VAR_VERSION' ? 'version' : 'statusMonth', text: app.say(checked.refusal) }); return; }
    const saved = saveFilters(ctx, checked.value);
    if (!saved.ok) { warn(app, saved.refusal); return; }
    onClose();
  };
  const error = (field: string): string | undefined => (problem?.field === field ? problem.text : undefined);
  const onKeyDown = (event: KeyboardEvent): void => { if (event.key === 'Enter') { event.preventDefault(); apply(); } };
  return (
    <Dialog
      title={t('variance.filters.title')} onClose={onClose} testId="variance-filters"
      footer={<>
        <Button onClick={onClose}>{t('variance.filters.cancel')}</Button>
        <Button variant="primary" onClick={apply} data-testid="variance-filters-apply">{t('variance.filters.apply')}</Button>
      </>}
    >
      <div class="stack">
        {names.versionSetting && hasVersions(ctx) ? (
          <Field
            id="variance-filter-version" label={t('variance.filters.version')} error={error('version')}
            help={`${t('variance.filters.versionHelp')}${versions.length > 0 ? ` (${versions.map((version) => `v${version.number}`).join(', ')})` : ''}`}
          >
            <TextInput id="variance-filter-version" value={typed.version} invalid={!!error('version')} autoFocus onInput={(version) => { setTyped({ ...typed, version }); setProblem(null); }} onKeyDown={onKeyDown} />
          </Field>
        ) : null}
        {names.statusMonthSetting ? (
          <Field id="variance-filter-month" label={t('variance.filters.statusMonth')} help={t('variance.filters.statusMonthHelp')} error={error('statusMonth')}>
            <TextInput
              id="variance-filter-month" value={typed.statusMonth} placeholder="yyyy-mm" invalid={!!error('statusMonth')}
              onInput={(statusMonth) => { setTyped({ ...typed, statusMonth }); setProblem(null); }} onKeyDown={onKeyDown}
            />
          </Field>
        ) : null}
        {names.totalSetting ? (
          <label class="variance-check">
            <input type="checkbox" checked={typed.showTotal} data-testid="variance-filter-total" onChange={(event) => setTyped({ ...typed, showTotal: (event.target as HTMLInputElement).checked })} />
            {' '}{t('variance.filters.total')}
          </label>
        ) : null}
      </div>
    </Dialog>
  );
}

function EventsDialog({ ctx, projectId, month, onClose }: { ctx: VarianceContext; projectId: string; month?: MonthKey; onClose(): void }): JSX.Element | null {
  const app = useApp();
  const { t, ws } = app;
  useDataVersion();
  const options = eventOptions(ctx);
  if (!options) return null;
  const words = wordsOf(ctx);
  const events = eventsOf(ctx, projectId, month);
  const def = ws.store.entityDef(options.entity);
  const title = (key: string | undefined): string => def?.fields.find((field) => field.key === key)?.label ?? '';
  const dateText = app.formats().date;
  const monthText = (value: unknown): string => (typeof value === 'string' && /^\d{4}-\d{2}/.test(value) ? words.month(value.slice(0, 7) as MonthKey) : '');
  const open = (id: string): void => { onClose(); app.openRecord(options.entity, id, events.map((event) => event.id)); };
  const create = (): void => {
    const preset = month ? commentPreset(ctx, projectId, month, words.month(month)) : undefined;
    onClose();
    if (preset) app.openCreate(preset.entity, { ...preset.values, [options.fields.description]: '' }, preset.hidden);
    else app.openCreate(options.entity, { [options.fields.project]: projectId }, [options.fields.project]);
  };
  const textOf = (event: Rec, key: string): string => (typeof event[key] === 'string' ? event[key] as string : '');
  const columns: GridColumn<Rec>[] = [
    { id: 'date', title: title(options.fields.date), kind: 'date', width: 120, value: (event) => textOf(event, options.fields.date), text: (event) => (textOf(event, options.fields.date) === '' ? '' : dateText(textOf(event, options.fields.date))) },
    ...(options.fields.month ? [{ id: 'month', title: title(options.fields.month), kind: 'text', width: 120, value: (event: Rec) => String(event[options.fields.month!] ?? '').slice(0, 7), text: (event: Rec) => monthText(event[options.fields.month!]) } satisfies GridColumn<Rec>] : []),
    {
      id: 'description', title: title(options.fields.description), kind: 'text', width: 420, value: (event) => String(event[options.fields.description] ?? ''),
      render: (event, text) => <button type="button" class="grid__link" data-grid-ignore="" onClick={() => open(event.id)}>{text || '—'}</button>,
    },
  ];
  return (
    <Dialog
      wide title={month ? t('variance.events.titleMonth', { month: words.month(month) }) : t('variance.events.title')} onClose={onClose} testId="variance-events"
      footer={<>
        {month ? <Button onClick={() => varianceUi.set({ events: { projectId } })} data-testid="variance-events-all">{t('variance.events.all')}</Button> : null}
        {ws.store.readOnly().on ? null : <Button icon="plus" onClick={create} data-testid="variance-events-new">{t('variance.events.new')}</Button>}
        <Button variant="primary" onClick={onClose}><span data-autofocus>{t('variance.events.close')}</span></Button>
      </>}
    >
      {options.fields.month ? (
        // R-SCH-76: the filter of the journal: every month first, then the months around today ("Nov 2026").
        <Field id="variance-events-month" label={title(options.fields.month)}>
          <Select
            id="variance-events-month" label={title(options.fields.month)} choices={eventFormChoices(ws, projectId, undefined, month).filterMonths} value={month ?? ''}
            onChange={(value) => varianceUi.set({ events: value ? { projectId, month: value as MonthKey } : { projectId } })}
          />
        </Field>
      ) : null}
      {events.length === 0 ? <p class="muted" data-testid="variance-events-none">{t('variance.events.none')}</p> : (
        // R-SCH-76: the journal is a table like another (principle B); its description opens the event, a double click too.
        <DataGrid<Rec>
          testId="variance-events-list" label={t('variance.events.title')} columns={columns} rows={events} rowId={(event) => event.id} selectable={false}
          embedded stateKey="variance.events" features={{ fill: false }} onOpenRow={(event) => open(event.id)}
        />
      )}
    </Dialog>
  );
}

/** What the commands and the view ask to show above the page. */
export function VarianceOverlays(): JSX.Element | null {
  const app = useApp();
  const [, redraw] = useState(0);
  useEffect(() => varianceUi.subscribe(() => redraw((n) => n + 1)), []);
  const state = varianceUi.get();
  const ctx = state.filters || state.events || state.options ? varianceContext(servicesOf(app)) : undefined;
  if (!ctx) return null;
  const close = (): void => varianceUi.set({});
  if (state.options) return <OptionsDialog ctx={ctx} onClose={close} />;
  if (state.filters) return <FiltersDialog ctx={ctx} projectId={state.filters.projectId} onClose={close} />;
  if (state.events) return <EventsDialog key={state.events.month ?? ''} ctx={ctx} projectId={state.events.projectId} month={state.events.month} onClose={close} />;
  return null;
}
