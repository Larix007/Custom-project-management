// The value lists of the workspace (Tracker F-CFG-11): values are added,
// relabelled, switched on and off, reordered, given roles and a colour. A
// value is never removed nor respelled (R-CFG-15): what the records hold keeps
// reading, and a value switched off stays offered where it is held (R-CFG-46).
// The values are a table like another (architecture § 8 bis B). Every change
// is one use case of the list service: one gesture, one history entry.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import type { ListValueChange } from '../../../application/lists/service';
import { isCustomList } from '../../../domain/config/effective-pack';
import type { ListValue } from '../../../domain/model/reading';
import { BASE_ROLES } from '../../../domain/model/schema';
import { foldText } from '../../../domain/records/listing';
import { Button, IconButton } from '../../kit/Button';
import type { Choice } from '../../kit/choices';
import { Dialog } from '../../kit/Dialog';
import { EmptyState } from '../../kit/EmptyState';
import { checkColumn, choiceColumn, DataGrid, type EditAnswer, type EditBatch, type GridColumn, type GridEntry } from '../../kit/grid';
import { Pill } from '../../kit/Pill';
import { Select } from '../../kit/Select';
import { useApp, useDataVersion } from '../../shell/app-context';
import { WorkflowEditor } from './WorkflowEditor';

/** The roles the engine knows, as the user reads them; a role a pack adds shows under its own name. */
const ROLE_TEXTS: Record<string, string> = {
  open: 'role.open', closed: 'role.closed', done: 'role.done', cancelled: 'role.cancelled', blocked: 'role.blocked',
  'reopen-target': 'role.reopenTarget', default: 'role.default', archivable: 'role.archivable', 'out-of-budget': 'role.outOfBudget', reserved: 'role.reserved',
};

type ValueRow = ListValue & { index: number };

const COLORS = ['', '#2563eb', '#0d9488', '#16a34a', '#ca8a04', '#ea580c', '#dc2626', '#9333ea', '#64748b'];

