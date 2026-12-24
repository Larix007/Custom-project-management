// The developer tools, behind the developer mode (F-APP-15, F-APP-16,
// C-APP-24): the stored tables read as they are (the "data sheets"
// of the Tracker), the durations measured (C-APP-23) and a diagnostic of the
// running application. Nothing can be edited here.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { SYSTEM_FIELDS } from '../../../domain/model/records';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { Tabs } from '../../kit/Tabs';
import { useApp, useDataVersion, useUi } from '../../shell/app-context';
import { upkeepOf } from '../../shell/upkeep';
import { panelOf } from './panel-state';

const ROWS_SHOWN = 50;
const text = (value: unknown): string => (value === null || value === undefined ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value));

export function DeveloperDialog(): JSX.Element {
  const app = useApp();
  const { t, ws } = app;
  useDataVersion();
  const upkeep = upkeepOf(app);
  const state = panelOf(app);
  const saveState = useUi((ui) => ui.saveState);
  const [tab, setTab] = useState<'tables' | 'timings' | 'diagnostics'>('tables');
  const schema = ws.store.schema();
  const [entity, setEntity] = useState<string>(schema[0]?.key ?? '');
  const def = ws.store.entityDef(entity);
  const all = def ? ws.store.table(def.key).all({ includeDeleted: true }) : [];
  const columns = def ? ['id', ...def.fields.map((field) => field.key), ...SYSTEM_FIELDS.filter((key) => key !== 'id')] : [];
  const locked = ws.store.readOnly();
  const timings = [...upkeep.timings()].reverse();
  const close = (): void => state.set(null);

  return (
    <Dialog
      title={t('maintenance.dev.title')} onClose={close} wide testId="developer-dialog"
      footer={(
        <>
          <Button variant="ghost" onClick={() => void app.run('maintenance.crashTest')} data-testid="developer-crash">{t('maintenance.dev.crash')}</Button>
          <Button onClick={close} data-autofocus data-testid="developer-close">{t('kit.close')}</Button>
        </>
      )}
    >
      <Tabs
        tabs={[{ id: 'tables', label: t('maintenance.dev.tables'), count: schema.length }, { id: 'timings', label: t('maintenance.dev.timings'), count: timings.length }, { id: 'diagnostics', label: t('maintenance.dev.diagnostics') }]}
        active={tab} onChange={(id) => setTab(id as typeof tab)} label={t('maintenance.dev.title')}
      />
      {tab === 'tables' ? (
        <div class="upkeep__inspector" data-testid="developer-tables">
          <p class="muted">{t('maintenance.dev.warning')}</p>
          <label class="upkeep__filter">
            <span>{t('maintenance.dev.inspect')}</span>
            <select class="input" value={entity} data-testid="developer-entity" onChange={(event) => setEntity(event.currentTarget.value)}>
              {schema.map((one) => {
                const rows = ws.store.table(one.key).all({ includeDeleted: true });
                const living = ws.store.table(one.key).all().length;
                return <option key={one.key} value={one.key}>{`${one.key} — ${t('maintenance.dev.rows', { count: living })}${rows.length > living ? `, ${t('maintenance.dev.deleted', { count: rows.length - living })}` : ''}`}</option>;
              })}
            </select>
          </label>
          <p class="muted" data-testid="developer-rows" data-total={all.length}>{t('maintenance.dev.first', { count: Math.min(ROWS_SHOWN, all.length), total: all.length })}</p>
          <div class="upkeep__tablewrap">
            <table class="upkeep__table">
              <thead><tr>{columns.map((column) => <th key={column}>{column}</th>)}</tr></thead>
              <tbody>
                {all.slice(0, ROWS_SHOWN).map((row) => (
                  <tr key={row.id}>{columns.map((column) => <td key={column}>{text((row as unknown as Record<string, unknown>)[column])}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
      {tab === 'timings' ? (
        <div data-testid="developer-timings">
          {timings.length === 0 ? <p class="muted">{t('maintenance.dev.noTimings')}</p> : (
            <table class="upkeep__table">
              <tbody>
                {timings.map((timing, index) => (
                  <tr key={`${timing.at}.${index}`}><td>{timing.at.replace('T', ' ').slice(0, 19)}</td><td>{timing.label}</td><td class="num">{`${(timing.milliseconds / 1000).toFixed(3)} s`}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : null}
      {tab === 'diagnostics' ? (
        <ul class="upkeep__diagnostics" data-testid="developer-diagnostics">
          <li>{`${upkeep.build.title} ${upkeep.build.version}${upkeep.build.build ? ` (${upkeep.build.build})` : ''}`}</li>
          <li>{`${ws.config.pack().id} v${ws.config.pack().version}`}</li>
          <li>{t('maintenance.dev.undo', { undo: ws.store.undoStack().length, redo: ws.store.redoStack().length })}</li>
          <li>{t('maintenance.dev.commands', { count: app.registry.list({ includeHidden: true }).length })}</li>
          <li>{t('maintenance.dev.save', { state: app.booted.durable ? saveState : 'memory' })}</li>
          <li>{locked.on ? t('maintenance.dev.readOnly', { reason: locked.reason ?? '' }) : t('maintenance.dev.writable')}</li>
          <li>{window.location.hash || '#/'}</li>
        </ul>
      ) : null}
    </Dialog>
  );
}
