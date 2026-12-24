// The "Projets" page: the list of the projects of the workspace.
import type { Register } from '../../shell/plugins';
import { ProjectsPage } from './ProjectsPage';

export const register: Register = (plugins) => {
  plugins.pages.register('projects', ProjectsPage);
};
