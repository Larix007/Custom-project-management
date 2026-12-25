// The upkeep commands of the shell: reset the data of the workspace (with a
// restore point first, one gesture Undo takes back - F-APP-20, R-APP-48 to R-APP-52),
// save a copy, take the backup now, load and remove the demonstration the
// pack declares (F-APP-04), print the view, open "All commands".
import type { Command } from '../../application/commands';
import { demoBuilder, loadDemoWithSteps, loadedDemo, previewReset, removeDemo, resetWorkspace, type DemoBuilder } from '../../application/maintenance';
import { takeDailyBackup, takeRestorePoint } from '../../application/workspace/restore-points';
import { exportWorkspace } from '../../application/workspace/session';
import { copyFileName, joinLimited, type DemoDef, type ResetOptions, type ShellFeature } from '../../domain/maintenance';
import { DEFAULT_BACKUPS } from '../../domain/model/preferences';
import { SNAPSHOT_EXTENSION } from '../../domain/workspace/format';
import type { App } from './app-model';
import { surfaceOf } from './surface';
import { upkeepOf } from './upkeep';

const TABLES_NAMED = 12;

/** The labels of entities, bounded: what a question names. */
function tableNames(app: App, entities: readonly string[]): string {
  const labels = entities.map((key) => app.ws.store.entityDef(key)?.labelPlural ?? key);
  return joinLimited(labels, TABLES_NAMED, ', ', (count) => app.t('maintenance.verify.more', { count }));
}

/** Hands the workspace as a file named as a copy; resolves with the name. */
export async function saveCopy(app: App): Promise<string> {
  const { ws, env, t } = app;
  await ws.persistence?.flush();
  const file = exportWorkspace(env, ws, ws.settings.getText('organisation', '') || t('app.name'));
  const naming = upkeepOf(app).feature?.files;
  const name = copyFileName(file.fileName, { extension: SNAPSHOT_EXTENSION, copySuffix: `${naming?.copySuffix ?? ' - copy'} ${ws.clock().slice(0, 10)}` });
  env.files.saveText(name, file.text);
  upkeepOf(app).log.write(`Copy saved: ${name}`, 'INFO', 'copy');
  return name;
}

/** "Reset the workspace data": warning, the fate of the reference lists, a restore point, then one undoable gesture. */
async function reset(app: App): Promise<void> {
  const { ws, env, t, notifier } = app;
  const upkeep = upkeepOf(app);
  const options = (upkeep.feature as (ShellFeature & { reset?: ResetOptions }) | undefined)?.reset;
  const plan = previewReset({ services: ws, restore: true, options });
  const warned = await notifier.confirm(t('maintenance.reset.warning', { tables: tableNames(app, plan.emptied) }), {
    title: t('maintenance.reset.title'), level: 'warning', destructive: true, yes: t('maintenance.reset.go'), no: t('kit.cancel'),
  });
  if (!warned) return;
  // Yes keeps the reference lists, No restores them, Cancel changes nothing (R-APP-52).
  const answer = await notifier.ask(t('maintenance.reset.question', { tables: tableNames(app, plan.restored) }), {
    title: t('maintenance.reset.title'), yes: t('maintenance.reset.keep'), no: t('maintenance.reset.restore'), cancel: true, default: 'cancel',
  });
  if (answer === 'cancel') return;
  const restore = answer === 'no';
  // The workspace as it is now is set aside first: the reset is also undone from the restore points.
  await takeRestorePoint(env, ws, 'reset');
  const end = upkeep.measure('reset');
  const done = resetWorkspace({
    services: ws, restore, options, gesture: { label: t('maintenance.reset.gesture') },
    handlers: Object.fromEntries(app.plugins.updateHandlers.entries()),
    log: (level, message) => upkeep.log.write(message, level, 'reset'),
  });
  end();
  if (!done.ok) {
    upkeep.log.write(`Reset refused: ${done.refusal.message}`, 'WARN', 'reset');
    void notifier.inform(app.say(done.refusal), { title: t('maintenance.reset.title'), level: 'warning' });
    return;
  }
  // What the user was looking at is gone: back to the list of projects.
  app.navigate({ page: 'projects' });
  const lines = [
    t('maintenance.reset.erased', { count: done.value.erased, tables: tableNames(app, done.value.plan.emptied) }),
    t('maintenance.reset.forgotten', { count: done.value.forgotten }),
    t(restore ? 'maintenance.reset.restored' : 'maintenance.reset.kept'),
    t('maintenance.reset.point'),
  ];
  upkeep.log.write(lines.slice(0, 3).join(' '), 'INFO', 'reset');
  void notifier.report(t('maintenance.reset.title'), lines.join('\n'));
}

