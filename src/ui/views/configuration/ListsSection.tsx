// The value lists of the workspace (Tracker F-CFG-11): values are added,
// relabelled, switched on and off, reordered, given roles and a colour. A
// value is never removed nor respelled (R-CFG-15): what the records hold keeps
// reading, and a value switched off stays offered where it is held (R-CFG-46).
// Every change is one use case of the list service: one gesture, undoable.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { isCustomList } from '../../../domain/config/effective-pack';
import { BASE_ROLES } from '../../../domain/model/schema';
import { Button, IconButton } from '../../kit/Button';
import { EmptyState } from '../../kit/EmptyState';
import { Pill } from '../../kit/Pill';
import { Toggle } from '../../kit/Segmented';
import { Select } from '../../kit/Select';
import { useApp, useDataVersion } from '../../shell/app-context';

/** The roles the engine knows, as the user reads them; a role a pack adds shows under its own name. */
const ROLE_TEXTS: Record<string, string> = {
  open: 'role.open', closed: 'role.closed', done: 'role.done', cancelled: 'role.cancelled', blocked: 'role.blocked',
  'reopen-target': 'role.reopenTarget', default: 'role.default', archivable: 'role.archivable', 'out-of-budget': 'role.outOfBudget', reserved: 'role.reserved',
};

const COLORS = ['', '#2563eb', '#0d9488', '#16a34a', '#ca8a04', '#ea580c', '#dc2626', '#9333ea', '#64748b'];

export function ListsSection({ item, onItem }: { item?: string; onItem(id: string): void }): JSX.Element {
  const app = useApp();
  const { t, ws, notifier } = app;
  useDataVersion();
  const [draft, setDraft] = useState('');
  const [problem, setProblem] = useState('');
  const [listName, setListName] = useState('');
  const [listProblem, setListProblem] = useState('');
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
      <table class="table" data-testid="list-values" data-list={def.id}>
        <thead>
          <tr>
            <th scope="col">{t('config.value')}</th>
            <th scope="col">{t('config.label')}</th>
            <th scope="col">{t('config.color')}</th>
            <th scope="col">{t('config.roles')}</th>
            <th scope="col">{t('config.active')}</th>
            <th scope="col"><span class="sr-only">{t('layout.order')}</span></th>
          </tr>
        </thead>
        <tbody>
          {values.map((value, index) => (
            <tr key={value.value} data-testid="list-value" data-value={value.value} data-active={value.active ? 'true' : 'false'}>
              <th scope="row"><Pill label={value.value} color={value.color} off={!value.active} /></th>
              <td>
                <input
                  type="text" class="input input--sm" value={value.label ?? ''} placeholder={value.value} maxLength={80} disabled={locked !== undefined}
                  aria-label={t('config.labelOf', { value: value.value })} data-testid="list-label"
                  onChange={(event) => {
                    const label = event.currentTarget.value.trim();
                    done(ws.lists.editValue(def.id, value.value, { label: label.length > 0 && label !== value.value ? label : undefined }));
                  }}
                />
              </td>
              <td>
                <select
                  class="input input--sm" value={value.color ?? ''} disabled={locked !== undefined} aria-label={t('config.colorOf', { value: value.value })}
                  style={value.color ? { borderLeft: `6px solid ${value.color}` } : undefined}
                  onChange={(event) => done(ws.lists.editValue(def.id, value.value, { color: event.currentTarget.value || undefined }))}
                >
                  {Array.from(new Set([...COLORS, value.color ?? ''])).map((color) => <option key={color} value={color}>{color || t('config.noColor')}</option>)}
                </select>
              </td>
              <td>
                <details class="config__roles">
                  <summary>{value.roles.length > 0 ? value.roles.map(roleName).join(', ') : t('config.noRole')}</summary>
                  <div class="config__role-list">
                    {Array.from(new Set([...BASE_ROLES, ...value.roles])).map((role) => (
                      <label key={role} class="config__role">
                        <input
                          type="checkbox" checked={value.roles.includes(role)} disabled={locked !== undefined}
                          onChange={(event) => {
                            const roles = event.currentTarget.checked ? [...value.roles, role] : value.roles.filter((held) => held !== role);
                            done(ws.lists.editValue(def.id, value.value, { roles }));
                          }}
                        />
                        {roleName(role)}
                      </label>
                    ))}
                  </div>
                </details>
              </td>
              <td>
                <Toggle
                  checked={value.active} label={t('config.activeOf', { value: value.value })} hideLabel disabled={locked !== undefined}
                  onChange={(active) => done(ws.lists.setActive(def.id, value.value, active))}
                />
              </td>
              <td class="layout-editor__moves">
                <IconButton size="sm" icon="arrowUp" label={t('config.moveUp', { value: value.value })} disabled={locked ?? index === 0} onClick={() => move(index, -1)} data-testid="list-up" />
                <IconButton size="sm" icon="arrowDown" label={t('config.moveDown', { value: value.value })} disabled={locked ?? index === values.length - 1} onClick={() => move(index, 1)} data-testid="list-down" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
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
    </div>
  );
}
