// A small schema for the record gestures: a soft-deleted entity with
// recursive children, a deactivate-only ordered reference, a hard-deleted link.
import type { EntityDef, ListDef } from '../../src/domain/model/schema';
import type { ListService } from '../../src/application/ports/services';
import type { Store } from '../../src/application/ports/store';
import { KERNEL_ENTITIES } from '../../src/domain/model/kernel';
import { createListService, listFieldRule } from '../../src/application/lists/service';
import { createStore } from '../../src/infrastructure/store/store';

export const LISTS: ListDef[] = [
  {
    id: 'STATUS', label: 'Status',
    values: [
      { value: 'OPEN', label: 'Open', roles: ['open', 'default'] },
      { value: 'IN_PROGRESS', label: 'In progress', roles: ['open'] },
      { value: 'DONE', label: 'Done', roles: ['closed', 'done'] },
      { value: 'LEGACY', active: false },
    ],
  },
  { id: 'SOURCE', label: 'Source', strict: false, values: [{ value: 'CR' }] },
];

export const ENTITIES: EntityDef[] = [
  {
    key: 'project', label: 'Project', labelPlural: 'Projects', removal: 'soft', undo: true,
    businessKey: ['code'], titleField: 'name', options: { itemName: 'project' },
    fields: [
      { key: 'code', label: 'Code', kind: 'code', required: true },
      { key: 'name', label: 'Name', kind: 'text', required: true },
      { key: 'status', label: 'Status', kind: 'list', list: 'STATUS', default: 'OPEN' },
      { key: 'budget', label: 'Budget', kind: 'money' },
      { key: 'start', label: 'Start', kind: 'date' },
      { key: 'progress', label: 'Progress', kind: 'integer', min: 0, max: 100 },
      { key: 'owner', label: 'Owner', kind: 'ref', ref: 'person' },
      { key: 'createdNote', label: 'Created note', kind: 'text', readOnly: true },
    ],
  },
  {
    key: 'task', label: 'Task', labelPlural: 'Tasks', removal: 'soft', undo: true, titleField: 'name',
    parent: [{ entity: 'project', field: 'project' }, { entity: 'task', field: 'parent' }],
    options: { itemName: 'task' },
    fields: [
      { key: 'project', label: 'Project', kind: 'ref', ref: 'project', required: true },
      { key: 'parent', label: 'Parent task', kind: 'ref', ref: 'task' },
      { key: 'name', label: 'Name', kind: 'text', required: true },
      { key: 'sort', label: 'Order', kind: 'integer' },
      { key: 'assignee', label: 'Assignee', kind: 'ref', ref: 'person' },
    ],
  },
  {
    key: 'person', label: 'Person', labelPlural: 'People', removal: 'deactivate', undo: true, titleField: 'name',
    activeField: { field: 'active', active: true, inactive: false }, options: { itemName: 'person' },
    fields: [
      { key: 'name', label: 'Name', kind: 'text', required: true, unique: 'live' },
      { key: 'active', label: 'Active', kind: 'bool', default: true },
      { key: 'sort', label: 'Order', kind: 'integer' },
    ],
  },
  {
    key: 'link', label: 'Link', labelPlural: 'Links', removal: 'hard', undo: true, titleField: 'url',
    fields: [{ key: 'url', label: 'URL', kind: 'text', required: true }],
  },
];

let tick = 0;

export interface Fixture {
  store: Store;
  lists: ListService;
}

export function fixture(): Fixture {
  const store = createStore({
    entities: [...KERNEL_ENTITIES, ...ENTITIES],
    clock: () => new Date(Date.UTC(2026, 10, 23, 9, 0, tick++)).toISOString().replace(/\.\d+Z$/, 'Z'),
    user: () => 'J. Smith',
  });
  const lists = createListService(store, () => LISTS);
  store.addRule(listFieldRule(() => LISTS));
  return { store, lists };
}

export function fieldOf(entity: string, key: string) {
  const field = ENTITIES.find((def) => def.key === entity)!.fields.find((f) => f.key === key);
  if (!field) throw new Error(`no field ${entity}.${key}`);
  return field;
}
