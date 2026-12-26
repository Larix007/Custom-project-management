import { describe, expect, it } from 'vitest';
import type { ImportProfile } from '../../../src/domain/model/pack';
import { createPlugins, importReaderFor, type ImportReader } from '../../../src/application/plugins/plugins';
import { createRegistry } from '../../../src/application/plugins/registry';

describe('a registry of plug-ins', () => {
  it('finds by id what was registered, in registration order', () => {
    const registry = createRegistry<number>('widget');
    expect(registry.ids()).toEqual([]);
    expect(registry.get('a')).toBeUndefined();
    registry.register('b', 2);
    registry.register('a', 1);
    expect(registry.get('a')).toBe(1);
    expect(registry.has('b')).toBe(true);
    expect(registry.has('c')).toBe(false);
    expect(registry.ids()).toEqual(['b', 'a']);
    expect(registry.values()).toEqual([2, 1]);
    expect(registry.entries()).toEqual([['b', 2], ['a', 1]]);
  });

  it('refuses an id registered twice and an empty id, naming what is registered', () => {
    const registry = createRegistry<number>('view kind');
    registry.register('grid', 1);
    expect(() => registry.register('grid', 2)).toThrow("The view kind 'grid' is registered twice.");
    expect(() => registry.register('', 3)).toThrow('A view kind needs an id.');
    expect(registry.entries()).toEqual([['grid', 1]]);
  });

  it('takes an item back, and only the item it registered', () => {
    const registry = createRegistry<object>('page');
    const first = {};
    const unregister = registry.register('settings', first);
    unregister();
    expect(registry.has('settings')).toBe(false);
    // The id is free again; taking the first one back a second time leaves the new one in place.
    const second = {};
    registry.register('settings', second);
    unregister();
    expect(registry.get('settings')).toBe(second);
  });

  it('hands out copies: a caller cannot change the registry through a listing', () => {
    const registry = createRegistry<number>('widget');
    registry.register('a', 1);
    registry.ids().push('b');
    registry.entries().length = 0;
    expect(registry.ids()).toEqual(['a']);
  });
});

describe('the plug-ins of an application', () => {
  it('gives each application its own registries, one per extension point', () => {
    const plugins = createPlugins();
    expect(Object.keys(plugins).sort()).toEqual([
      // Adapted with the project views lot: the tabs features add to the drawer of a record (dependencies, comments, history).
      // Adapted with the shell lot: a warning before a deletion (R-SCH-62) and a report after a save (R-BUD-88) are extension points too.
      // Adapted with the final lot: the fields a feature locks in a form, the parts features plug into the window of a record
      // (F-SCH-14, F-SCH-15, F-SCH-31) and the computed columns of a list window (F-SCH-26) are extension points too.
      // Adapted with the configuration lot (§ 8 bis D): what a feature declares of its options (types, bounds, choices, help) is an extension point too.
      'commands', 'deletionWarnings', 'demoSteps', 'derivations', 'fieldKinds', 'fieldLocks', 'formParts', 'importReaders', 'listParts', 'listSources', 'optionSchemas', 'overlays', 'pages', 'projectStrips',
      // Adapted with the closing lot: the question a feature asks before a record is written, whatever the screen (R-BUD-87),
      // and the lists a feature derives from its records for another screen (R-CFG-45).
      'recordPanels', 'saveReports', 'updateHandlers', 'views', 'widgets', 'writeQuestions', 'writeTakeovers',
    ]);
    plugins.views.register('grid', 'a grid');
    expect(createPlugins().views.has('grid')).toBe(false);
    // The same id in two registries is two different things.
    plugins.pages.register('grid', 'a page');
    expect(plugins.pages.get('grid')).toBe('a page');
  });

  it('names what is registered twice by its extension point', () => {
    const plugins = createPlugins();
    plugins.derivations.register('total', () => 0);
    expect(() => plugins.derivations.register('total', () => 1)).toThrow("The derived calculation 'total' is registered twice.");
    plugins.widgets.register('kpi', { title: 'widget.kpi', component: null });
    expect(() => plugins.widgets.register('kpi', { title: 'x', component: null })).toThrow("The widget 'kpi' is registered twice.");
  });

  it('reads an import profile with the reader it names, else with the one of its format', () => {
    const plugins = createPlugins();
    const profile = (extra: Partial<ImportProfile>): ImportProfile => ({ id: 'p', label: 'P', format: 'csv', tables: [], ...extra });
    expect(importReaderFor(plugins, profile({}))).toBeUndefined();
    const csv: ImportReader = () => ({ ok: true, value: [] });
    const workbook: ImportReader = () => ({ ok: true, value: [{ name: 'Sheet1', headers: [], rows: [] }] });
    plugins.importReaders.register('csv', csv);
    plugins.importReaders.register('planningWorkbook', workbook);
    expect(importReaderFor(plugins, profile({}))).toBe(csv);
    expect(importReaderFor(plugins, profile({ format: 'xlsx', handler: 'planningWorkbook' }))).toBe(workbook);
    // A handler nobody registered falls back on the format; an unknown format has no reader.
    expect(importReaderFor(plugins, profile({ handler: 'missing' }))).toBe(csv);
    expect(importReaderFor(plugins, profile({ format: 'xml' }))).toBeUndefined();
  });
});

describe('the tabs features add to the drawer of a record', () => {
  it('are kept in the order they were plugged in, each saying which records it applies to and what it counts', () => {
    const plugins = createPlugins<{ view: unknown; page: unknown; overlay: unknown; projectStrip: unknown; widget: unknown; recordPanel: string; host: { kinds: string[] } }>();
    plugins.recordPanels.register('dependencies', { title: 'deps', component: 'Deps', applies: (host, entity) => host.kinds.includes(entity), count: () => 2 });
    plugins.recordPanels.register('comments', { title: 'comments', component: 'Comments' });
    expect(plugins.recordPanels.ids()).toEqual(['dependencies', 'comments']);
    const host = { kinds: ['task'] };
    const shown = (entity: string): string[] => plugins.recordPanels.entries().filter(([, panel]) => panel.applies?.(host, entity) ?? true).map(([id]) => id);
    expect(shown('task')).toEqual(['dependencies', 'comments']);
    expect(shown('person')).toEqual(['comments']);
    expect(plugins.recordPanels.get('dependencies')?.count?.(host, 'task', 'T1')).toBe(2);
    expect(() => plugins.recordPanels.register('comments', { title: 'x', component: 'X' })).toThrow("The record panel 'comments' is registered twice.");
  });
});
