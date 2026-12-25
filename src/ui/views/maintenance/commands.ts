// The maintenance commands (Tracker Setup tab and Help group): verify the
// workspace with a report and a repair (F-APP-19, R-APP-43 to R-APP-47),
// rebuild it (F-APP-18, R-APP-41), refresh the computed values of
// a view or of all (F-APP-08, F-APP-17), put delivered records back, forget a
// setting, open the log, "About", the developer tools and the keyboard sheet.
import type { Command, Ctx } from '../../../application/commands';
import { plural } from '../../../application/i18n/i18n';
import { checkWorkspace, recomputeDerived, rebuildWorkspace, restoreDelivered } from '../../../application/maintenance';
import { noticeFor } from '../../../domain/maintenance';
import type { App } from '../../shell/app-model';
import { crashForTest } from '../../shell/ErrorBoundary';
import { upkeepOf } from '../../shell/upkeep';
import { panelOf } from './panel-state';
import { rebuildTexts, verifyTexts } from './texts';

/** "1 problem", "3 notes": a line of the log, kept in English as the log is. */
const counted = (count: number, noun: string): string => `${count} ${plural(count, noun, `${noun}s`)}`;

/** Runs the verification and returns what the window shows. */
export function verifyNow(app: App): ReturnType<typeof checkWorkspace> {
  const upkeep = upkeepOf(app);
  const end = upkeep.measure('verify');
  const bounds = (upkeep.feature as { verify?: Parameters<typeof checkWorkspace>[1]['bounds'] } | undefined)?.verify;
  const outcome = checkWorkspace(app.ws, { engineSchema: upkeep.engineSchema, texts: verifyTexts(app.t), bounds });
  end();
  upkeep.log.write(`Verify: ${counted(outcome.result.problems.length, 'problem')}, ${counted(outcome.result.notes.length, 'note')}`, outcome.result.problems.length > 0 ? 'WARN' : 'INFO', 'verify');
  return outcome;
}

/** The view a refresh is asked for: the one named, else the one in front. */
function viewOf(app: App, ctx: Ctx): { id: string; label: string; entity?: string } | undefined {
  const wanted = typeof ctx.args?.view === 'string' ? ctx.args.view : ctx.view;
  const view = app.allProjectViews().find((candidate) => candidate.id === wanted);
  return view ? { id: view.id, label: view.label, entity: view.entity } : undefined;
}

