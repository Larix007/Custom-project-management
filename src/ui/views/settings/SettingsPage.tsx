// "Réglages": the settings the pack declares (a generated form), the name
// written in the audit stamps, the reference lists, and the workspace file
// (export, import, demonstration, Restore Deleted).
import type { JSX } from 'preact';
import { Button } from '../../kit/Button';
import { Icon } from '../../kit/icons';
import { Toggle } from '../../kit/Segmented';
import { isPlainSetting, SettingsForm } from '../../kit/SettingsForm';
import { useApp, useDataVersion } from '../../shell/app-context';
import { routeHash, type Route } from '../../shell/routing';
import { settingEditors } from '../../shell/setting-editors';
import { RecordList } from '../records/RecordList';
import { RestoreDeleted } from '../records/RestoreDeleted';

export function SettingsPage({ route }: { route: Extract<Route, { page: 'settings' }> }): JSX.Element {
  const app = useApp();
  const { t, ws } = app;
  useDataVersion();
  const back = (
    <a class="page__back" href={routeHash({ page: 'settings' })}><Icon name="chevronLeft" size="sm" /> {t('nav.settings')}</a>
  );
  if (route.section === 'restore') return <div class="page" data-testid="settings-page">{back}<RestoreDeleted /></div>;
  const listed = route.section === 'records' && route.entity ? ws.store.entityDef(route.entity) : undefined;
  if (listed) {
    return (
      <div class="page" data-testid="settings-page">
        {back}
        <header class="page__header"><div class="page__titles"><h1 class="page__title">{listed.labelPlural}</h1></div></header>
        <div class="page__body"><RecordList key={listed.key} entity={listed.key} /></div>
      </div>
    );
  }
  return <SettingsIndex />;
}

function SettingsIndex(): JSX.Element {
  const app = useApp();
  const { t, ws, notifier } = app;
  // "Réglages de l'espace": the settings shared by the team; what each user sets for himself is in "Préférences".
  const settings = app.settingDefs().filter((setting) => setting.scope === 'workspace' && isPlainSetting(setting));
  const readOnly = ws.store.readOnly();
  const locked = readOnly.on ? t('readOnly.banner', { reason: readOnly.reason ?? '' }) : false;
  // A read-only state with another reason (a workspace written by a newer version) is not ours to lift.
  const manualLock = readOnly.on && readOnly.reason === t('settings.lockReason');
  const references = ws.store.schema().filter((def) => def.class === 'reference' && !def.key.startsWith('_') && def.options?.area !== 'templates');
  const deleted = ws.store.restoreCandidates().length;
  const profile = app.personal.profiles.current();
  const has = (page: string): boolean => app.plugins.pages.get(page) !== undefined;

  return (
    <div class="page page--narrow" data-testid="settings-page">
      <header class="page__header"><div class="page__titles"><h1 class="page__title">{t('settings.title')}</h1></div></header>
      {settings.length > 0 ? (
        <section class="card" aria-label={t('settings.workspace')}>
          <h2 class="card__title">{t('settings.workspace')}</h2>
          <SettingsForm
            defs={settings} value={(key) => ws.settings.get(key)} isStored={(key) => ws.settings.isStored(key)} lists={ws.lists} {...settingEditors(app)}
            onSet={(key, value) => {
              const written = ws.settings.set(key, value);
              if (!written.ok) return app.say(written.refusal);
            }}
            onReset={(key) => {
              const reset = ws.settings.reset(key);
              if (!reset.ok) notifier.note(app.say(reset.refusal), { level: 'warning' });
            }}
            locked={locked || undefined} generalLabel={t('settings.workspace')} testId="workspace-settings"
          />
        </section>
      ) : null}
      <section class="card" aria-label={t('settings.personal')}>
        <h2 class="card__title">{t('settings.personal')}</h2>
        <p class="muted">{t('settings.personalText', { name: profile.name })}</p>
        <ul class="linklist">
          {has('preferences') ? (
            <li><a href={routeHash({ page: 'preferences' })} data-testid="open-preferences"><Icon name="user" size="sm" /><span>{t('nav.preferences')}</span></a></li>
          ) : null}
          {has('configuration') ? (
            <li><a href={routeHash({ page: 'configuration' })} data-testid="open-configuration"><Icon name="settings" size="sm" /><span>{t('nav.configuration')}</span></a></li>
          ) : null}
        </ul>
      </section>
      <section class="card" aria-label={t('settings.lists')}>
        <h2 class="card__title">{t('settings.lists')}</h2>
        {references.length === 0 ? <p class="muted">{t('settings.noLists')}</p> : (
          <ul class="linklist">
            {references.map((reference) => (
              <li key={reference.key}>
                <a href={routeHash({ page: 'settings', section: 'records', entity: reference.key })} data-testid={`settings-list-${reference.key}`}>
                  <Icon name="list" size="sm" />
                  <span>{reference.labelPlural}</span>
                  <span class="linklist__count">{ws.store.table(reference.key).count()}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section class="card" aria-label={t('settings.data')}>
        <h2 class="card__title">{t('settings.data')}</h2>
        <p class="muted">{t(app.booted.durable ? 'settings.dataText' : 'shell.memoryOnlyText')}</p>
        <div class="card__buttons">
          <Button icon="download" onClick={() => void app.run('workspace.export')} data-testid="export">{t('shell.export')}</Button>
          <Button icon="download" onClick={() => void app.run('workspace.exportData')} data-testid="export-data">{t('shell.exportData')}</Button>
          <Button icon="upload" disabled={locked} onClick={() => void app.run('workspace.import')} data-testid="import">{t('shell.import')}</Button>
          {app.registry.get('workspace.demo')
            ? <Button icon="database" disabled={locked} onClick={() => void app.run('workspace.demo')}>{t('shell.loadDemo')}</Button> : null}
          <Button onClick={() => void app.run('workspace.new')} data-testid="new-workspace">{t('shell.new')}</Button>
          <a class="btn" href={routeHash({ page: 'settings', section: 'restore' })} data-testid="open-restore">
            <Icon name="restore" /> {t('restore.title')}{deleted > 0 ? ` (${deleted})` : ''}
          </a>
        </div>
        <div class="card__row card__row--toggle">
          <Toggle
            checked={readOnly.on} disabled={readOnly.on && !manualLock} label={t('settings.lock')}
            onChange={(on) => app.setReadOnly(on ? t('settings.lockReason') : null)}
          />
          <span class="muted">{t('settings.lockHelp')}</span>
        </div>
      </section>
    </div>
  );
}
