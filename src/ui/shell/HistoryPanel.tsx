// The history panel (architecture § 8 bis A): every gesture of the workspace,
// who made it and when, what it changed record by record, and the ways back -
// undo up to here, undo only this, come back to this point, redo. Opened from
// the top bar and by Ctrl+Shift+H.
import type { JSX } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import {
  entryDetails, filterChoices, filterLines, historyLines, type ChangeDetail, type HistoryFilter, type HistoryLine, type PanelContext,
} from '../../application/history/panel';
import { recordTitle } from '../../domain/records';
import { Button } from '../kit/Button';
import { Drawer } from '../kit/Drawer';
import { EmptyState } from '../kit/EmptyState';
import { DataGrid, type GridColumn } from '../kit/grid';
import { Icon } from '../kit/icons';
import { SearchInput } from '../kit/inputs';
import { Select } from '../kit/Select';
import { Tabs } from '../kit/Tabs';
import { useApp, useDataVersion, useUi } from './app-context';
import type { App } from './app-model';
import { redoEntry, undoEntry, undoUpTo } from './history-actions';
import { countsText, exactTime, HISTORY_PAGE, namedDef, shownValue, whenText, type ValueContext } from './history-model';
import { RestorePoints } from './RestorePoints';

type FieldChange = ChangeDetail['fields'][number];

function Detail({ detail, values }: { detail: ChangeDetail; values: ValueContext }): JSX.Element {
  const app = useApp();
  const { t } = app;
  const columns: GridColumn<FieldChange>[] = [
    { id: 'field', title: t('history.field'), kind: 'text', width: 130, value: (change) => change.label },
    { id: 'before', title: t('history.before'), kind: 'text', width: 140, value: (change) => (detail.op === 'insert' ? '' : shownValue(change.field, change.before, values)) },
    { id: 'after', title: t('history.after'), kind: 'text', width: 140, value: (change) => (detail.op === 'remove' ? '' : shownValue(change.field, change.after, values)) },
  ];
  return (
    <div class="history__record" data-testid="history-record">
      <div class="history__record-head">
        <span class={`history__op history__op--${detail.op}`}>{t(`history.op.${detail.op}`)}</span>
        <span class="muted">{detail.entityLabel}</span>
        <strong>{detail.title}</strong>
      </div>
      {detail.fields.length > 0 ? (
        // What a gesture changed in a record is a table like another (principle B): sorted, filtered, copied, exported.
        <DataGrid<FieldChange>
          label={`${detail.entityLabel} ${detail.title}`} columns={columns} rows={detail.fields} rowId={(change) => change.key} selectable={false}
          embedded={{ maxRows: 12 }} stateKey="history.fields" features={{ fill: false, group: false }}
          rowAttributes={(change) => ({ 'data-testid': 'history-field', 'data-field': change.key })}
        />
      ) : null}
    </div>
  );
}

function Line({ line, ctx, values, now }: { line: HistoryLine; ctx: PanelContext; values: ValueContext; now: string }): JSX.Element {
  const app = useApp();
  const { t } = app;
  const [open, setOpen] = useState(false);
  const locked = app.ws.store.readOnly();
  const reason = locked.on ? t('readOnly.banner', { reason: locked.reason ?? '' }) : false;
  const counts = countsText(line);
  return (
    <li class={`history__line history__line--${line.state}`} data-testid="history-line" data-state={line.state} data-id={line.id}>
      <button
        type="button" class="history__summary" aria-expanded={open ? 'true' : 'false'} onClick={() => setOpen(!open)}
        title={t('history.details', { label: line.label })} data-testid="history-toggle"
      >
        <Icon name={open ? 'chevronDown' : 'chevronRight'} size="sm" />
        <span class="history__label">{line.label}</span>
        {line.state === 'undone' ? <span class="history__badge history__badge--undone">{t('history.undone')}</span> : null}
        {line.system ? <span class="history__badge">{t('history.system')}</span> : null}
        {line.merged > 1 ? <span class="history__badge">{t('history.merged', { count: line.merged })}</span> : null}
      </button>
      <div class="history__meta">
        {line.by ? <span data-testid="history-who">{line.by}</span> : null}
        <time dateTime={line.at} title={exactTime(line.at)}>{whenText(t, line.at, now)}</time>
        <span class="history__exact">{exactTime(line.at)}</span>
        <span>{counts.length > 0 ? counts : line.config ? t('history.config') : t('history.records', { count: line.records })}</span>
      </div>
      <div class="history__actions" role="group" aria-label={t('history.actions', { label: line.label })}>
        {line.state === 'undone' ? (
          <Button size="sm" icon="redo" disabled={reason} onClick={() => void redoEntry(app, line.id)} data-testid="history-redo">{t('history.redo')}</Button>
        ) : (
          <>
            <Button
              size="sm" icon="undo" disabled={reason} title={line.later > 0 ? t('history.undoToHelp', { count: line.later }) : undefined}
              onClick={() => void undoUpTo(app, line.id, true)} data-testid="history-undo-to"
            >{t('history.undoTo')}</Button>
            <Button size="sm" variant="ghost" disabled={reason} title={t('history.undoOnlyHelp')} onClick={() => void undoEntry(app, line.id)} data-testid="history-undo-only">
              {t('history.undoOnly')}
            </Button>
            {line.later > 0 ? (
              <Button
                size="sm" variant="ghost" disabled={reason} title={t('history.revertToHelp', { count: line.later })}
                onClick={() => void undoUpTo(app, line.id, false)} data-testid="history-revert-to"
              >{t('history.revertTo')}</Button>
            ) : null}
          </>
        )}
      </div>
      {open ? (
        <div class="history__detail" data-testid="history-detail">
          {line.config ? <p class="muted">{t('history.config')}</p> : null}
          {entryDetails(line.entry, ctx).map((detail) => <Detail key={`${detail.entity}:${detail.id}`} detail={detail} values={values} />)}
        </div>
      ) : null}
    </li>
  );
}

