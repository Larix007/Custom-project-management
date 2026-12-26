// "Préférences" (architecture § 8 bis D): what each user sets for himself.
// The general preferences are generated from the settings of scope `user` the
// kernel and the pack declare - grouped, searchable, each with its delivered
// default and a way back to it; the profile, the shortcuts and the layout of
// the screens have their own sections.
import type { JSX } from 'preact';
import { Segmented } from '../../kit/Segmented';
import { isPlainSetting, SettingsForm } from '../../kit/SettingsForm';
import { useApp, useDataVersion } from '../../shell/app-context';
import type { Route } from '../../shell/routing';
import { settingEditors } from '../../shell/setting-editors';
import { LayoutSection } from './LayoutSection';
import { ProfileSection } from './ProfileSection';
import { ShortcutsSection } from './ShortcutsSection';

const SECTIONS = ['general', 'profile', 'shortcuts', 'layout'] as const;
type Section = (typeof SECTIONS)[number];

export function PreferencesPage({ route }: { route: Extract<Route, { page: 'preferences' }> }): JSX.Element {
  const app = useApp();
  const { t, ws } = app;
  useDataVersion();
  const section: Section = SECTIONS.includes(route.section as Section) ? (route.section as Section) : 'general';
  const titles: Record<Section, string> = {
    general: t('prefs.general'), profile: t('prefs.profile'), shortcuts: t('prefs.shortcuts'), layout: t('prefs.layout'),
  };
  const readOnly = ws.store.readOnly();
  const defs = app.settingDefs().filter((def) => def.scope === 'user' && isPlainSetting(def));
  return (
    <div class="page" data-testid="preferences-page">
      <header class="page__header">
        <div class="page__titles">
          <h1 class="page__title">{t('nav.preferences')}</h1>
          <p class="page__lead">{t('prefs.lead', { name: app.personal.profiles.current().name })}</p>
        </div>
      </header>
      <Segmented
        label={t('nav.preferences')} value={section} onChange={(next) => app.navigate({ page: 'preferences', section: next })}
        options={SECTIONS.map((id) => ({ value: id, label: titles[id] }))}
      />
      <section class="prefs card" aria-label={titles[section]}>
        {section === 'general' ? (
          <SettingsForm
            defs={defs} value={(key) => ws.settings.get(key)} isStored={(key) => ws.settings.isStored(key)} lists={ws.lists} {...settingEditors(app)}
            onSet={(key, value) => {
              const result = ws.settings.set(key, value);
              if (!result.ok) return app.say(result.refusal);
            }}
            onReset={(key) => {
              const result = ws.settings.reset(key);
              if (!result.ok) app.notifier.note(app.say(result.refusal), { level: 'warning' });
            }}
            locked={readOnly.on ? t('readOnly.banner', { reason: readOnly.reason ?? '' }) : undefined}
            generalLabel={t('prefs.general')} testId="prefs-general"
          />
        ) : null}
        {section === 'profile' ? <ProfileSection key={app.personal.profiles.current().id} /> : null}
        {section === 'shortcuts' ? <ShortcutsSection /> : null}
        {section === 'layout' ? <LayoutSection /> : null}
      </section>
    </div>
  );
}
