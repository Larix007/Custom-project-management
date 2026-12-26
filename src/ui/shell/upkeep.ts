// What the shell does to look after the workspace while it is open: the
// activity log of the device (operations and errors, R-APP-40), the reports
// the features give after a save (R-BUD-88), the notice of a newer version
// adapted to a single file (R-APP-62), the automatic backup of the day and
// the warning when the storage of the device fills up. Nothing here knows a
// pack: names, wording and setting keys come from `features.shell`.
import type { UpdateReport } from '../../application/config/updates';
import { createActivityLog, type ActivityLog } from '../../application/maintenance';
import { saveReportsFor } from '../../application/plugins/plugins';
import { takeDailyBackup } from '../../application/workspace/restore-points';
import { openingSay, claimWriting, otherWriterReason, stampWriter } from '../../application/workspace/upgrade';
import {
  compareSemver, errorCode, errorReport, formatBytes, quotaLevel, quotaShare, quotaToTell, shellSettingKeys, writerNotice, type ShellFeature,
} from '../../domain/maintenance';
import { DEFAULT_BACKUPS, DEFAULT_LOG_LINES } from '../../domain/model/preferences';
import type { ChangeSet } from '../../domain/model/records';
import { ENGINE_SCHEMA } from '../../domain/workspace/format';
import type { App } from './app-model';

export interface Timing {
  label: string;
  milliseconds: number;
  at: string;
}

export interface Upkeep {
  log: ActivityLog;
  /** What the pack says of the shell; undefined when it says nothing. */
  feature: ShellFeature | undefined;
  keys: { developer: string; perf: string; logLines: string; backups: string };
  /** The application as the "About" box names it: the pack's own title and version when it gives them. */
  build: { title: string; version: string; build: string; date: string };
  engineSchema: number;
  developer(): boolean;
  /** Starts a measure; the function returned ends it, keeps it for the diagnostics and logs it when durations are logged. */
  measure(label: string): () => number;
  timings(): readonly Timing[];
}

const TIMINGS_KEPT = 60;
const QUOTA_TOLD_KEY = 'jalons.quota.told';
const registry = new WeakMap<App, Upkeep>();

/** The upkeep services of a running application, made at the first call. */
export function upkeepOf(app: App): Upkeep {
  const known = registry.get(app);
  if (known) return known;
  const { ws, env } = app;
  const feature = ws.config.feature<ShellFeature>('shell');
  const keys = shellSettingKeys(feature);
  const host = env.host;
  const timings: Timing[] = [];
  const log = createActivityLog({
    memory: env.memory, clock: env.clock, timer: host ? () => host.now() : undefined,
    // The retention is a setting: read at each write.
    bounds: () => ({ maxLines: Math.max(50, ws.settings.getNumber(keys.logLines, DEFAULT_LOG_LINES)) }),
    perf: () => ws.settings.getBool(keys.perf, false),
  });
  const upkeep: Upkeep = {
    log, feature, keys,
    build: {
      title: feature?.application?.title ?? app.t('app.name'),
      version: feature?.application?.version ?? host?.build.version ?? '0.0.0',
      build: feature?.application?.build ?? host?.build.date.slice(0, 10) ?? '',
      date: host?.build.date ?? '',
    },
    engineSchema: ENGINE_SCHEMA,
    developer: () => ws.settings.getBool(keys.developer, false),
    measure(label) {
      const started = host?.now() ?? 0;
      const end = log.measure(label);
      return () => {
        end();
        const milliseconds = Math.max(0, (host?.now() ?? 0) - started);
        timings.push({ label, milliseconds, at: env.clock() });
        if (timings.length > TIMINGS_KEPT) timings.shift();
        return milliseconds;
      };
    },
    timings: () => timings,
  };
  registry.set(app, upkeep);
  return upkeep;
}

/** The report of a failure: what the user reads, then what a developer needs. */
export function failureReport(error: { name?: string; message?: string; stack?: string }, facts: {
  source: string; version: string; pack: string; at: string; route: string; wrong: string; code: string;
}): string {
  const code = errorCode(error.name && error.name.length > 0 ? error.name : 'Error');
  const head = errorReport(facts.source, error.message ?? '', code, { wrong: facts.wrong, code: facts.code });
  const stack = (error.stack ?? '').split('\n').slice(0, 8).map((line) => line.trim()).filter((line) => line.length > 0);
  return [head, '', `${facts.version} - ${facts.pack}`, `${facts.at} - ${facts.route}`, ...stack].join('\n');
}

