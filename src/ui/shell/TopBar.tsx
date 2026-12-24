// The top bar: project switcher, the "search or run an action" field that
// opens the palette, the save state, undo and redo, and "Créer".
import type { JSX } from 'preact';
import type { MenuItem } from '../../core/commands';
import { containerField, recordTitle } from '../../core/records';
import { IconButton } from '../kit/Button';
import { Icon } from '../kit/icons';
import { Shortcut } from '../kit/KeyCap';
import { MenuButton } from '../kit/Menu';
import { Select } from '../kit/Select';
import { useApp, useDataVersion, useUi } from './app-context';

const CREATE_PREFIX = 'create:';

export function TopBar(): JSX.Element {
  const app = useApp();
  const { ws, t } = app;
  useDataVersion();
  const route = useUi((state) => state.route);
  const saveState = useUi((state) => state.saveState);
  const projectDef = ws.store.entityDef(app.projectEntity);
  const projects = projectDef
    ? ws.store.table(projectDef.key).all().filter((rec) => !ws.store.isHidden(projectDef.key, rec.id))
    : [];
  const projectId = route.page === 'project' ? route.projectId : null;
  const readOnly = ws.store.readOnly();
  const undo = app.state('core.undo');
  const redo = app.state('core.redo');

  /** What can be created from here: a project, and inside a project what its views list. */
  const createItems = (): MenuItem[] => {
    const reason = readOnly.on ? t('readOnly.banner', { reason: readOnly.reason ?? '' }) : undefined;
    const items: MenuItem[] = [];
    if (projectDef) items.push({ kind: 'command', id: `${CREATE_PREFIX}${projectDef.key}`, label: projectDef.label, shortcut: 'Alt+N', enabled: !readOnly.on, reason });
    if (projectId) {
      const seen = new Set<string>();
      const inProject: MenuItem[] = [];
      for (const view of app.projectViews()) {
        const def = view.entity ? ws.store.entityDef(view.entity) : undefined;
        if (!def || seen.has(def.key) || !containerField(def, app.projectEntity)) continue;
        seen.add(def.key);
        inProject.push({ kind: 'command', id: `${CREATE_PREFIX}${def.key}`, label: def.label, enabled: !readOnly.on, reason });
      }
      if (inProject.length > 0) items.push({ kind: 'separator' }, ...inProject);
    }
    return items;
  };
  const create = (id: string): void => {
    const entity = id.slice(CREATE_PREFIX.length);
    const def = ws.store.entityDef(entity);
    if (!def) return;
    const container = containerField(def, app.projectEntity);
    if (container && projectId) app.openCreate(entity, { [container]: projectId }, [container]);
    else app.openCreate(entity);
  };

  const durable = app.booted.durable;
  const save = !durable ? { icon: 'warning' as const, text: t('shell.memoryOnly'), tone: 'warn' }
    : saveState === 'error' ? { icon: 'warning' as const, text: t('save.error'), tone: 'warn' }
      : saveState === 'saved' ? { icon: 'check' as const, text: t('save.saved'), tone: 'ok' }
        : { icon: 'save' as const, text: t('save.saving'), tone: 'busy' };

  return (
    <header class="topbar" role="banner">
      <div class="topbar__project">
        <Select
          choices={projects.map((rec) => ({ value: rec.id, label: projectDef ? recordTitle(projectDef, rec) : rec.id }))}
          value={projectId} label={t('shell.switchProject')} placeholder={t('shell.allProjects')} searchable={projects.length > 7}
          onChange={(id) => app.navigate(id ? { page: 'project', projectId: id } : { page: 'projects' })} clearable
        />
      </div>
      <button type="button" class="topbar__search" onClick={() => app.ui.set({ palette: true })} data-testid="open-palette" aria-keyshortcuts="Control+K">
        <Icon name="search" size="sm" />
        <span class="topbar__search-text">{t('common.search')}</span>
        <Shortcut keys="Ctrl+K" />
      </button>
      <div class="topbar__end">
        <span class={`topbar__save topbar__save--${save.tone}`} role="status" data-testid="save-state" data-state={durable ? saveState : 'memory'} title={!durable ? t('shell.memoryOnlyText') : undefined}>
          <Icon name={save.icon} size="sm" />
          <span>{save.text}</span>
        </span>
        <IconButton icon="undo" label={app.registry.label('core.undo', app.ctx())} disabled={undo.enabled ? false : undo.reason ?? true} onClick={() => void app.run('core.undo')} data-testid="undo" />
        <IconButton icon="redo" label={app.registry.label('core.redo', app.ctx())} disabled={redo.enabled ? false : redo.reason ?? true} onClick={() => void app.run('core.redo')} data-testid="redo" />
        <MenuButton
          items={createItems} onRun={create} label={t('common.create')} text={t('common.create')} icon="plus" variant="primary" testId="create"
          header={readOnly.on ? t('readOnly.banner', { reason: readOnly.reason ?? '' }) : undefined}
        />
      </div>
    </header>
  );
}
