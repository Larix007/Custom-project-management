// The dashboards: the home page of the rail, the dashboard of a project (a
// view of kind "dashboard"), and the widgets delivered with the application.
// Another feature plugs its own widgets into the same registry.
import type { Command } from '../../../application/commands';
import type { App } from '../../shell/app-model';
import { pageOf, type Register } from '../../shell/plugins';
import { Dashboard, DashboardPage, ProjectDashboardView } from './Dashboard';
import './dashboard.css';
import { CountsWidget, LateWidget, MineWidget, NoteWidget, RecentWidget, ShortcutsWidget, UpcomingWidget } from './widgets';

function dashboardCommands(app: App): Command[] {
  return [{
    id: 'nav.dashboard', label: () => app.t('nav.dashboard'), writes: false, group: 'navigation', shortcut: 'Alt+4',
    run: () => app.navigate({ page: 'dashboard' }),
  }];
}

export const register: Register = (plugins) => {
  plugins.pages.register('dashboard', pageOf('dashboard', DashboardPage));
  plugins.views.register('dashboard', ProjectDashboardView);
  plugins.commands.register('dashboard', dashboardCommands);
  plugins.widgets.register('counts', { title: 'widget.counts', component: CountsWidget, size: { columns: 4, rows: 2 } });
  plugins.widgets.register('upcoming', { title: 'widget.upcoming', component: UpcomingWidget, size: { columns: 4, rows: 2 } });
  plugins.widgets.register('late', { title: 'widget.late', component: LateWidget, size: { columns: 4, rows: 2 } });
  plugins.widgets.register('mine', { title: 'widget.mine', component: MineWidget, size: { columns: 6, rows: 2 } });
  plugins.widgets.register('recent', { title: 'widget.recent', component: RecentWidget, size: { columns: 6, rows: 2 }, scopes: ['home'] });
  plugins.widgets.register('shortcuts', { title: 'widget.shortcuts', component: ShortcutsWidget, size: { columns: 4, rows: 2 } });
  plugins.widgets.register('note', { title: 'widget.note', component: NoteWidget, size: { columns: 4, rows: 2 } });
};

export { Dashboard };