/** One line of the log for a change of the store; '' for what is not a gesture of the user. */
export function changeLine(change: Pick<ChangeSet, 'kind' | 'gesture'>): string {
  const label = change.gesture?.label ?? '';
  switch (change.kind) {
    case 'tx': return label;
    case 'undo': return `Undo: ${label}`;
    case 'redo': return `Redo: ${label}`;
    case 'delete': return label;
    case 'restore': return label;
    case 'load': return label.length > 0 ? `Load: ${label}` : 'Load';
    default: return '';
  }
}

/** After a written gesture, what the features have to say of it (R-BUD-88); an undone or redone gesture is not reported. */
export function followReports(app: App): () => void {
  return app.ws.store.subscribe((change) => {
    if (change.kind !== 'tx') return;
    const reports = saveReportsFor(app.plugins, app, change);
    if (reports.length === 0) return;
    // Once the gesture is over: the drawer or the grid that wrote it has closed its own dialogs.
    setTimeout(() => {
      for (const report of reports) if (report.brief) app.notifier.note(report.text, { level: report.level ?? 'info' });
      for (const report of reports) if (!report.brief) void app.notifier.inform(report.text, { title: report.title, level: report.level ?? 'info' });
    }, 0);
  });
}

/**
 * What the opening tells the user of the updates of the delivered data (R-APP-61): one note of what was done, and what
 * must be read apart. Nothing in a workspace just created: it was delivered up to date.
 */
export function updateNotices(updates: Pick<UpdateReport, 'summary' | 'warnings'>, created: boolean): { note?: string; warnings: string[] } {
  if (created) return { warnings: [...updates.warnings] };
  return { ...(updates.summary.length > 0 ? { note: updates.summary } : {}), warnings: [...updates.warnings] };
}

/** Says, when it must be said, that the storage of this device fills up. */
async function watchQuota(app: App): Promise<void> {
  const { env, notifier, t } = app;
  const usage = await env.host?.usage();
  if (!usage || !(usage.quota > 0)) return;
  const level = quotaLevel(usage.used, usage.quota);
  if (!quotaToTell(level, env.memory.get(QUOTA_TOLD_KEY))) {
    if (level === 'ok') env.memory.set(QUOTA_TOLD_KEY, 'ok');
    return;
  }
  env.memory.set(QUOTA_TOLD_KEY, level);
  const decimal = app.formats().decimal;
  const params = { usage: formatBytes(usage.used, decimal), quota: formatBytes(usage.quota, decimal), percent: Math.round(quotaShare(usage.used, usage.quota) * 100) };
  upkeepOf(app).log.write(`Storage: ${params.usage} of ${params.quota} (${params.percent} %)`, 'WARN', 'storage');
  void notifier.inform(t(level === 'critical' ? 'maintenance.quota.critical' : 'maintenance.quota.warning', params), { level: level === 'critical' ? 'error' : 'warning' });
}

/** A page that is reloaded may claim the writing before the page it replaces has let go: asked again, briefly. */
const WRITER_RETRY_MS = 300;
const WRITER_RETRIES = 4;

/**
 * Starts the upkeep of an opened workspace; the function returned stops it.
 * Nothing here may break the opening: every step is a courtesy.
 */
