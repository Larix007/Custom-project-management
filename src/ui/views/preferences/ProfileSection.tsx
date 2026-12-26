// Who uses this device (architecture § 8 bis D): the profile in use is
// edited here, another one is created or chosen - a local stand-in for the
// accounts a server will give. Everything personal (views, preferences,
// dashboards) is stored under the profile.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { duplicateProfile, exportProfile, importProfile, resetProfile, type ProfileFileDeps } from '../../../application/personal';
import { cleanInitials, initialsOf, PROFILE_COLORS } from '../../../domain/personal';
import { Avatar, Swatches } from '../../kit/Avatar';
import { Button } from '../../kit/Button';
import { useApp, useDataVersion } from '../../shell/app-context';

export function ProfileSection(): JSX.Element {
  const app = useApp();
  const { t, notifier } = app;
  useDataVersion();
  const profiles = app.personal.profiles;
  const me = profiles.current();
  const [name, setName] = useState(me.name);
  const [initials, setInitials] = useState(me.initials);
  const [color, setColor] = useState(me.color);
  const [other, setOther] = useState('');
  const [problem, setProblem] = useState('');
  const readOnly = app.ws.store.readOnly();
  const locked = readOnly.on ? t('readOnly.banner', { reason: readOnly.reason ?? '' }) : undefined;
  const changed = name.trim() !== me.name || cleanInitials(initials, name) !== me.initials || color !== me.color;

  const save = (): void => {
    const edited = profiles.edit(me.id, { name, initials: initials.trim().length > 0 ? initials : initialsOf(name), color });
    if (!edited.ok) {
      setProblem(app.say(edited.refusal));
      return;
    }
    setProblem('');
    setInitials(edited.value.initials);
    notifier.note(t('profile.saved'));
    // The audit stamps bear the name of the profile: the workspace is opened again under the new one.
    if (edited.value.name !== me.name) void app.ws.persistence?.flush().then(() => app.reload());
  };
  // § 8 bis D: everything personal travels with its profile — duplicated, exported, taken from a file, put back to the defaults.
  const fileDeps: ProfileFileDeps = {
    store: app.ws.store, memory: app.env.memory, copyName: (of) => t('profile.copyOf', { name: of }),
    name: (key, fallback, params) => (app.ws.i18n.has(key) ? app.ws.i18n.t(key, params) : fallback),
  };
  const refusedNote = (result: { ok: boolean; refusal?: Parameters<typeof app.say>[0] }): boolean => {
    if (!result.ok && result.refusal) notifier.note(app.say(result.refusal), { level: 'warning' });
    return !result.ok;
  };
  const exportOne = (id: string): void => {
    const file = exportProfile(fileDeps, id);
    if (refusedNote(file) || !file.ok) return;
    app.env.files.saveText(file.value.fileName, file.value.text, 'application/json');
    notifier.note(t('records.exported', { file: file.value.fileName }));
  };
  const importOne = async (): Promise<void> => {
    const file = await app.env.files.pickText('.json,application/json');
    if (!file) return;
    const taken = importProfile(fileDeps, file.text);
    if (refusedNote(taken) || !taken.ok) return;
    notifier.note(t('profile.imported', { name: taken.value.profile.name, count: taken.value.settings, views: taken.value.views }));
  };
  const resetMine = async (): Promise<void> => {
    const yes = await notifier.confirm(t('profile.resetAsk', { name: me.name }), { title: t('profile.reset'), destructive: true, yes: t('profile.reset'), no: t('kit.cancel') });
    if (!yes || refusedNote(resetProfile(fileDeps, me.id))) return;
    // Theme, language and formats are read when the workspace opens: it is opened again with the defaults.
    await app.ws.persistence?.flush();
    await app.reload();
  };
  const create = (): void => {
    const created = profiles.create({ name: other });
    if (!created.ok) {
      notifier.note(app.say(created.refusal), { level: 'warning' });
      return;
    }
    setOther('');
    void app.switchProfile(created.value.id);
  };

  return (
    <div class="prefs__section" data-testid="prefs-profile">
      <h2 class="prefs__title">{t('profile.mine')}</h2>
      <form
        class="prefs__profile" onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <Avatar initials={cleanInitials(initials, name)} color={color} size="lg" />
        <label class="prefs__field">
          <span>{t('profile.name')}</span>
          <input type="text" class="input" value={name} maxLength={60} disabled={locked !== undefined} data-testid="profile-name" onInput={(event) => setName(event.currentTarget.value)} />
        </label>
        <label class="prefs__field prefs__field--short">
          <span>{t('profile.initials')}</span>
          <input type="text" class="input" value={initials} maxLength={3} disabled={locked !== undefined} data-testid="profile-initials" onInput={(event) => setInitials(event.currentTarget.value)} />
        </label>
        <Swatches colors={PROFILE_COLORS} value={color} onChange={setColor} label={t('profile.color')} />
        <Button type="submit" variant="primary" disabled={locked ?? (changed ? false : t('views.unchanged'))} data-testid="profile-save">{t('form.save')}</Button>
      </form>
      {problem ? <p class="field__error" role="alert" data-testid="profile-problem">{problem}</p> : null}

      <h2 class="prefs__title">{t('profile.others')}</h2>
      <p class="muted">{t('profile.othersText')}</p>
      <ul class="prefs__profiles" data-testid="profiles">
        {profiles.list().map((profile) => (
          <li key={profile.id} class="prefs__person" data-testid="profile-row" data-name={profile.name} data-current={profile.id === me.id ? 'true' : 'false'}>
            <Avatar initials={profile.initials} color={profile.color} />
            <strong>{profile.name}</strong>
            <Button size="sm" variant="ghost" icon="copy" disabled={locked ?? false} data-testid="profile-duplicate" onClick={() => void refusedNote(duplicateProfile(fileDeps, profile.id))}>{t('profile.duplicate')}</Button>
            <Button size="sm" variant="ghost" icon="download" data-testid="profile-export" onClick={() => exportOne(profile.id)}>{t('profile.export')}</Button>
            {profile.id === me.id ? <span class="muted">{t('profile.inUse')}</span> : (
              <>
                <Button size="sm" onClick={() => void app.switchProfile(profile.id)} data-testid="profile-switch">{t('profile.switch')}</Button>
                <Button
                  size="sm" variant="ghost" icon="trash" disabled={locked ?? false} data-testid="profile-remove"
                  onClick={() => {
                    void notifier.confirm(t('profile.removeConfirm', { name: profile.name }), { title: t('profile.remove'), destructive: true, yes: t('profile.remove'), no: t('kit.cancel') })
                      .then((yes) => {
                        if (!yes) return;
                        const removed = profiles.remove(profile.id);
                        if (!removed.ok) notifier.note(app.say(removed.refusal), { level: 'warning' });
                      });
                  }}
                >
                  {t('profile.remove')}
                </Button>
              </>
            )}
          </li>
        ))}
      </ul>
      <form
        class="prefs__add" onSubmit={(event) => {
          event.preventDefault();
          create();
        }}
      >
        <input
          type="text" class="input" value={other} maxLength={60} placeholder={t('profile.newName')} aria-label={t('profile.newName')}
          disabled={locked !== undefined} data-testid="profile-new" onInput={(event) => setOther(event.currentTarget.value)}
        />
        <Button type="submit" icon="plus" disabled={locked ?? other.trim().length === 0} data-testid="profile-create">{t('profile.create')}</Button>
        <Button icon="upload" disabled={locked ?? false} data-testid="profile-import" onClick={() => void importOne()}>{t('profile.import')}</Button>
        <Button variant="ghost" icon="restore" disabled={locked ?? false} data-testid="profile-reset" onClick={() => void resetMine()}>{t('profile.reset')}</Button>
      </form>
    </div>
  );
}
