// What the structured editor of the options adds to the table of values
// (architecture § 8 bis D): the lists of a feature — an item is added, moved,
// removed within the bounds the feature declares — and, as an advanced
// fallback only, a whole option given as text and checked like any value.
// One gesture per change, undoable.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { applyOptionText, changeOptionList, type ListChange, type OptionEditContext } from '../../../domain/config/option-edit';
import { optionAt, type OptionPath, type OptionRow } from '../../../domain/config/options';
import { Button, IconButton } from '../../kit/Button';
import { DataGrid, type GridColumn } from '../../kit/grid';
import { useApp } from '../../shell/app-context';
import { settled } from './design-deps';

type ListRow = Extract<OptionRow, { kind: 'list' }> | { kind: 'item'; path: OptionPath; name: string; item: { list: OptionPath; index: number; count: number } };

export function OptionTools({ feature, rows, context, label }: { feature: string; rows: readonly OptionRow[]; context: OptionEditContext; label(path: OptionPath, fallback: string): string }): JSX.Element | null {
  const app = useApp();
  const { t, ws } = app;
  const [key, setKey] = useState('');
  const [text, setText] = useState<string | null>(null);
  const locked = ws.store.readOnly().on;
  // Lists and their items, in the order of the pack; an item of one value is listed like an item of several.
  const lines: ListRow[] = rows.flatMap((row): ListRow[] => (row.kind === 'list' ? [row] : row.kind === 'item' ? [row] : row.entry.item ? [{ kind: 'item', path: row.entry.path, name: row.entry.name, item: row.entry.item }] : []));
  const keys = Object.keys((context.effective[feature] ?? {}) as Record<string, unknown>);
  const chosen = keys.includes(key) ? key : keys[0] ?? '';
  const shown = text ?? JSON.stringify(optionAt(context.effective, [feature, chosen]), null, 2) ?? '';
  const change = (path: OptionPath, name: string, what: ListChange): void => {
    settled(app, ws.config.updateOverrides((draft) => changeOptionList(draft, context, path, what), { label: t('config.optionListGesture', { name }) }));
  };
  const apply = (): void => {
    const done = settled(app, ws.config.updateOverrides((draft) => applyOptionText(draft, context, [feature, chosen], shown), { label: t('config.optionListGesture', { name: chosen }) }));
    if (done) setText(null);
  };
  const columns: GridColumn<ListRow>[] = [
    { id: 'name', title: t('config.optionName'), kind: 'text', width: 420, value: (row) => label(row.kind === 'list' ? row.path : row.item.list, row.name) + (row.kind === 'item' ? ` › ${row.name.split(' › ').pop() ?? ''}` : ''), indent: (row) => (row.kind === 'item' ? 1 : 0) },
    { id: 'count', title: t('config.optionItems', { count: '' }).trim(), kind: 'text', width: 140, value: (row) => (row.kind === 'list' ? t('config.optionItems', { count: row.count }) : '') },
  ];
  return (
    <div class="config__stack" data-testid="option-tools">
      {lines.length > 0 ? (
        <section class="config__stack" aria-label={t('config.optionLists')}>
          <h2 class="config__subtitle">{t('config.optionLists')}</h2>
          <DataGrid<ListRow>
            key={feature} testId="option-lists" label={t('config.optionLists')} columns={columns} rows={lines} rowId={(row) => `${row.kind}:${row.path.join('.')}`} selectable={false}
            embedded={{ maxRows: 12 }} stateKey="config.optionLists" sortable={false} features={{ group: false }}
            rowAttributes={(row) => ({ 'data-testid': row.kind === 'list' ? 'option-list' : 'option-item', 'data-option': row.path.join('.') })}
            rowActionsShown="always" rowActionsWidth={112}
            rowActions={(row) => (row.kind === 'list' ? (
              <IconButton size="sm" icon="plus" label={t('config.optionAddItem', { name: row.name })} data-testid="option-item-add" disabled={locked} onClick={() => change(row.path, row.name, { op: 'add' })} />
            ) : (
              <>
                <IconButton size="sm" icon="arrowUp" label={t('config.optionItemUp', { name: row.name })} data-testid="option-item-up" disabled={locked || row.item.index === 0} onClick={() => change(row.item.list, row.name, { op: 'move', index: row.item.index, delta: -1 })} />
                <IconButton size="sm" icon="arrowDown" label={t('config.optionItemDown', { name: row.name })} data-testid="option-item-down" disabled={locked || row.item.index === row.item.count - 1} onClick={() => change(row.item.list, row.name, { op: 'move', index: row.item.index, delta: 1 })} />
                <IconButton size="sm" icon="trash" label={t('config.optionRemoveItem', { name: row.name })} data-testid="option-item-remove" disabled={locked} onClick={() => change(row.item.list, row.name, { op: 'remove', index: row.item.index })} />
              </>
            ))}
          />
        </section>
      ) : null}
      {keys.length > 0 ? (
        <details data-testid="option-advanced">
          <summary>{t('config.optionJson')}</summary>
          <p class="muted">{t('config.optionJsonHelp')}</p>
          <div class="config__add">
            <label class="field__label" for="option-json-key">{t('config.optionJsonKey')}</label>
            <select id="option-json-key" class="input input--sm" value={chosen} data-testid="option-json-key" onChange={(event) => { setKey(event.currentTarget.value); setText(null); }}>
              {keys.map((name) => <option key={name} value={name}>{label([feature, name], name)}</option>)}
            </select>
            <Button icon="check" disabled={locked || text === null} data-testid="option-json-apply" onClick={apply}>{t('config.optionJsonApply')}</Button>
          </div>
          <textarea class="input config__json" value={shown} disabled={locked} spellcheck={false} aria-label={t('config.optionJson')} data-testid="option-json" onInput={(event) => setText(event.currentTarget.value)} />
        </details>
      ) : null}
    </div>
  );
}