export function followUpkeep(app: App, opening: { milliseconds?: number } = {}): () => void {
  const { ws, env, notifier, t } = app;
  const upkeep = upkeepOf(app);
  const { log } = upkeep;
  const pack = ws.config.pack();
  const records = ws.store.schema().reduce((sum, def) => sum + ws.store.table(def.key).all().length, 0);
  log.write(`${upkeep.build.title} ${upkeep.build.version} - workspace opened (${pack.id} v${pack.version}, ${records} records${ws.store.readOnly().on ? ', read-only' : ''})`, 'INFO', 'open');
  if (opening.milliseconds !== undefined && ws.settings.getBool(upkeep.keys.perf, false)) log.write(`open workspace: ${Math.round(opening.milliseconds)} ms`, 'PERF', 'open');
  // R-APP-60: the updates of the delivered data ran before the log opened; every line of theirs is written now, a failure as a warning.
  for (const line of ws.updates.journal) log.write(line.message, line.level, 'updates');
  for (const warning of ws.updates.warnings) log.write(warning, 'WARN', 'updates');
  const said = updateNotices(ws.updates, ws.created);
  if (said.note !== undefined) {
    log.write(said.note, 'INFO', 'updates');
    notifier.note(said.note, { duration: 10000 });
  }
  if (said.warnings.length > 0) void notifier.inform(t('update.warnings', { lines: said.warnings.join('\n') }), { title: t('update.warnings.title'), level: 'warning' });

  // The operations: one line a gesture, as it is named in the history.
  const stopLog = ws.store.subscribe((change) => {
    const line = changeLine(change);
    if (line.length > 0) log.write(line, 'INFO', change.kind);
  });
  const stopReports = followReports(app);

  // The errors nobody caught: written to the log, never shown twice.
  const onError = (event: ErrorEvent): void => log.write(`${event.message} (${event.filename.split('/').pop() ?? ''}:${event.lineno})`, 'ERROR', 'window');
  const onRejection = (event: PromiseRejectionEvent): void => log.write(String((event.reason as Error | undefined)?.message ?? event.reason), 'ERROR', 'promise');
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);

  // A single file announces nothing: the workspace remembers the application that wrote it last (R-APP-62).
  let stamped = false;
  const stamp = (): void => {
    if (stamped) return;
    stamped = true;
    try {
      const last = stampWriter(ws.store, { version: upkeep.build.version, build: upkeep.build.build }, compareSemver);
      const notice = writerNotice(last, upkeep.build, { available: t('maintenance.update.available'), readOnlyUntil: t('maintenance.update.readOnlyUntil') });
      if (notice.length > 0) {
        log.write(notice, 'INFO', 'update');
        void notifier.inform(notice, { title: t('maintenance.update.title') });
      }
    } catch (error) {
      log.write(String((error as Error).message ?? error), 'WARN', 'update');
    }
  };

  // One window writes the stored workspace at a time (R-APP-07, R-APP-08): any other one reads.
  let stopped = false;
  const otherWindow = otherWriterReason(openingSay(ws.i18n), t('maintenance.readonly.otherWindow'));
  const settle = (writer: boolean): void => {
    if (stopped) return;
    if (!writer) {
      if (ws.store.readOnly().on) return;
      app.setReadOnly(otherWindow);
      log.write('Another window has this workspace open and writes it: this one is read-only', 'WARN', 'open');
      return;
    }
    if (ws.store.readOnly().on && ws.store.readOnly().reason === otherWindow) {
      // The window it replaced has let go (a page reloaded asks before the old one is gone).
      app.setReadOnly(null);
      log.write('The other window is closed: this one writes the workspace', 'INFO', 'open');
    }
    if (!ws.store.readOnly().on) stamp();
  };
  const pause = (): Promise<void> => new Promise((resolve) => { setTimeout(resolve, WRITER_RETRY_MS); });
  void claimWriting(env.host).then(async (writer) => {
    settle(writer);
    if (writer || stopped) return;
    await pause();
    settle(await claimWriting(env.host, WRITER_RETRIES, pause));
  });

  // The backup of the day and the room left: after the screen is shown.
  const later = setTimeout(() => {
    if (!ws.store.readOnly().on) {
      void takeDailyBackup(env, ws, ws.settings.getNumber(upkeep.keys.backups, DEFAULT_BACKUPS))
        .then((point) => { if (point) log.write(`Automatic backup taken (${point.records} records)`, 'INFO', 'backup'); })
        .catch((error: unknown) => log.write(`Automatic backup failed: ${String((error as Error).message ?? error)}`, 'WARN', 'backup'));
    }
    void watchQuota(app).catch(() => undefined);
  }, 1500);

  return () => {
    stopped = true;
    clearTimeout(later);
    stopLog();
    stopReports();
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onRejection);
  };
}
