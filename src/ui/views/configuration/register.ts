// The configuration screens of the workspace: value lists, custom fields,
// form layouts, names, and the configuration file.
import type { Command } from '../../../application/commands';
import type { App } from '../../shell/app-model';
import { pageOf, type Register } from '../../shell/plugins';
import './configuration.css';
import { ConfigurationPage } from './ConfigurationPage';

function configurationCommands(app: App): Command[] {
  return [{
    id: 'nav.configuration', label: () => app.t('nav.configuration'), writes: false, group: 'navigation',
    run: () => app.navigate({ page: 'configuration' }),
  }];
}

export const register: Register = (plugins) => {
  plugins.pages.register('configuration', pageOf('configuration', ConfigurationPage));
  plugins.commands.register('configuration', configurationCommands);
};
