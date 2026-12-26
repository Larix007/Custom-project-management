// The top bar: project switcher, the "search or run an action" field that
// opens the palette, the save state, undo, redo and the history, and "Créer".
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { MenuItem } from '../../application/commands';
import { createdAnywhere } from '../../application/records/quick-create';
import { containerField, recordTitle } from '../../domain/records';
import { Avatar } from '../kit/Avatar';
import { IconButton } from '../kit/Button';
import { Icon } from '../kit/icons';
import { Shortcut } from '../kit/KeyCap';
import { MenuButton } from '../kit/Menu';
import { Select } from '../kit/Select';
import { useApp, useDataVersion, useUi } from './app-context';
import { surfaceOf } from './surface';
import { viewHistoryOf } from './view-history';

const CREATE_PREFIX = 'create:';
const PROFILE_PREFIX = 'profile:';

export function TopBar(): JSX.Element {
  const app = useApp();
  const { ws, t } = app;
  useDataVersion();
  // An arrangement of a table is undone by the same buttons: what they say follows it too.
  const [, redraw] = useState(0);
  useEffect(() => viewHistoryOf(app).subscribe(() => redraw((n) => n + 1)), [app]);
  const route = useUi((state) => state.route);
  const saveState = useUi((state) => state.saveState);
  const saveProblem = useUi((state) => state.saveProblem);
  const historyOpen = useUi((state) => state.history);
  const menuOpen = useUi((state) => state.menu === true);
  const hasSurface = surfaceOf(app) !== undefined;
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
    // What the pack lets create from anywhere (a person).
    const anywhere = createdAnywhere(ws.store);
    if (anywhere.length > 0) items.push({ kind: 'separator' }, ...anywhere.map((def): MenuItem => ({ kind: 'command', id: `${CREATE_PREFIX}${def.key}`, label: def.label, enabled: !readOnly.on, reason })));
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

  /** Who uses the device: the profiles to switch to, and the way to the preferences. */
  const profile = app.personal.profiles.current();
  const hasPreferences = app.plugins.pages.get('preferences') !== undefined;
  const profileItems = (): MenuItem[] => {
    const items: MenuItem[] = app.personal.profiles.list().map((item) => ({
      kind: 'command', id: `${PROFILE_PREFIX}${item.id}`, label: `${item.id === profile.id ? '✓ ' : '   '}${item.name}`, enabled: true,
    }));
    if (hasPreferences) {
      items.push(
        { kind: 'separator' },
        { kind: 'command', id: 'profiles', label: t('profile.manage'), enabled: true },
        { kind: 'command', id: 'preferences', label: t('nav.preferences'), enabled: true },
      );
    }
    return items;
  };
  const runProfile = (id: string): void => {
    if (id === 'profiles') app.navigate({ page: 'preferences', section: 'profile' });
    else if (id === 'preferences') app.navigate({ page: 'preferences' });
    else if (id.slice(PROFILE_PREFIX.length) !== profile.id) void app.switchProfile(id.slice(PROFILE_PREFIX.length));
  };

  const durable = app.booted.durable;
  const save = !durable ? { icon: 'warning' as const, text: t('shell.memoryOnly'), tone: 'warn' }
    : saveState === 'error' ? { icon: 'warning' as const, text: t('save.error'), tone: 'warn' }
      : saveState === 'saved' ? { icon: 'check' as const, text: t('save.saved'), tone: 'ok' }
        : { icon: 'save' as const, text: t('save.saving'), tone: 'busy' };

  const saveWhy = saveProblem ? t('save.errorWhy', { problem: saveProblem }) : t('save.errorPlain');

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
        {durable && saveState === 'error' ? (
          // A failed save says why and is tried again at a click (it is also retried by itself).
          <button type="button" class={`topbar__save topbar__save--${save.tone}`} data-testid="save-state" data-state={saveState} title={saveWhy} aria-label={saveWhy} onClick={() => void app.ws.persistence?.flush()}>
            <Icon name={save.icon} size="sm" />
            <span role="status">{save.text}</span>
          </button>
        ) : (
          <span class={`topbar__save topbar__save--${save.tone}`} role="status" data-testid="save-state" data-state={durable ? saveState : 'memory'} title={!durable ? t('shell.memoryOnlyText') : undefined}>
            <Icon name={save.icon} size="sm" />
            <span>{save.text}</span>
          </span>
        )}
        <IconButton icon="undo" label={app.registry.label('core.undo', app.ctx())} disabled={undo.enabled ? false : undo.reason ?? true} onClick={() => void app.run('core.undo')} data-testid="undo" />
        <IconButton icon="redo" label={app.registry.label('core.redo', app.ctx())} disabled={redo.enabled ? false : redo.reason ?? true} onClick={() => void app.run('core.redo')} data-testid="redo" />
        <IconButton
          icon="history" label={`${t('history.open')} (Ctrl+Shift+H)`} pressed={historyOpen} aria-haspopup="dialog"
          onClick={() => void app.run('history.open')} data-testid="open-history"
        />
        {hasSurface ? (
          <IconButton
            icon="command" label={`${t('maintenance.cmd.menu')} (Alt+M)`} pressed={menuOpen} aria-haspopup="dialog"
            onClick={() => void app.run('shell.menu')} data-testid="open-menu"
          />
        ) : null}
        {/* The help is a plug-in: its "?" is drawn only when its command exists. */}
        {app.registry.get('help.open') ? (
          <IconButton icon="help" label={`${app.registry.label('help.open', app.ctx())} (F1)`} aria-haspopup="dialog" onClick={() => void app.run('help.open')} data-testid="open-help" />
        ) : null}
        <MenuButton
          items={createItems} onRun={create} label={t('common.create')} text={t('common.create')} icon="plus" variant="primary" testId="create"
          header={readOnly.on ? t('readOnly.banner', { reason: readOnly.reason ?? '' }) : undefined}
        />
        <span class="topbar__menu" data-testid="profile" data-profile={profile.name}>
          <Avatar initials={profile.initials} color={profile.color} />
          <MenuButton items={profileItems} onRun={runProfile} label={t('profile.menu', { name: profile.name })} text={profile.name} variant="ghost" size="sm" testId="profile-menu" />
        </span>
      </div>
    </header>
  );
}
