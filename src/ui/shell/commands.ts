// The commands of the shell: navigation, the palette, undo and redo, the
// workspace file, the theme. Menus, shortcuts and the palette read them from
// the registry (architecture § 5.3).
import { undoCommands } from '../../application/history/commands';
import { lastUserGesture } from '../../application/history/panel';
import type { Command } from '../../application/commands';
import type { App } from './app-model';
import { WRITE_NOTES } from './history-actions';
import { viewHistoryOf } from './view-history';
import { importOverWorkspace, removeRestorePoint, takeRestorePoint } from '../../application/workspace/restore-points';
import { exportData } from '../../application/tables/contract';
import { exportWorkspace, readWorkspaceFile, themeMemory } from '../../application/workspace/session';
import { PREFS } from '../../domain/model/preferences';
import { pickWorkspaceFile, putBackFiles, saveWorkspaceFile } from './takeover';

export function applyTheme(theme: 'light' | 'dark'): void {
  document.documentElement.dataset.theme = theme;
}

export function shellCommands(app: App): Command[] {
  const { t, ws, notifier, env } = app;
  const store = ws.store;
  const top = (stack: { label: string }[]): string | undefined => stack[stack.length - 1]?.label;

  // The kernel's undo and redo, said in the language of the interface (R-APP-22).
  // Ctrl+Z undoes the last gesture of the user; the application's own entries are undone from the panel.
  const [undo, redo] = undoCommands() as [Command, Command];
  // VIEW-STATE-GESTURES-NOT-IN-HISTORY: the arrangement of a table made after the last gesture of the data is undone first.
  const arrangements = viewHistoryOf(app);
  const arranged = (kind: string): string => t(`viewHistory.${kind}`);
  const redoIt = (): void => {
    const step = arrangements.redoable();
    if (step && arrangements.redo()) return void notifier.note(t('redo.done', { label: arranged(step.kind) }), { group: WRITE_NOTES, action: { label: t('shell.undo'), run: () => void app.run('core.undo') } });
    const label = top(store.redoStack());
    const result = store.redo();
    if (!result.ok) void notifier.inform(app.say(result.refusal), { level: 'warning' });
    else notifier.note(t('redo.done', { label: label ?? '' }), { group: WRITE_NOTES, action: { label: t('shell.undo'), run: () => void app.run('core.undo') } });
  };
  const history: Command[] = [
    {
      ...undo,
      label: () => {
        const step = arrangements.undoable();
        const label = step ? arranged(step.kind) : lastUserGesture(store.undoStack())?.label;
        return label ? t('undo.label', { label }) : t('shell.undo');
      },
      enabled: () => (arrangements.undoable() || lastUserGesture(store.undoStack()) ? true : t('undo.nothing')),
      run() {
        const step = arrangements.undoable();
        if (step && arrangements.undo()) return void notifier.note(t('undo.done', { label: arranged(step.kind) }), { group: WRITE_NOTES, action: { label: t('shell.redo'), run: () => void app.run('core.redo') } });
        const label = lastUserGesture(store.undoStack())?.label;
        const result = store.undo();
        if (!result.ok) void notifier.inform(app.say(result.refusal), { level: 'warning' });
        else notifier.note(t('undo.done', { label: label ?? '' }), { group: WRITE_NOTES, action: { label: t('shell.redo'), run: () => void app.run('core.redo') } });
      },
    },
    {
      ...redo,
      label: () => {
        const step = arrangements.redoable();
        const label = step ? arranged(step.kind) : top(store.redoStack());
        return label ? t('redo.label', { label }) : t('shell.redo');
      },
      enabled: () => (arrangements.redoable() || store.redoStack().length > 0 ? true : t('redo.nothing')),
      run: redoIt,
    },
    // The other key of redo; the menus and the palette offer one "Redo" only.
    {
      id: 'core.redoAlt', label: () => t('shell.redo'), writes: true, shortcut: 'Ctrl+Shift+Z', group: 'edit', hidden: true,
      enabled: () => (arrangements.redoable() || store.redoStack().length > 0 ? true : t('redo.nothing')),
      run: redoIt,
    },
    {
      id: 'history.open', label: () => t('history.open'), writes: false, shortcut: 'Ctrl+Shift+H', group: 'edit',
      run: () => app.ui.set({ history: !app.ui.get().history }),
    },
    {
      id: 'history.takePoint', label: () => t('history.pointTake'), writes: false, group: 'workspace',
      async run() {
        await takeRestorePoint(env, ws, 'manual');
        notifier.note(t('history.pointTaken'));
      },
    },
    {
      // The one gesture that cannot be undone: it destroys a copy kept outside the workspace, and says so first.
      id: 'history.erasePoint', label: () => t('history.pointDelete'), writes: false, undoable: false, group: 'workspace', hidden: true,
      irreversible: () => t('history.pointDeleteWarning'),
      async run(ctx) {
        const point = ctx.args?.point;
        if (typeof point !== 'string') return;
        await removeRestorePoint(env, point);
        notifier.note(t('history.pointErased'));
      },
    },
  ];

  const projectDef = () => store.entityDef(app.projectEntity);
  const undoImport = async (pointId: string): Promise<void> => {
    const problem = await app.restore(pointId);
    if (problem) void notifier.inform(problem, { level: 'warning' });
    else notifier.note(t('history.pointRestored'));
  };

  return [
    ...history,
    {
      id: 'shell.palette', label: () => t('common.search'), writes: false, shortcut: 'Ctrl+K', group: 'shell', hidden: true,
      run: () => app.ui.set({ palette: !app.ui.get().palette }),
    },
    { id: 'nav.projects', label: () => t('shell.goTo', { page: t('nav.projects') }), writes: false, shortcut: 'Alt+1', group: 'navigate', run: () => app.navigate({ page: 'projects' }) },
    { id: 'nav.templates', label: () => t('shell.goTo', { page: t('nav.templates') }), writes: false, shortcut: 'Alt+2', group: 'navigate', run: () => app.navigate({ page: 'templates' }) },
    { id: 'nav.settings', label: () => t('shell.goTo', { page: t('nav.settings') }), writes: false, shortcut: 'Alt+3', group: 'navigate', run: () => app.navigate({ page: 'settings' }) },
    { id: 'nav.restore', label: () => t('restore.title'), writes: false, group: 'navigate', run: () => app.navigate({ page: 'settings', section: 'restore' }) },
    {
      id: 'project.create', label: () => { const def = projectDef(); return def ? app.newLabel(def) : t('common.create'); }, writes: true, shortcut: 'Alt+N', group: 'create',
      run: () => app.openCreate(app.projectEntity),
    },
    {
      id: 'workspace.export', label: () => t('shell.export'), writes: false, group: 'workspace',
      async run() {
        await ws.persistence?.flush();
        const name = ws.settings.getText('organisation', '') || t('app.name');
        // With the files of its documents when it has some: one bundle carries both.
        const saved = await saveWorkspaceFile(app, exportWorkspace(env, ws, name));
        notifier.note(t('shell.exported', { file: saved }));
      },
    },
    {
      // F-DAT-24: the business tables for a reporting tool, in loading order, without the deleted rows.
      id: 'workspace.exportData', label: () => t('shell.exportData'), writes: false, group: 'workspace',
      run() {
        const done = exportData(env, ws, ws.settings.getText('organisation', '') || t('app.name'));
        notifier.note(t(done.checks.length > 0 ? 'shell.exportedDataChecks' : 'shell.exportedData', { file: done.fileName, tables: done.tables, count: done.rows, checks: done.checks.length }));
      },
    },
    {
      id: 'workspace.import', label: () => t('shell.import'), writes: true, group: 'workspace',
      async run() {
        const file = await pickWorkspaceFile(app);
        if (!file) return;
        const read = readWorkspaceFile(env, file.text);
        if (!read.ok) {
          void notifier.inform(t('shell.importUnreadable', { file: file.name, problem: app.say(read.refusal) }), { level: 'error' });
          return;
        }
        // A workspace opens with the pack it was made with: one this application does not deliver cannot be opened.
        const packId = read.value.pack.id;
        if (packId.length > 0 && !app.packIds.includes(packId)) {
          void notifier.inform(t('shell.importUnknownPack', { file: file.name, pack: packId }), { level: 'error' });
          return;
        }
        const records = Object.values(read.value.tables).reduce((sum, rows) => sum + rows.length, 0);
        const yes = await notifier.confirm(
          t('shell.importConfirm', { file: file.name, count: records, day: read.value.savedOn.slice(0, 10) }),
          { title: t('shell.import'), yes: t('shell.importYes'), no: t('kit.cancel') },
        );
        if (!yes) return;
        // The workspace replaced is set aside first: the import is undone by restoring it.
        const point = await importOverWorkspace(env, app.booted, read.value);
        await putBackFiles(app, file.files);
        await app.reload();
        notifier.note(t('history.imported'), { duration: 15000, action: { label: t('shell.undo'), run: () => void undoImport(point.id) } });
      },
    },
    {
      id: 'workspace.new', label: () => t('shell.new'), writes: false, group: 'workspace',
      async run() {
        const yes = await notifier.confirm(t('shell.newConfirm'), { title: t('shell.new'), yes: t('shell.newYes'), no: t('kit.cancel') });
        if (yes) await app.startOver();
      },
    },
    {
      id: 'shell.theme', label: () => t(app.ui.get().theme === 'dark' ? 'shell.themeLight' : 'shell.themeDark'), writes: false, group: 'shell',
      run() {
        const theme = app.ui.get().theme === 'dark' ? 'light' : 'dark';
        // The theme is a preference of the user: stored with his profile, and followed by the interface.
        if (app.ws.settings.set(PREFS.theme, theme).ok) return;
        // A workspace that cannot be written: the theme is kept by the device only.
        themeMemory(env.memory).set(theme);
        applyTheme(theme);
        app.ui.set({ theme });
      },
    },
  ];
}
