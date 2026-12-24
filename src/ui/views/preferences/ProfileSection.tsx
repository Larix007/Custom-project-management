// Who uses this device (architecture § 8 bis D): the profile in use is
// edited here, another one is created or chosen - a local stand-in for the
// accounts a server will give. Everything personal (views, preferences,
// dashboards) is stored under the profile.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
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
      </form>
    </div>
  );
}
