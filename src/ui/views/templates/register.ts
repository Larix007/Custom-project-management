// The "Modèles" page (the reference lists a project is built from) and the
// templates in action: the templates of the projects (follow, preview, apply)
// and the project templates (save a project as a model, create one from it).
import { pageOf, type Register } from '../../shell/plugins';
import { templateCommands } from './commands';
import { TemplateOverlays } from './ProjectTemplateDialogs';
import './templates.css';
import { TemplatesPage } from './TemplatesPage';

export const register: Register = (plugins) => {
  plugins.pages.register('templates', pageOf('templates', TemplatesPage));
  plugins.overlays.register('templates.dialogs', TemplateOverlays);
  plugins.commands.register('templates', templateCommands);
};