/** The commands of a demonstration, declared by the pack or handed by the composition root. */
export function demoCommands(app: App, build: DemoBuilder, demo?: Pick<DemoDef, 'summary' | 'warning' | 'steps'>): Command[] {
  const { t, ws, notifier } = app;
  const today = (): string => ws.clock().slice(0, 10);
  return [
    {
      id: 'workspace.demo', label: () => t('shell.loadDemo'), writes: true, group: 'workspace',
      run() {
        // F-APP-04: the records, then what the features do of them (the draft of the baseline), are ONE gesture.
        const loaded = loadDemoWithSteps(ws.store, build, today(), { label: t('gesture.demo') },
          (records) => (demo?.steps ?? []).flatMap((name) => app.plugins.demoSteps.get(name)?.(app, records) ?? []));
        if (!loaded.ok) {
          void notifier.inform(app.say(loaded.refusal), { level: 'warning' });
          return;
        }
        const count = loaded.value.count;
        const said = [demo?.summary, ...loaded.value.lines, demo?.warning].filter((text): text is string => typeof text === 'string' && text.length > 0);
        if (said.length > 0) void notifier.inform([t('shell.demoLoaded', { count }), ...said].join('\n\n'), { title: t('shell.loadDemo') });
        else notifier.note(t('shell.demoLoaded', { count }), { action: { label: t('shell.undo'), run: () => void app.run('core.undo') } });
      },
    },
    {
      id: 'workspace.demoRemove', label: () => t('maintenance.cmd.demoRemove'), writes: true, group: 'workspace',
      enabled: () => (loadedDemo(ws.store, build, today()).length > 0 ? true : t('maintenance.demo.absent')),
      async run() {
        const count = loadedDemo(ws.store, build, today()).length;
        const yes = await notifier.confirm(t('maintenance.demo.removeQuestion', { count }), { title: t('maintenance.cmd.demoRemove'), destructive: true, yes: t('maintenance.cmd.demoRemove'), no: t('kit.cancel') });
        if (!yes) return;
        const removed = removeDemo(ws.store, build, today(), { label: t('maintenance.demo.removeGesture') });
        if (!removed.ok) void notifier.inform(app.say(removed.refusal), { level: 'warning' });
        else notifier.note(t('maintenance.demo.removed', { count: removed.value }), { action: { label: t('shell.undo'), run: () => void app.run('core.undo') } });
      },
    },
  ];
}

export function upkeepCommands(app: App): Command[] {
  const { t, ws, env, notifier } = app;
  const declared = ws.config.feature<DemoDef>('demo');
  return [
    ...(declared && Array.isArray(declared.records) ? demoCommands(app, demoBuilder(ws.store, declared), declared) : []),
    { id: 'workspace.reset', label: () => t('maintenance.cmd.reset'), writes: true, group: 'workspace', run: () => reset(app) },
    {
      // Ctrl+S of the Tracker put the work on the disk (F-APP-05): every gesture is stored as it is made here, and Ctrl+S hands a file.
      id: 'workspace.saveCopy', label: () => t('maintenance.cmd.saveCopy'), writes: false, group: 'workspace', shortcut: 'Ctrl+S',
      async run() {
        notifier.note(t('maintenance.copy.saved', { file: await saveCopy(app) }));
      },
    },
    {
      id: 'workspace.backup', label: () => t('maintenance.cmd.backup'), writes: false, group: 'workspace',
      enabled: () => (ws.store.readOnly().on ? t('readOnly.banner', { reason: ws.store.readOnly().reason ?? '' }) : true),
      async run() {
        const keep = Math.max(1, ws.settings.getNumber(upkeepOf(app).keys.backups, DEFAULT_BACKUPS));
        await takeDailyBackup(env, ws, keep, true);
        upkeepOf(app).log.write('Automatic backup taken on demand', 'INFO', 'backup');
        notifier.note(t('maintenance.backup.taken'));
      },
    },
    {
      id: 'shell.print', label: () => t('maintenance.cmd.print'), writes: false, group: 'shell', shortcut: 'Ctrl+P',
      enabled: () => (env.host ? true : t('maintenance.print.none')),
      run: () => env.host?.print(),
    },
    {
      id: 'shell.menu', label: () => t('maintenance.cmd.menu'), writes: false, group: 'shell', shortcut: 'Alt+M',
      enabled: () => (surfaceOf(app) ? true : t('maintenance.menu.missing')),
      run: () => app.ui.set({ menu: !app.ui.get().menu }),
    },
  ];
}
