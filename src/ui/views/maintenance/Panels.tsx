// The maintenance windows, one at a time over the shell: the report of the
// verification with its repair (F-APP-19), "About" (F-APP-24), the keyboard
// sheet; the log and the developer tools have their own files.
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { plural } from '../../../application/i18n/i18n';
import { repairWorkspace } from '../../../application/maintenance';
import { formatBytes, quotaShare } from '../../../domain/maintenance';
import { META } from '../../../domain/model/kernel';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { Shortcut } from '../../kit/KeyCap';
import { copyText } from '../../kit/notify';
import { useApp, useDataVersion } from '../../shell/app-context';
import type { App } from '../../shell/app-model';
import { upkeepOf } from '../../shell/upkeep';
import { verifyNow } from './commands';
import { DeveloperDialog } from './DeveloperDialog';
import { LogDialog } from './LogDialog';
import { panelOf, type Panel } from './panel-state';

function usePanel(app: App): Panel | null {
  const state = panelOf(app);
  const [, redraw] = useState(0);
  useEffect(() => state.subscribe(() => redraw((count) => count + 1)), [state]);
  return state.get();
}

function VerifyDialog({ panel }: { panel: Extract<Panel, { kind: 'verify' }> }): JSX.Element {
  const app = useApp();
  const { t, ws, notifier } = app;
  const state = panelOf(app);
  const { result, report } = panel.outcome;
  const repairs = result.repairs.length;
  const locked = ws.store.readOnly();
  const repair = (): void => {
    const done = repairWorkspace(ws, result, upkeepOf(app).engineSchema, { label: t('maintenance.verify.gesture') });
    if (!done.ok) {
      void notifier.inform(app.say(done.refusal), { level: 'warning' });
      return;
    }
    upkeepOf(app).log.write(`Verify: ${done.value} ${plural(done.value, 'repair', 'repairs')} made`, 'INFO', 'verify');
    // Checked again at once: the window shows what is left.
    state.set({ kind: 'verify', outcome: verifyNow(app), repaired: done.value });
  };
  return (
    <Dialog
      title={t('maintenance.verify.title')} level={result.problems.length > 0 ? 'warning' : 'info'} onClose={() => state.set(null)} wide testId="verify-dialog"
      footer={(
        <>
          <Button icon="copy" variant="ghost" onClick={() => void copyText(report)}>{t('kit.copyText')}</Button>
          <Button onClick={() => state.set({ kind: 'verify', outcome: verifyNow(app) })} data-testid="verify-again">{t('maintenance.verify.again')}</Button>
          {repairs > 0 ? (
            <Button variant="primary" disabled={locked.on ? t('readOnly.banner', { reason: locked.reason ?? '' }) : false} title={t('maintenance.verify.repairHelp')} onClick={repair} data-testid="verify-repair">
              {t('maintenance.verify.repair', { count: repairs })}
            </Button>
          ) : null}
          <Button onClick={() => state.set(null)} data-autofocus data-testid="verify-close">{t('kit.close')}</Button>
        </>
      )}
    >
      {panel.repaired !== undefined ? <p class="upkeep__done" data-testid="verify-repaired">{t('maintenance.verify.repaired', { count: panel.repaired })}</p> : null}
      <pre class="upkeep__report" data-testid="verify-report" data-problems={result.problems.length} tabIndex={0}>{report}</pre>
      {repairs > 0 ? <p class="muted">{t('maintenance.verify.repairHelp')}</p> : null}
    </Dialog>
  );
}

