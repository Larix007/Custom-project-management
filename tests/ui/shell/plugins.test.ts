// The plug-ins of the interface: what each feature registers, and what the
// packs delivered with the application need to find there.
import { describe, expect, it } from 'vitest';
import { GENERIC_PACK } from '../../../src/packs/generic';
import { trackerPack } from '../../../src/packs/tracker';
import { createShellPlugins, pageOf, type PageProps, type Register } from '../../../src/ui/shell/plugins';
import { register as registerShell } from '../../../src/ui/shell/register';
import type { Route } from '../../../src/ui/shell/routing';
import { register as registerAgenda } from '../../../src/ui/views/agenda/register';
import { register as registerBudget } from '../../../src/ui/views/budget/register';
import { register as registerCheckpoints } from '../../../src/ui/views/checkpoints/register';
import { register as registerConfiguration } from '../../../src/ui/views/configuration/register';
import { register as registerDashboard } from '../../../src/ui/views/dashboard/register';
import { register as registerDocuments } from '../../../src/ui/views/documents/register';
import { register as registerGantt } from '../../../src/ui/views/gantt/register';
import { register as registerMatrix } from '../../../src/ui/views/matrix/register';
import { register as registerOutline } from '../../../src/ui/views/outline/register';
import { register as registerPreferences } from '../../../src/ui/views/preferences/register';
import { register as registerProjects } from '../../../src/ui/views/projects/register';
import { register as registerRecords } from '../../../src/ui/views/records/register';
import { register as registerSettings } from '../../../src/ui/views/settings/register';
import { register as registerTemplates } from '../../../src/ui/views/templates/register';
import { register as registerVariance } from '../../../src/ui/views/variance/register';

function plugged(...features: Register[]) {
  const plugins = createShellPlugins();
  for (const register of features) register(plugins);
  return plugins;
}

describe('what the features plug in', () => {
  it('gives each feature its own ids, so that all of them register side by side', () => {
    const plugins = plugged(registerShell, registerRecords, registerProjects, registerTemplates, registerSettings);
    // Adapted: the record screens bring the workbench of the grid (#/dev/grid, architecture § 8 bis B).
    expect(plugins.pages.ids()).toEqual(['dev', 'projects', 'templates', 'settings']);
    expect(plugins.views.ids()).toEqual(['grid']);
    // Adapted: the shell now plugs in the history panel (architecture § 8 bis A).
    // Adapted with the templates lot: the feature brings its dialogs and its commands.
    // Adapted with the shell lot: the shell plugs in the panel of all the commands of the pack (inventory 10).
    // Adapted with F-CFG-21: the records plug in the window that chooses several records at once.
    expect(plugins.overlays.ids()).toEqual(['history', 'surface', 'record.drawer', 'record.pickMany', 'templates.dialogs']);
    expect(plugins.projectStrips.ids()).toEqual(['lifecycle']);
    // Adapted: the shell also plugs in the gestures of the grid (copy, paste, fill, export…).
    // Adapted with the shell lot: the shell brings the upkeep commands (reset, copy, backup, print, all commands).
    expect(plugins.commands.ids()).toEqual(['shell', 'grid', 'upkeep', 'records', 'templates']);
    // Nothing brings these yet: the registries are the extension points of the lots to come.
    for (const empty of [plugins.fieldKinds, plugins.derivations, plugins.importReaders, plugins.updateHandlers, plugins.widgets]) {
      expect(empty.ids()).toEqual([]);
    }
  });

  it('registers one feature at a time: a feature left out takes nothing of the others with it', () => {
    expect(plugged(registerSettings).pages.ids()).toEqual(['settings']);
    expect(plugged(registerShell).pages.ids()).toEqual([]);
    const withoutTemplates = plugged(registerShell, registerRecords, registerProjects, registerSettings);
    expect(withoutTemplates.pages.ids()).toEqual(['dev', 'projects', 'settings']);
    expect(withoutTemplates.commands.ids()).toEqual(['shell', 'grid', 'upkeep', 'records']);
  });

  it('plugs the personalisation in: dashboards with their delivered widgets, preferences, configuration', () => {
    const plugins = plugged(registerDashboard, registerPreferences, registerConfiguration);
    expect(plugins.pages.ids()).toEqual(['dashboard', 'preferences', 'configuration']);
    // The dashboard of a project is a kind of view: the shell offers its tab as soon as it is there.
    expect(plugins.views.ids()).toEqual(['dashboard']);
    expect(plugins.commands.ids()).toEqual(['dashboard', 'preferences', 'configuration']);
    expect(plugins.widgets.ids()).toEqual(['counts', 'upcoming', 'late', 'mine', 'recent', 'shortcuts', 'note']);
    for (const [id, widget] of plugins.widgets.entries()) {
      expect(widget.title, id).toMatch(/^widget\./);
      expect(widget.size?.columns, id).toBeGreaterThan(0);
    }
    // The history of the whole workspace has no place on the dashboard of one project.
    expect(plugins.widgets.get('recent')?.scopes).toEqual(['home']);
    // Each of them comes alone: none needs another one.
    expect(plugged(registerPreferences).pages.ids()).toEqual(['preferences']);
    expect(plugged(registerDashboard).widgets.ids()).toHaveLength(7);
  });

  it('refuses a feature registered twice', () => {
    expect(() => plugged(registerRecords, registerRecords)).toThrow("The view kind 'grid' is registered twice.");
  });

  it('draws every kind of view the delivered packs declare', () => {
    // Adapted with the Schedule lot: the packs declare views of the kind "matrix", drawn by the matrix feature.
    // Adapted with the project views lot: the kinds "tree" and "wbs" are drawn by the outline feature, "dashboard" by the dashboards.
    // Adapted with the Gantt lot: the kind "gantt" is drawn by the gantt feature.
    // Adapted with the Budget lot: the kind "pivot" is drawn by the budget feature.
    // Adapted with the variance lot: the kind "report" is drawn by the variance feature.
    // Adapted with the documents lot: the kind "documents" is drawn by the documents feature.
    const plugins = plugged(registerRecords, registerMatrix, registerOutline, registerDashboard, registerCheckpoints, registerAgenda, registerGantt, registerBudget, registerVariance, registerDocuments);
    const kinds = new Set([...GENERIC_PACK.views, ...trackerPack.views].map((view) => view.kind));
    expect([...kinds].filter((kind) => !plugins.views.has(kind))).toEqual([]);
  });
});

describe('a page of the shell', () => {
  it('is drawn for the routes of its own page only', () => {
    const drawn: Route[] = [];
    const Templates = ({ route }: { route: Extract<Route, { page: 'templates' }> }): null => {
      drawn.push(route);
      return null;
    };
    const Page = pageOf('templates', Templates) as (props: PageProps) => { type: unknown; props: { route: Route } } | null;
    expect(Page({ route: { page: 'settings' } })).toBeNull();
    const route: Route = { page: 'templates', entity: 'activityType' };
    const node = Page({ route });
    expect(node?.type).toBe(Templates);
    expect(node?.props.route).toBe(route);
  });
});
