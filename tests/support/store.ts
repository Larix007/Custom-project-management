// A small schema shared by the store tests: projects that carry tasks, tasks
// that carry notes, and the reference tables around them.
import type { Refusal } from '../../src/domain/model/records';
import type { EntityDef } from '../../src/domain/model/schema';
import type { Store } from '../../src/application/ports/store';
import { createStore } from '../../src/infrastructure/store/store';

export const ENTITIES: EntityDef[] = [
  {
    key: 'project', label: 'Project', labelPlural: 'Projects', removal: 'soft', undo: true,
    businessKey: ['code'], titleField: 'name', options: { itemName: 'project' },
    fields: [
      { key: 'code', label: 'Code', kind: 'code', required: true },
      { key: 'name', label: 'Name', kind: 'text', required: true },
      { key: 'status', label: 'Status', kind: 'text', default: 'ACTIVE' },
      { key: 'budget', label: 'Budget', kind: 'money' },
      { key: 'start', label: 'Start', kind: 'date' },
      { key: 'progress', label: 'Progress', kind: 'integer', min: 0, max: 100 },
      { key: 'currency', label: 'Currency', kind: 'code', inherit: [{ setting: 'defaultCurrency' }], emptyMeans: 'USD' },
      { key: 'label', label: 'Label', kind: 'text', derived: 'projectLabel' },
    ],
  },
  {
    key: 'task', label: 'Task', labelPlural: 'Tasks', removal: 'soft', undo: true,
    parent: { entity: 'project', field: 'project' }, titleField: 'name', options: { itemName: 'task' },
    uniques: [{ fields: ['project', 'name'], scope: 'live' }],
    fields: [
      { key: 'project', label: 'Project', kind: 'ref', ref: 'project', required: true },
      { key: 'name', label: 'Name', kind: 'text', required: true },
      { key: 'type', label: 'Type', kind: 'ref', ref: 'taskType' },
      { key: 'assignee', label: 'Assignee', kind: 'ref', ref: 'person', onTargetRemoved: 'clear' },
      { key: 'watchers', label: 'Watchers', kind: 'multiref', ref: 'person', onTargetRemoved: 'clear' },
      { key: 'done', label: 'Done', kind: 'bool', default: false },
      { key: 'due', label: 'Due', kind: 'date' },
      { key: 'estimate', label: 'Estimate', kind: 'number' },
      { key: 'tags', label: 'Tags', kind: 'multilist' },
      { key: 'currency', label: 'Currency', kind: 'code', inherit: [{ via: 'project', field: 'currency' }] },
      { key: 'priority', label: 'Priority', kind: 'text', emptyMeans: 'NORMAL' },
    ],
  },
  {
    // A dependent table without a deletion mark: hidden with its task (R-DAT-37).
    key: 'note', label: 'Note', labelPlural: 'Notes', removal: 'hard', undo: true,
    parent: { entity: 'task', field: 'task' },
    fields: [
      { key: 'task', label: 'Task', kind: 'ref', ref: 'task', required: true, onTargetRemoved: 'cascade' },
      { key: 'text', label: 'Text', kind: 'longtext' },
    ],
  },
  {
    key: 'taskType', label: 'Task type', labelPlural: 'Task types', removal: 'hard', undo: true,
    options: { itemName: 'task type' },
    fields: [
      { key: 'code', label: 'Code', kind: 'code', required: true, unique: 'all' },
      { key: 'label', label: 'Label', kind: 'text' },
    ],
  },
  {
    key: 'person', label: 'Person', labelPlural: 'People', removal: 'hard', undo: true,
    fields: [{ key: 'name', label: 'Name', kind: 'text', required: true }],
  },
  {
    // Never journaled for undo (R-DAT-31).
    key: 'log', label: 'Log line', labelPlural: 'Log lines', removal: 'hard', undo: false,
    fields: [{ key: 'text', label: 'Text', kind: 'text' }],
  },
  {
    key: 'template', label: 'Template', labelPlural: 'Templates', removal: 'deactivate', undo: true,
    idSpec: { kind: 'sequence', prefix: 'TPL-' }, activeField: { field: 'active', active: true, inactive: false },
    fields: [
      { key: 'name', label: 'Name', kind: 'text', required: true, unique: 'live' },
      { key: 'active', label: 'Active', kind: 'bool', default: true },
    ],
  },
  {
    key: 'gate', label: 'Gate', labelPlural: 'Gates', removal: 'soft', undo: true,
    idSpec: { kind: 'derived', parentField: 'template' },
    // An immutable snapshot is never hidden by its parent (cascade: false).
    parent: { entity: 'template', field: 'template', cascade: false },
    uniques: [{ fields: ['template', 'name'], scope: 'live', deletedTwin: 'allow' }],
    fields: [
      { key: 'template', label: 'Template', kind: 'ref', ref: 'template', required: true },
      { key: 'name', label: 'Name', kind: 'text', required: true },
      { key: 'month', label: 'Month', kind: 'month' },
    ],
  },
  {
    key: 'country', label: 'Country', labelPlural: 'Countries', removal: 'hard', undo: true, idSpec: { kind: 'code' },
    fields: [{ key: 'name', label: 'Name', kind: 'text' }],
  },
];

export interface Harness {
  store: Store;
  /** The instant the clock gave last. */
  now(): string;
  setUser(name: string): void;
  /** Creates a project in its own gesture and returns its id. */
  project(code: string, extra?: Record<string, unknown>): string;
  /** Creates a task in its own gesture and returns its id. */
  task(project: string, name: string, extra?: Record<string, unknown>): string;
}

export function harness(options: { undoLimit?: number; coalesceMs?: number; entities?: EntityDef[] } = {}): Harness {
  let tick = 0;
  let last = '';
  let user = 'alex';
  let serial = 0;
  const clock = (): string => {
    last = new Date(Date.UTC(2026, 0, 1, 12, 0, tick++)).toISOString().replace(/\.\d+Z$/, 'Z');
    return last;
  };
  const store = createStore({
    entities: options.entities ?? ENTITIES, clock, user: () => user, undoLimit: options.undoLimit, coalesceMs: options.coalesceMs,
    newUuid: () => `00000000-0000-4000-8000-${String(++serial).padStart(12, '0')}`,
  });
  return {
    store,
    now: () => last,
    setUser: (name) => {
      user = name;
    },
    project: (code, extra = {}) =>
      store.tx({ label: `Add ${code}` }, (w) => w.insert('project', { code, name: `Project ${code}`, ...extra }).id),
    task: (project, name, extra = {}) =>
      store.tx({ label: `Add ${name}` }, (w) => w.insert('task', { project, name, ...extra }).id),
  };
}

/** Runs a transaction that must be refused and returns the refusal. */
export function refusalOf(store: Store, fn: Parameters<Store['tx']>[1], label = 'Try'): Refusal {
  const result = store.tryTx({ label }, fn);
  if (result.ok) throw new Error('The transaction was expected to be refused.');
  return result.refusal;
}