export function ListsSection({ item, onItem }: { item?: string; onItem(id: string): void }): JSX.Element {
  const app = useApp();
  const { t, ws, notifier } = app;
  useDataVersion();
  const [draft, setDraft] = useState('');
  const [problem, setProblem] = useState('');
  const [listName, setListName] = useState('');
  const [listProblem, setListProblem] = useState('');
  const [rolesOf, setRolesOf] = useState<string | null>(null);
  const defs = ws.config.pack().lists;
  const def = defs.find((list) => list.id === item) ?? defs[0];
  const readOnly = ws.store.readOnly();
  // CONFIGURATION-GAPS: a value list is created here, not only in the file of the configuration.
  const createList = (): void => {
    const added = ws.config.addCustomList(listName);
    if (!added.ok) return setListProblem(app.say(added.refusal));
    setListName('');
    setListProblem('');
    onItem(added.value.id);
  };
  const newList = (
    <form class="config__add" onSubmit={(event) => { event.preventDefault(); createList(); }}>
      <input
        type="text" class="input" value={listName} maxLength={60} placeholder={t('config.newList')} aria-label={t('config.newList')}
        aria-invalid={listProblem ? 'true' : undefined} disabled={readOnly.on} data-testid="list-create-name"
        onInput={(event) => setListName(event.currentTarget.value)}
      />
      <Button type="submit" icon="plus" disabled={readOnly.on || listName.trim().length === 0} data-testid="list-create">{t('config.addList')}</Button>
      {listProblem ? <p class="field__error" role="alert">{listProblem}</p> : null}
    </form>
  );
  if (!def) return <div data-testid="config-lists"><EmptyState title={t('config.noLists')} icon="list" />{newList}</div>;
  const locked = readOnly.on ? t('readOnly.banner', { reason: readOnly.reason ?? '' }) : def.locked ? t('config.listLocked') : undefined;
  const values = ws.lists.values(def.id);
  const done = (result: { ok: boolean; refusal?: { code: string; message: string; params?: Record<string, unknown> } }): boolean => {
    if (!result.ok && result.refusal) notifier.note(app.say(result.refusal), { level: 'warning' });
    return result.ok;
  };
  const add = (): void => {
    const added = ws.lists.addValue(def.id, draft);
    if (added.ok) {
      setDraft('');
      setProblem('');
    } else setProblem(app.say(added.refusal));
  };
  const move = (index: number, delta: number): void => {
    const order = values.map((value) => value.value);
    order.splice(index + delta, 0, ...order.splice(index, 1));
    done(ws.lists.reorder(def.id, order));
  };
  const roleName = (role: string): string => (ROLE_TEXTS[role] ? t(ROLE_TEXTS[role]) : role);
  const rolesFor = (value: { roles: readonly string[] }): string[] => Array.from(new Set<string>([...BASE_ROLES, ...value.roles]));
  const picked = values.find((value) => value.value === rolesOf);
  const state = (): true | string => locked ?? true;
  /** Roles typed or pasted: their names or their keys, separated by commas. */
  const readRoles = (typed: string, row: ValueRow): GridEntry => {
    const known = rolesFor(row);
    const roles: string[] = [];
    for (const part of typed.split(/[,;]/).map((text) => text.trim()).filter((text) => text.length > 0)) {
      const role = known.find((candidate) => candidate === part || foldText(roleName(candidate)) === foldText(part));
      if (!role) return { ok: false, problem: t('config.roleUnknown', { value: part, roles: known.map(roleName).join(', ') }) };
      if (!roles.includes(role)) roles.push(role);
    }
    return { ok: true, value: roles };
  };
  const colors = (row: ValueRow): Choice[] => Array.from(new Set([...COLORS, row.color ?? ''])).filter((color) => color !== '').map((color) => ({ value: color, label: color, color }));
  const columns: GridColumn<ValueRow>[] = [
    { id: 'value', title: t('config.value'), kind: 'text', width: 200, value: (row) => row.value, render: (row) => <Pill label={row.value} color={row.color} off={!row.active} /> },
    {
      // An emptied label, or the value itself, is no label: the value shows.
      id: 'label', title: t('config.label'), kind: 'text', width: 220, editable: state, series: false, value: (row) => row.label ?? '',
      parse: (typed, row) => (typed.trim().length > 80 ? { ok: false, problem: t('grid.tooLong', { max: 80 }) } : { ok: true, value: typed.trim() === row.value ? '' : typed.trim() }),
    },
    {
      ...choiceColumn<ValueRow>({ id: 'color', title: t('config.color'), width: 130, none: t('config.noColor'), editable: state, choices: colors, value: (row) => row.color ?? '' }, t),
      render: (row, text) => (row.color ? <span class="grid__swatch"><span class="grid__swatch-dot" style={{ background: row.color }} aria-hidden="true" /><span>{text}</span></span> : <span class="muted">{text}</span>),
    },
    {
      id: 'roles', title: t('config.roles'), kind: 'text', width: 240, editable: state, series: false, value: (row) => row.roles,
      text: (row) => (row.roles.length > 0 ? row.roles.map(roleName).join(', ') : ''), parse: readRoles,
    },
    checkColumn<ValueRow>({ id: 'active', title: t('config.active'), value: (row) => row.active, editable: state }, t),
  ];
  /** One gesture of the grid: what it changes in each value, written together (one history entry). */
  const edit = (batch: EditBatch<ValueRow>): EditAnswer => {
    const byValue = new Map<string, ListValueChange>();
    for (const cell of batch.edits) {
      const change = byValue.get(cell.rowId) ?? { value: cell.rowId };
      if (cell.columnId === 'active') change.active = cell.value === true;
      else change.patch = { ...change.patch, [cell.columnId]: cell.value ?? '' };
      byValue.set(cell.rowId, change);
    }
    const changes = [...byValue.values()];
    const answers = ws.lists.editMany(def.id, changes);
    return {
      refusals: answers.flatMap((problem, at) => (problem === null ? []
        : batch.edits.filter((cell) => cell.rowId === changes[at]!.value).map((cell) => ({ rowId: cell.rowId, columnId: cell.columnId, reason: app.say(problem) })))),
    };
  };

  return (
    <div class="config__split" data-testid="config-lists">
      <div class="config__pick">
        <Select
          label={t('config.list')} choices={defs.map((list) => ({ value: list.id, label: list.label }))} value={def.id}
          onChange={(next) => next && onItem(next)} searchable
        />
        <p class="muted">{t('config.listRule')}</p>
        {isCustomList(def) ? (
          <p class="muted" data-testid="list-custom">
            {t('config.customList')}{' '}
            <Button
              size="sm" icon="trash" disabled={readOnly.on} data-testid="list-remove"
              onClick={() => { const removed = ws.config.removeCustomList(def.id); if (done(removed)) onItem(defs[0]?.id ?? ''); }}
            >{t('config.removeList')}</Button>
          </p>
        ) : null}
        {newList}
      </div>
      {/* F-CFG-11: the values are a table like another (§ 8 bis B): labels, colours, roles and states typed, pasted from a sheet or filled down, one history entry per gesture. */}
      <div data-testid="list-values" data-list={def.id}>
        <DataGrid<ValueRow>
          key={def.id} testId="list-values-grid" label={def.label} columns={columns} rows={values.map((value, index) => ({ ...value, index }))} rowId={(row) => row.value} selectable={false}
          embedded={{ maxRows: 16 }} stateKey="config.listValues" sortable={false} features={{ group: false }} onEdit={locked === undefined ? edit : undefined}
          rowAttributes={(row) => ({ 'data-testid': 'list-value', 'data-value': row.value, 'data-active': row.active ? 'true' : 'false' })}
          rowActionsShown="always" rowActionsWidth={112}
          rowActions={(row) => (
            <>
              <IconButton size="sm" icon="edit" label={t('config.rolesOf', { value: row.value })} disabled={locked ?? false} onClick={() => setRolesOf(row.value)} data-testid="list-roles" />
              <IconButton size="sm" icon="arrowUp" label={t('config.moveUp', { value: row.value })} disabled={locked ?? row.index === 0} onClick={() => move(row.index, -1)} data-testid="list-up" />
              <IconButton size="sm" icon="arrowDown" label={t('config.moveDown', { value: row.value })} disabled={locked ?? row.index === values.length - 1} onClick={() => move(row.index, 1)} data-testid="list-down" />
            </>
          )}
        />
      </div>
      {picked ? (
        <Dialog title={t('config.rolesOf', { value: picked.value })} onClose={() => setRolesOf(null)} testId="list-roles-dialog" footer={<Button onClick={() => setRolesOf(null)} data-autofocus>{t('kit.close')}</Button>}>
          <div class="config__role-list">
            {rolesFor(picked).map((role) => (
              <label key={role} class="config__role">
                <input
                  type="checkbox" checked={picked.roles.includes(role)} disabled={locked !== undefined}
                  onChange={(event) => {
                    const roles = event.currentTarget.checked ? [...picked.roles, role] : picked.roles.filter((held) => held !== role);
                    done(ws.lists.editValue(def.id, picked.value, { roles }));
                  }}
                />
                {roleName(role)}
              </label>
            ))}
          </div>
        </Dialog>
      ) : null}
      <form
        class="config__add" onSubmit={(event) => {
          event.preventDefault();
          add();
        }}
      >
        <input
          type="text" class="input" value={draft} maxLength={80} placeholder={t('config.newValue')} aria-label={t('config.newValue')}
          aria-invalid={problem ? 'true' : undefined} disabled={locked !== undefined} data-testid="list-new"
          onInput={(event) => setDraft(event.currentTarget.value)}
        />
        <Button type="submit" variant="primary" icon="plus" disabled={locked ?? draft.trim().length === 0} data-testid="list-add">{t('common.add')}</Button>
        {problem ? <p class="field__error" role="alert">{problem}</p> : null}
      </form>
      {/* § 8 bis D: the workflow of the list (which value may follow which) and where each value is in use. */}
      <WorkflowEditor def={def} values={values} />
    </div>
  );
}
