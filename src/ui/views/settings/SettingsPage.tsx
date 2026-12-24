// "Réglages": the settings the pack declares (a generated form), the name
// written in the audit stamps, the reference lists, and the workspace file
// (export, import, demonstration, Restore Deleted).
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import type { EntityDef } from '../../../core/model/schema';
import type { DraftProblem } from '../../../core/records';
import { Button } from '../../kit/Button';
import { Field } from '../../kit/Field';
import { EntityForm } from '../../kit/form';
import { Icon } from '../../kit/icons';
import { TextInput } from '../../kit/inputs';
import { Toggle } from '../../kit/Segmented';
import { useApp, useDataVersion } from '../../shell/app-context';
import { identity } from '../../shell/bootstrap';
import { routeHash, type Route } from '../../shell/routing';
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
  const [name, setName] = useState(identity.name());
  const settings = ws.config.pack().settings;
  const readOnly = ws.store.readOnly();
  const locked = readOnly.on ? t('readOnly.banner', { reason: readOnly.reason ?? '' }) : false;
  // A read-only state with another reason (a workspace written by a newer version) is not ours to lift.
  const manualLock = readOnly.on && readOnly.reason === t('settings.lockReason');
  const references = ws.store.schema().filter((def) => def.class === 'reference' && !def.key.startsWith('_') && def.options?.area !== 'templates');
  const deleted = ws.store.restoreCandidates().length;

  // The declared settings as one record: the same generated form as any entity.
  const def: EntityDef = {
    key: 'settings', label: t('nav.settings'), labelPlural: t('nav.settings'), removal: 'hard', undo: false,
    fields: settings.map((setting) => ({
      key: setting.key, label: setting.label, kind: setting.kind, list: setting.list, group: setting.group, help: setting.help,
      min: setting.min, max: setting.max,
    })),
  };
  const record = { id: 'settings', _v: 0, ...Object.fromEntries(settings.map((setting) => [setting.key, ws.settings.get(setting.key) ?? null])) };
  const save = (values: Record<string, unknown>): DraftProblem[] | void => {
    const problems: DraftProblem[] = [];
    for (const [key, value] of Object.entries(values)) {
      const written = ws.settings.set(key, value);
      if (!written.ok) problems.push({ field: key, code: written.refusal.code, message: written.refusal.message, params: written.refusal.params });
    }
    if (problems.length > 0) return problems;
    if (Object.keys(values).length > 0) notifier.note(t('settings.saved'));
  };

  return (
    <div class="page page--narrow" data-testid="settings-page">
      <header class="page__header"><div class="page__titles"><h1 class="page__title">{t('nav.settings')}</h1></div></header>
      {settings.length > 0 ? (
        <section class="card" aria-label={t('settings.workspace')}>
          <h2 class="card__title">{t('settings.workspace')}</h2>
          <EntityForm
            def={def} mode={readOnly.on ? 'view' : 'edit'} record={record} lists={ws.lists} refs={() => []} onSubmit={save}
            problemText={app.problemText} idPrefix="setting"
          />
        </section>
      ) : null}
      <section class="card" aria-label={t('settings.identity')}>
        <h2 class="card__title">{t('settings.identity')}</h2>
        <p class="muted">{t('settings.nameHelp')}</p>
        <form
          class="card__row"
          onSubmit={(event) => {
            event.preventDefault();
            if (name.trim().length === 0) return;
            identity.set(name);
            notifier.note(t('settings.identitySaved', { name: name.trim() }));
          }}
        >
          <Field id="identity-name" label={t('settings.name')}>
            <TextInput id="identity-name" value={name} onInput={setName} />
          </Field>
          <Button type="submit" disabled={name.trim().length === 0 ? t('settings.nameRequired') : false}>{t('common.save')}</Button>
        </form>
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
