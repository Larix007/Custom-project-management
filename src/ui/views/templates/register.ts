// The "Modèles" page: the reference lists a project is built from.
import { pageOf, type Register } from '../../shell/plugins';
import { TemplatesPage } from './TemplatesPage';

export const register: Register = (plugins) => {
  plugins.pages.register('templates', pageOf('templates', TemplatesPage));
};