function valueContext(app: App): ValueContext {
  const { t, ws } = app;
  const formats = app.formats();
  return {
    lists: ws.lists, kinds: (kind) => app.plugins.fieldKinds.get(kind), yes: t('common.yes'), no: t('common.no'),
    // Dates and numbers as the user in use reads them.
    group: formats.group, decimal: formats.decimal, date: formats.date,
    refLabel: (field, id) => app.refLabel(field, id), empty: t('history.emptyValue'),
  };
}

function HistoryList(): JSX.Element {
  const app = useApp();
  const { t, ws } = app;
  const version = useDataVersion();
  const [filter, setFilter] = useState<HistoryFilter>({});
  const [shown, setShown] = useState(HISTORY_PAGE);
  const ctx = useMemo<PanelContext>(() => ({ entityDef: (entity) => namedDef(ws.store.entityDef(entity), t), projectEntity: app.projectEntity }), [app, version]);
  const history = useMemo(() => ws.store.exportHistory(), [ws, version]);
  const lines = useMemo(() => historyLines(history, ctx), [history, ctx]);
  const choices = useMemo(() => filterChoices(lines, ctx), [lines, ctx]);
  const values = useMemo(() => valueContext(app), [app, version]);
  const kept = filterLines(lines, filter, ctx);
  const projectDef = ws.store.entityDef(app.projectEntity);
  const projects = projectDef ? ws.store.table(projectDef.key).all().map((rec) => ({ value: rec.id, label: recordTitle(projectDef, rec) })) : [];
  const now = app.env.clock();
  const set = (patch: Partial<HistoryFilter>): void => {
    setFilter({ ...filter, ...patch });
    setShown(HISTORY_PAGE);
  };
  const checkpoint = history.checkpoint;
  return (
    <div class="history" data-testid="history-list">
      <p class="muted">{t('history.lead')}</p>
      <div class="history__filters">
        <SearchInput name="history-filter" value={filter.text ?? ''} placeholder={t('history.filterText')} onInput={(text) => set({ text })} />
        <Select
          choices={choices.entities.map((entity) => ({ value: entity.key, label: entity.label }))} value={filter.entity ?? null} clearable
          label={t('history.filterEntity')} placeholder={t('history.filterEntity')} onChange={(entity) => set({ entity: entity ?? undefined })}
        />
        <Select
          choices={choices.users.map((user) => ({ value: user, label: user }))} value={filter.user ?? null} clearable
          label={t('history.filterUser')} placeholder={t('history.filterUser')} onChange={(user) => set({ user: user ?? undefined })}
        />
        {projects.length > 0 ? (
          <Select
            choices={projects} value={filter.project ?? null} clearable searchable={projects.length > 7}
            label={t('history.filterProject')} placeholder={t('history.filterProject')} onChange={(project) => set({ project: project ?? undefined })}
          />
        ) : null}
      </div>
      {lines.length === 0 ? <EmptyState title={t('history.empty')} />
        : kept.length === 0 ? <EmptyState title={t('history.noMatch')} /> : (
          <ol class="history__lines">
            {kept.slice(0, shown).map((line) => <Line key={`${line.state}:${line.id}`} line={line} ctx={ctx} values={values} now={now} />)}
          </ol>
        )}
      {kept.length > shown ? (
        <Button variant="ghost" onClick={() => setShown(shown + HISTORY_PAGE)} data-testid="history-more">{t('history.more', { count: kept.length - shown })}</Button>
      ) : null}
      {checkpoint ? (
        <p class="history__checkpoint" data-testid="history-checkpoint">
          <Icon name="info" size="sm" />
          <span>{t('history.checkpoint', { count: checkpoint.gestures, from: checkpoint.from.slice(0, 10), to: checkpoint.to.slice(0, 10) })}</span>
        </p>
      ) : null}
    </div>
  );
}

/** The drawer of the history and of the restore points; drawn only while it is open. */
export function HistoryPanel(): JSX.Element | null {
  const app = useApp();
  const { t } = app;
  const open = useUi((state) => state.history);
  const [tab, setTab] = useState<'history' | 'points'>('history');
  if (!open) return null;
  return (
    <Drawer title={t('history.title')} onClose={() => app.ui.set({ history: false })} wide testId="history-panel">
      <Tabs
        label={t('history.tabs')} active={tab} onChange={(id) => setTab(id === 'points' ? 'points' : 'history')}
        tabs={[{ id: 'history', label: t('history.title') }, { id: 'points', label: t('history.points') }]}
      />
      {tab === 'history' ? <HistoryList /> : (
        <RestorePoints
          env={app.env} t={t}
          onRestore={async (id) => {
            const yes = await app.notifier.confirm(t('history.pointRestoreConfirm'), { title: t('history.points'), yes: t('history.pointRestore'), no: t('kit.cancel') });
            if (!yes) return;
            const problem = await app.restore(id);
            if (!problem) app.notifier.note(t('history.pointRestored'));
            return problem;
          }}
          onErase={(id) => app.run('history.erasePoint', { args: { point: id } })}
          onTake={() => app.run('history.takePoint')}
        />
      )}
    </Drawer>
  );
}
