// The commands of the shell: navigation, the palette, undo and redo, the
// workspace file, the theme. Menus, shortcuts and the palette read them from
// the registry (architecture § 5.3).
import { undoCommands, type Command } from '../../core/commands';
import type { App } from './app-model';
import { downloadText, exportWorkspace, pickTextFile, readWorkspaceFile, replaceWorkspace, themeMemory } from './bootstrap';

export function applyTheme(theme: 'light' | 'dark'): void {
  document.documentElement.dataset.theme = theme;
}

export function shellCommands(app: App): Command[] {
  const { t, ws, notifier } = app;
  const store = ws.store;
  const top = (stack: { label: string }[]): string | undefined => stack[stack.length - 1]?.label;

  // The kernel's undo and redo, said in the language of the interface (R-APP-22).
  const [undo, redo] = undoCommands() as [Command, Command];
  const history: Command[] = [
    {
      ...undo,
      label: () => {
        const label = top(store.undoStack());
        return label ? t('undo.label', { label }) : t('shell.undo');
      },
      enabled: () => (store.undoStack().length > 0 ? true : t('undo.nothing')),
      run() {
        const label = top(store.undoStack());
        const result = store.undo();
        if (!result.ok) void notifier.inform(app.say(result.refusal), { level: 'warning' });
        else notifier.note(t('undo.done', { label: label ?? '' }), { action: { label: t('shell.redo'), run: () => void app.run('core.redo') } });
      },
    },
    {
      ...redo,
      label: () => {
        const label = top(store.redoStack());
        return label ? t('redo.label', { label }) : t('shell.redo');
      },
      enabled: () => (store.redoStack().length > 0 ? true : t('redo.nothing')),
      run() {
        const label = top(store.redoStack());
        const result = store.redo();
        if (!result.ok) void notifier.inform(app.say(result.refusal), { level: 'warning' });
        else notifier.note(t('redo.done', { label: label ?? '' }));
      },
    },
  ];

  const projectDef = () => store.entityDef(app.projectEntity);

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
        const file = exportWorkspace(ws, name);
        downloadText(file.fileName, file.text);
        notifier.note(t('shell.exported', { file: file.fileName }));
      },
    },
    {
      id: 'workspace.import', label: () => t('shell.import'), writes: true, undoable: false, group: 'workspace',
      async run() {
        const file = await pickTextFile('.json,application/json');
        if (!file) return;
        const read = readWorkspaceFile(file.text);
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
          { title: t('shell.import'), destructive: true, yes: t('shell.importYes'), no: t('kit.cancel') },
        );
        if (!yes) return;
        await replaceWorkspace(app.booted, read.value);
        await app.reload();
      },
    },
    {
      id: 'workspace.new', label: () => t('shell.new'), writes: false, undoable: false, group: 'workspace',
      async run() {
        const yes = await notifier.confirm(t('shell.newConfirm'), { title: t('shell.new'), destructive: true, yes: t('shell.newYes'), no: t('kit.cancel') });
        if (yes) await app.startOver();
      },
    },
    {
      id: 'shell.theme', label: () => t(app.ui.get().theme === 'dark' ? 'shell.themeLight' : 'shell.themeDark'), writes: false, group: 'shell',
      run() {
        const theme = app.ui.get().theme === 'dark' ? 'light' : 'dark';
        themeMemory.set(theme);
        applyTheme(theme);
        app.ui.set({ theme });
      },
    },
  ];
}
