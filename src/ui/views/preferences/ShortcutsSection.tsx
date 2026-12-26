// The keyboard shortcuts of the user (architecture § 8 bis D): every command
// of the registry, the shortcut it is delivered with and the one he gave it.
// A shortcut already taken is said with the command that holds it; taking it
// frees that command. "Restore" brings the delivered shortcut back.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { filterByText } from '../../../domain/records';
import { Button, IconButton } from '../../kit/Button';
import { DataGrid, type GridColumn } from '../../kit/grid';
import { SearchInput } from '../../kit/inputs';
import { ShortcutInput } from '../../kit/ShortcutInput';
import { useApp, useDataVersion } from '../../shell/app-context';

type ShortcutRow = ReturnType<ReturnType<typeof useApp>['personal']['shortcuts']['rows']>[number];

interface Clash {
  id: string;
  shortcut: string;
  holders: string[];
}

export function ShortcutsSection(): JSX.Element {
  const app = useApp();
  const { t, notifier } = app;
  useDataVersion();
  const [filter, setFilter] = useState('');
  const [clash, setClash] = useState<Clash | null>(null);
  const editor = app.personal.shortcuts;
  const rows = editor.rows(app.ctx());
  const shown = filterByText(rows, filter, (row) => [row.label, row.current, row.delivered]);
  const readOnly = app.ws.store.readOnly();
  const locked = readOnly.on;
  const labelOf = (id: string): string => rows.find((row) => row.id === id)?.label ?? id;
  const said = (result: { ok: boolean; refusal?: { code: string; message: string; params?: Record<string, unknown> } }): void => {
    if (!result.ok && result.refusal) notifier.note(app.say(result.refusal), { level: 'warning' });
  };
  const change = (id: string, shortcut: string): void => {
    if (shortcut.length === 0) {
      setClash(null);
      said(editor.set(id, null));
      return;
    }
    // A shortcut another command holds is not taken silently: the user decides (conflict detection).
    const holders = editor.clashes(id, shortcut);
    if (holders.length > 0) {
      setClash({ id, shortcut, holders });
      return;
    }
    setClash(null);
    said(editor.set(id, shortcut));
  };
  const columns: GridColumn<ShortcutRow>[] = [
    { id: 'command', title: t('shortcuts.command'), kind: 'text', width: 320, value: (row) => row.label },
    {
      id: 'shortcut', title: t('shortcuts.shortcut'), kind: 'text', width: 330, value: (row) => row.current,
      render: (row) => (
        <span class="grid__control" data-grid-ignore="">
          <ShortcutInput
            value={clash?.id === row.id ? clash.shortcut : row.current} label={t('shortcuts.of', { command: row.label })} disabled={locked}
            invalid={clash?.id === row.id || row.conflicts.length > 0} onChange={(shortcut) => change(row.id, shortcut)} testId="shortcut-input"
          />
          {row.conflicts.length > 0 ? <span class="field__error">{t('shortcuts.sharedWith', { command: row.conflicts.map(labelOf).join(', ') })}</span> : null}
        </span>
      ),
    },
    { id: 'delivered', title: t('shortcuts.delivered'), kind: 'text', width: 160, value: (row) => row.delivered, text: (row) => row.delivered || t('shortcuts.none') },
  ];
  return (
    <div class="prefs__section" data-testid="prefs-shortcuts">
      <div class="prefs__bar">
        <SearchInput value={filter} onInput={setFilter} label={t('shortcuts.search')} placeholder={t('shortcuts.search')} />
        <span class="muted" data-testid="shortcuts-changed">{t('shortcuts.changedCount', { count: rows.filter((row) => row.changed).length })}</span>
        <Button size="sm" icon="restore" disabled={locked || !rows.some((row) => row.changed)} onClick={() => said(editor.resetAll())} data-testid="shortcuts-reset-all">{t('shortcuts.resetAll')}</Button>
      </div>
      {clash ? (
        <div class="page__notice prefs__clash" role="alert" data-testid="shortcut-clash">
          <span>{t('shortcuts.taken', { shortcut: clash.shortcut, command: clash.holders.map(labelOf).join(', ') })}</span>
          <Button
            size="sm" variant="primary" data-testid="shortcut-take"
            onClick={() => {
              said(editor.set(clash.id, clash.shortcut, { take: true }));
              setClash(null);
            }}
          >
            {t('shortcuts.take', { command: labelOf(clash.id) })}
          </Button>
          <Button size="sm" onClick={() => setClash(null)}>{t('kit.cancel')}</Button>
        </div>
      ) : null}
      {/* The commands and their shortcuts are a table like another (§ 8 bis B): sorted, filtered, searched, copied, exported; a shortcut is taken by pressing it in its cell. */}
      <DataGrid<ShortcutRow>
        testId="shortcuts" label={t('shortcuts.command')} columns={columns} rows={shown} rowId={(row) => row.id} selectable={false}
        embedded={{ maxRows: 16, status: true }} stateKey="prefs.shortcuts" rowHeight={34} features={{ fill: false }} emptyText={t('kit.noMatch')}
        rowAttributes={(row) => ({ 'data-testid': 'shortcut-row', 'data-command': row.id, 'data-changed': row.changed ? 'true' : 'false' })}
        rowActionsShown="always" rowActionsWidth={44}
        rowActions={(row) => (
          <IconButton
            size="sm" icon="restore" label={t('shortcuts.restore', { command: row.label })} disabled={locked || !row.changed}
            onClick={() => said(editor.reset(row.id))} data-testid="shortcut-reset"
          />
        )}
      />
    </div>
  );
}