export function maintenanceCommands(app: App): Command[] {
  const { t, ws, notifier, plugins } = app;
  const upkeep = upkeepOf(app);
  const panel = panelOf(app);
  const derivations = (): Iterable<readonly [string, Parameters<typeof plugins.derivations.register>[1]]> => plugins.derivations.entries();
  const refresh = (entities?: string[]): number => {
    const end = upkeep.measure('refresh');
    const done = recomputeDerived(ws.store, derivations(), { label: t('maintenance.refresh.gesture') }, entities);
    end();
    if (!done.ok) {
      void notifier.inform(app.say(done.refusal), { level: 'warning' });
      return -1;
    }
    // The screens read the store again, whatever was corrected.
    app.setReadOnly(ws.store.readOnly().on ? ws.store.readOnly().reason ?? '' : null);
    return done.value;
  };
  const developerOnly = (): true | string => (upkeep.developer() ? true : t('maintenance.dev.needed'));

  return [
    {
      id: 'maintenance.verify', label: () => t('maintenance.cmd.verify'), writes: false, group: 'maintenance',
      run: () => panel.set({ kind: 'verify', outcome: verifyNow(app) }),
    },
    {
      id: 'maintenance.rebuild', label: () => t('maintenance.cmd.rebuild'), writes: true, group: 'maintenance',
      run() {
        const end = upkeep.measure('rebuild');
        const report = rebuildWorkspace({
          services: ws, handlers: Object.fromEntries(plugins.updateHandlers.entries()), derivations: derivations(),
          gesture: { label: t('maintenance.rebuild.gesture') }, texts: rebuildTexts(t), log: (level, message) => upkeep.log.write(message, level, 'rebuild'),
        });
        end();
        const views = app.allProjectViews().map((view) => view.label);
        const lines = [...report.lines, ...(views.length > 0 ? [t('maintenance.rebuild.views', { views: views.join(', ') })] : [])];
        upkeep.log.write(`Rebuild: ${report.lines.join(' ')}`, 'INFO', 'rebuild');
        void notifier.report(t('maintenance.rebuild.title'), lines.join('\n'));
      },
    },
    {
      id: 'maintenance.refreshAll', label: () => t('maintenance.cmd.refreshAll'), writes: false, group: 'maintenance', shortcut: 'Ctrl+Alt+F5',
      run() {
        // Read-only: nothing is corrected, the screens are still drawn again from the store.
        const corrected = ws.store.readOnly().on ? 0 : refresh();
        if (ws.store.readOnly().on) app.setReadOnly(ws.store.readOnly().reason ?? '');
        if (corrected >= 0) notifier.note(t('maintenance.refresh.all'));
      },
    },
    {
      id: 'maintenance.refreshView',
      label: (ctx) => { const view = viewOf(app, ctx); return view ? t('maintenance.cmd.refreshNamed', { view: view.label }) : t('maintenance.cmd.refreshView'); },
      writes: false, group: 'maintenance', shortcut: 'Alt+F5',
      enabled: (ctx) => (viewOf(app, ctx) ? true : t('maintenance.menu.needsProject')),
      run(ctx) {
        const view = viewOf(app, ctx);
        if (!view) return;
        const corrected = ws.store.readOnly().on ? 0 : refresh(view.entity ? [view.entity] : undefined);
        if (ws.store.readOnly().on) app.setReadOnly(ws.store.readOnly().reason ?? '');
        if (corrected >= 0) notifier.note(t('maintenance.refresh.done', { view: view.label }));
      },
    },
    {
      // "Restore Default …" of the Tracker (stages, document types): the delivered records that are gone come back.
      id: 'maintenance.restoreDelivered', label: () => t('maintenance.cmd.restoreDelivered'), writes: true, group: 'maintenance',
      run(ctx) {
        const entity = typeof ctx.args?.entity === 'string' ? ctx.args.entity : ctx.selection?.entity;
        const def = entity ? ws.store.entityDef(entity) : undefined;
        const label = def?.labelPlural ?? t('maintenance.cmd.restoreDelivered');
        const done = restoreDelivered(ws.store, ws.config.delivered(), { label: t('maintenance.restore.gesture', { label }) }, def ? [def.key] : undefined);
        if (!done.ok) {
          void notifier.inform(app.say(done.refusal), { level: 'warning' });
          return;
        }
        const count = Object.values(done.value).reduce((sum, one) => sum + one, 0);
        notifier.note(count > 0 ? t('maintenance.restore.done', { count }) : t('maintenance.restore.none'));
      },
    },
    {
      // "Forget Document Root" of the Tracker: a stored setting goes back to its default.
      id: 'maintenance.forgetSetting', label: () => t('maintenance.cmd.forgetSetting'), writes: true, group: 'maintenance', hidden: true,
      enabled: (ctx) => (typeof ctx.args?.key === 'string' && ws.settings.def(ctx.args.key) ? true : t('maintenance.menu.missing')),
      run(ctx) {
        const key = String(ctx.args?.key ?? '');
        const done = ws.settings.reset(key);
        if (!done.ok) void notifier.inform(app.say(done.refusal), { level: 'warning' });
        else notifier.note(t('maintenance.forget.done', { label: app.settingDefs().find((def) => def.key === key)?.label ?? key }));
      },
    },
    {
      id: 'maintenance.log', label: () => t('maintenance.cmd.log'), writes: false, group: 'maintenance',
      run() {
        upkeep.log.write(t('maintenance.log.opened'), 'INFO', 'log');
        panel.set({ kind: 'log' });
      },
    },
    { id: 'maintenance.about', label: () => t('maintenance.cmd.about'), writes: false, group: 'maintenance', run: () => panel.set({ kind: 'about' }) },
    { id: 'maintenance.keys', label: () => t('maintenance.cmd.keys'), writes: false, group: 'maintenance', shortcut: 'Ctrl+/', run: () => panel.set({ kind: 'keys' }) },
    {
      // A toggle remembered for the user (C-APP-24); on, the developer tools open.
      id: 'maintenance.developer', label: () => `${t('maintenance.cmd.developer')}${upkeep.developer() ? ' ✓' : ''}`, writes: false, group: 'maintenance',
      run() {
        const on = !upkeep.developer();
        const done = ws.settings.set(upkeep.keys.developer, on);
        if (!done.ok) {
          void notifier.inform(app.say(done.refusal), { level: 'warning' });
          return;
        }
        upkeep.log.write(`Developer mode ${on ? 'ON' : 'OFF'}`, 'INFO', 'developer');
        if (on) panel.set({ kind: 'developer' });
        else if (panel.get()?.kind === 'developer') panel.set(null);
        notifier.note(t(on ? 'maintenance.dev.on' : 'maintenance.dev.off'));
      },
    },
    {
      id: 'maintenance.inspector', label: () => t('maintenance.cmd.inspector'), writes: false, group: 'maintenance',
      enabled: developerOnly, run: () => panel.set({ kind: 'developer' }),
    },
    {
      id: 'maintenance.inspectorClose', label: () => t('maintenance.cmd.inspectorClose'), writes: false, group: 'maintenance',
      enabled: () => (panel.get()?.kind === 'developer' ? true : t('maintenance.dev.hidden')),
      run() {
        panel.set(null);
        notifier.note(t('maintenance.dev.hidden'));
      },
    },
    {
      // A single file has no announcement beside it: the user pastes the one he received (R-APP-62, C-APP-27 to C-APP-29).
      id: 'maintenance.checkUpdate', label: () => t('maintenance.cmd.checkUpdate'), writes: false, group: 'maintenance',
      async run(ctx) {
        const pasted = typeof ctx.args?.announcement === 'string' ? ctx.args.announcement : await readClipboard();
        const notice = noticeFor(pasted, { ...upkeep.build, schema: upkeep.engineSchema }, { available: t('maintenance.update.available'), readOnlyUntil: t('maintenance.update.readOnlyUntil') });
        void notifier.inform(notice.length > 0 ? notice : `${t('maintenance.update.none', { version: `${upkeep.build.version}${upkeep.build.build ? ` (${upkeep.build.build})` : ''}` })}\n\n${t('maintenance.update.paste')}`, { title: t('maintenance.update.title') });
      },
    },
    {
      // The way the developer tools test the error screen: never offered in a menu.
      id: 'maintenance.crashTest', label: () => t('maintenance.dev.crash'), writes: false, group: 'maintenance', hidden: true,
      enabled: developerOnly, run: () => crashForTest(),
    },
  ];
}

/** What the clipboard holds, '' when the browser does not let the page read it. */
async function readClipboard(): Promise<string> {
  try {
    return (await navigator.clipboard?.readText?.()) ?? '';
  } catch {
    return '';
  }
}
