// A small pack for the configuration tests.
import type { ConfigPack } from '../../src/domain/model/pack';
import type { Clock } from '../../src/application/ports/system';
import type { StorageAdapter } from '../../src/application/ports/storage';
import type { Workspace } from '../../src/application/workspace/open';
import { MemoryAdapter } from '../../src/infrastructure/storage/adapters';
import { openWorkspace, type TestOpenOptions } from './workspace';

export function demoPack(change: (pack: ConfigPack) => void = () => undefined): ConfigPack {
  const pack: ConfigPack = {
    id: 'demo', version: 1, locale: 'en',
    labels: { 'app.name': 'Demo tracker', 'demo.hello': 'Hello {name}' },
    entities: [
      {
        key: 'project', label: 'Project', labelPlural: 'Projects', removal: 'soft', undo: true,
        businessKey: ['code'], titleField: 'name', options: { itemName: 'project' },
        fields: [
          { key: 'code', label: 'Code', kind: 'code', required: true },
          { key: 'name', label: 'Name', kind: 'text', required: true },
          { key: 'status', label: 'Status', kind: 'list', list: 'STATUS', default: 'ACTIVE' },
          { key: 'budget', label: 'Budget', kind: 'money' },
        ],
      },
      {
        key: 'activityType', label: 'Activity type', labelPlural: 'Activity types', removal: 'deactivate', undo: true,
        businessKey: ['code'], activeField: { field: 'active', active: true, inactive: false },
        fields: [
          { key: 'code', label: 'Code', kind: 'code', required: true },
          { key: 'name', label: 'Name', kind: 'text', required: true },
          { key: 'leadTime', label: 'Lead time', kind: 'integer' },
          { key: 'active', label: 'Active', kind: 'bool', default: true },
        ],
      },
    ],
    levels: [{ key: 'project', label: 'Project', entity: 'project' }],
    lists: [
      {
        id: 'STATUS', label: 'Status',
        values: [
          { value: 'ACTIVE', roles: ['open', 'default'] }, { value: 'ON_HOLD', roles: ['open'] },
          { value: 'COMPLETED', roles: ['closed', 'done'] },
        ],
      },
      { id: 'SOURCE', label: 'Source', strict: false, values: [{ value: 'CR' }] },
    ],
    settings: [
      { key: 'defaultCurrency', label: 'Default currency', kind: 'code', scope: 'workspace', default: 'USD' },
      { key: 'workWeek', label: 'Days per week', kind: 'integer', scope: 'workspace', default: 5, min: 1, max: 7 },
      { key: 'showWeekends', label: 'Show weekends', kind: 'bool', scope: 'user', default: true },
      { key: 'zoom', label: 'Zoom', kind: 'text', scope: 'user', default: 'month' },
      { key: 'company', label: 'Company', kind: 'text', scope: 'workspace' },
    ],
    seeds: {
      activityType: [
        { code: 'DESIGN', name: 'Design', leadTime: 10 },
        { code: 'BUILD', name: 'Build', leadTime: 20 },
      ],
    },
    views: [
      { id: 'grid', label: 'Activities', kind: 'grid', entity: 'project', order: 1 },
      { id: 'gantt', label: 'Timeline', kind: 'gantt', entity: 'project', order: 2 },
    ],
    commands: [{ id: 'project.add', shortcut: 'Ctrl+N' }],
    importProfiles: [],
    updates: [],
    features: { core: { undoLimit: 10 }, planning: { weekStart: 1, workdays: [1, 2, 3, 4, 5] } },
  };
  change(pack);
  return pack;
}

export interface Opened {
  ws: Workspace;
  adapter: MemoryAdapter;
  logs: string[];
}

let tick = 0;
export const testClock: Clock = () => new Date(Date.UTC(2026, 5, 1, 8, 0, tick++)).toISOString().replace(/\.\d+Z$/, 'Z');

/** Opens (or reopens, when given the adapter of an earlier opening) a workspace on the pack. */
export async function open(
  pack: ConfigPack = demoPack(), adapter: StorageAdapter = new MemoryAdapter(), options: Partial<TestOpenOptions> = {},
): Promise<Opened> {
  const logs: string[] = [];
  const ws = await openWorkspace({
    pack, adapter, clock: testClock, user: () => 'alex', debounceMs: 0,
    log: (level, message) => logs.push(`${level} ${message}`), ...options,
  });
  return { ws, adapter: adapter as MemoryAdapter, logs };
}

/** Closes a workspace (everything saved) and opens it again, possibly on a newer pack. */
export async function reopen(opened: Opened, pack: ConfigPack, options: Partial<TestOpenOptions> = {}): Promise<Opened> {
  await opened.ws.persistence?.stop();
  return open(pack, opened.adapter, options);
}
