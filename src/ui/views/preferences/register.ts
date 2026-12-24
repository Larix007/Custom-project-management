// "Préférences": the preferences of the user in use, his profile, his
// shortcuts and his layout of the screens.
import type { Command } from '../../../application/commands';
import type { App } from '../../shell/app-model';
import { pageOf, type Register } from '../../shell/plugins';
import './preferences.css';
import { PreferencesPage } from './PreferencesPage';

function preferencesCommands(app: App): Command[] {
  return [
    {
      id: 'nav.preferences', label: () => app.t('nav.preferences'), writes: false, group: 'navigation', shortcut: 'Ctrl+,',
      run: () => app.navigate({ page: 'preferences' }),
    },
    {
      id: 'nav.shortcuts', label: () => app.t('prefs.shortcuts'), writes: false, group: 'navigation',
      run: () => app.navigate({ page: 'preferences', section: 'shortcuts' }),
    },
  ];
}

export const register: Register = (plugins) => {
  plugins.pages.register('preferences', pageOf('preferences', PreferencesPage));
  plugins.commands.register('preferences', preferencesCommands);
};
