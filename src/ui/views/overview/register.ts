// The overview of a project: widgets plugged into the registry of the
// dashboards. The pack places them on the dashboard of a project
// (`features.dashboard.project`); each user rearranges his own.
import type { Register } from '../../shell/plugins';
import './overview.css';
import { KeyDatesWidget, LifecycleWidget, NextGateWidget, ProgressWidget, ProjectHistoryWidget } from './widgets';

export const register: Register = (plugins) => {
  plugins.widgets.register('overview.lifecycle', { title: 'overview.widget.lifecycle', component: LifecycleWidget, size: { columns: 12, rows: 1 }, scopes: ['project'] });
  plugins.widgets.register('overview.keyDates', { title: 'overview.widget.keyDates', component: KeyDatesWidget, size: { columns: 4, rows: 2 }, scopes: ['project'] });
  plugins.widgets.register('overview.progress', { title: 'overview.widget.progress', component: ProgressWidget, size: { columns: 4, rows: 2 }, scopes: ['project'] });
  plugins.widgets.register('overview.nextGate', { title: 'overview.widget.nextGate', component: NextGateWidget, size: { columns: 4, rows: 2 }, scopes: ['project'] });
  plugins.widgets.register('overview.history', { title: 'overview.widget.history', component: ProjectHistoryWidget, size: { columns: 4, rows: 2 }, scopes: ['project'] });
};