function AboutDialog(): JSX.Element {
  const app = useApp();
  const { t, ws, env } = app;
  useDataVersion();
  const upkeep = upkeepOf(app);
  const state = panelOf(app);
  const [usage, setUsage] = useState<{ used: number; quota: number } | null>(null);
  useEffect(() => {
    let alive = true;
    void env.host?.usage().then((found) => { if (alive) setUsage(found); }).catch(() => undefined);
    return () => { alive = false; };
  }, [env]);
  const decimal = app.formats().decimal;
  const pack = ws.config.pack();
  const records = ws.store.schema().reduce((sum, def) => sum + ws.store.table(def.key).all().length, 0);
  // What the workspace weighs once written as a file: what "Export" would hand over.
  const own = env.host ? env.host.sizeOf(JSON.stringify(ws.store.exportTables())) : 0;
  const quota = usage && usage.quota > 0
    ? t('maintenance.about.storageQuota', { usage: formatBytes(usage.used, decimal), quota: formatBytes(usage.quota, decimal), percent: Math.round(quotaShare(usage.used, usage.quota) * 100) })
    : '';
  const created = ws.store.getMeta<string>(META.createdOn);
  const rows: [string, string, string][] = [
    ['version', t('maintenance.about.version'), upkeep.build.version],
    ['build', t('maintenance.about.build'), upkeep.build.build || '—'],
    ['builtOn', t('maintenance.about.builtOn'), upkeep.build.date ? app.formats().date(upkeep.build.date.slice(0, 10)) : '—'],
    ['pack', t('maintenance.about.pack'), `${pack.id} v${pack.version}`],
    ['schema', t('maintenance.about.schema'), t('maintenance.about.schemaValue', { stored: String(ws.store.getMeta(META.schemaVersion) ?? '—'), engine: upkeep.engineSchema })],
    ['updates', t('maintenance.about.updates'), String(ws.store.getMeta(META.packUpdateDone) ?? 0)],
    ['records', t('maintenance.about.records'), String(records)],
    ['storage', t('maintenance.about.storage'), t('maintenance.about.storageValue', { used: formatBytes(own, decimal), quota })],
    ['log', t('maintenance.about.log'), formatBytes(upkeep.log.size() * 2, decimal)],
    ['created', t('maintenance.about.created'), typeof created === 'string' && created.length >= 10 ? app.formats().date(created.slice(0, 10)) : '—'],
  ];
  const text = [upkeep.build.title, ...rows.map(([, label, value]) => `${label}: ${value}`)].join('\n');
  return (
    <Dialog
      title={t('maintenance.about.title')} onClose={() => state.set(null)} testId="about-dialog"
      footer={(
        <>
          <Button icon="copy" variant="ghost" onClick={() => void copyText(text)} data-testid="about-copy">{t('maintenance.about.copy')}</Button>
          <Button onClick={() => state.set(null)} data-autofocus data-testid="about-close">{t('kit.close')}</Button>
        </>
      )}
    >
      <h3 class="upkeep__name" data-testid="about-name">{upkeep.build.title}</h3>
      <dl class="upkeep__facts">
        {rows.map(([id, label, value]) => (
          <div key={id} class="upkeep__fact"><dt>{label}</dt><dd data-testid={`about-${id}`}>{value}</dd></div>
        ))}
      </dl>
    </Dialog>
  );
}

function KeysDialog(): JSX.Element {
  const app = useApp();
  const { t } = app;
  const state = panelOf(app);
  // Every command that answers to a key here, as the user set them (his own shortcuts included).
  const rows = app.personal.shortcuts.rows(app.ctx()).filter((row) => row.current.length > 0);
  const canEdit = app.plugins.pages.get('preferences') !== undefined;
  return (
    <Dialog
      title={t('maintenance.keys.title')} onClose={() => state.set(null)} wide testId="keys-dialog"
      footer={(
        <>
          {canEdit ? (
            <Button variant="ghost" icon="keyboard" onClick={() => { state.set(null); app.navigate({ page: 'preferences', section: 'shortcuts' }); }} data-testid="keys-edit">{t('maintenance.keys.edit')}</Button>
          ) : null}
          <Button onClick={() => state.set(null)} data-autofocus data-testid="keys-close">{t('kit.close')}</Button>
        </>
      )}
    >
      <div class="upkeep__keys" data-testid="keys-sheet" data-count={rows.length}>
        {rows.length === 0 ? <p class="muted">{t('maintenance.keys.none')}</p> : null}
        <ul class="upkeep__keylist">
          {rows.map((row) => <li key={row.id} data-command={row.id} data-keys={row.current}><span>{row.label}</span><Shortcut keys={row.current} /></li>)}
        </ul>
        <section class="upkeep__keygroup upkeep__keygroup--wide">
          <h4>{t('maintenance.keys.grid')}</h4>
          <p class="muted">{t('maintenance.keys.gridKeys')}</p>
        </section>
      </div>
    </Dialog>
  );
}

/** The overlay the shell draws: the window open, if any. */
export function MaintenancePanels(): JSX.Element | null {
  const app = useApp();
  const panel = usePanel(app);
  if (!panel) return null;
  switch (panel.kind) {
    case 'verify': return <VerifyDialog panel={panel} />;
    case 'log': return <LogDialog />;
    case 'about': return <AboutDialog />;
    case 'developer': return <DeveloperDialog />;
    case 'keys': return <KeysDialog />;
    default: return null;
  }
}
