// The "Réglages" page: settings, identity, reference lists, the workspace file.
import { pageOf, type Register } from '../../shell/plugins';
import { SettingsPage } from './SettingsPage';

export const register: Register = (plugins) => {
  plugins.pages.register('settings', pageOf('settings', SettingsPage));
};
