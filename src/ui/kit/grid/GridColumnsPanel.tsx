// The panel of the columns: show or hide each one, freeze it on a side, move
// it, group the rows by it and pick its subtotal; then the rows frozen at the
// top, the density of the rows, and the way back to the default view.
import type { JSX } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { foldText } from '../../../domain/records/listing';
import { Button } from '../Button';
import { SearchInput } from '../inputs';
import { Segmented } from '../Segmented';
import { AGGREGATE_KINDS, type AggregateKind } from './aggregate';
import { GridFormatRules } from './GridFormatRules';
import type { GridRuntime } from './runtime';
import {
  DENSITIES, EMPTY_VIEW, isDefaultView, MAX_FROZEN_ROWS, moveColumn, resolveColumns, setColumnHidden, setColumnPin, setFrozenRows, toggleGroupBy,
  type ColumnPin, type Density,
} from './view-state';

export function GridColumnsPanel<R>({ rt, onClose }: { rt: GridRuntime<R>; onClose(): void }): JSX.Element {
  const { t, model } = rt;
  const { view, seeds, setView } = model;
  const [query, setQuery] = useState('');
  const resolved = useMemo(() => resolveColumns(seeds, view), [seeds, view]);
  const wanted = foldText(query);
  const rows = resolved.filter((column) => wanted.length === 0 || foldText(model.columnById.get(column.id)?.title ?? '').includes(wanted));
  const shownCount = resolved.filter((column) => !column.hidden).length;

  const move = (id: string, delta: -1 | 1): void => {
    const index = resolved.findIndex((column) => column.id === id);
    const target = resolved[index + delta];
    if (target) setView((current) => moveColumn(seeds, current, id, target.id, delta < 0 ? 'before' : 'after'));
  };
  const setSubtotal = (id: string, value: string): void => setView((current) => {
    const subtotals = { ...current.subtotals };
    if (value === '') delete subtotals[id];
    else subtotals[id] = value as AggregateKind | 'none';
    return { ...current, subtotals };
  });
  const pinOptions: { value: ColumnPin | 'none'; label: string }[] = [
    { value: 'left', label: t('grid.columns.pinLeft') }, { value: 'none', label: t('grid.columns.pinNone') }, { value: 'right', label: t('grid.columns.pinRight') },
  ];

  return (
    <div class="columns-panel" role="dialog" aria-label={t('grid.columns.open')} data-grid-ignore="" data-testid="grid-columns-panel">
      <SearchInput value={query} onInput={setQuery} label={t('kit.search')} autoFocus />
      <div class="columns-panel__list">
        {rows.map((column) => {
          const title = model.columnById.get(column.id)?.title ?? column.id;
          const grouped = view.groupBy.includes(column.id);
          return (
            <div key={column.id} class="columns-panel__row" data-column-row={column.id}>
              <label class="columns-panel__name" title={title}>
                <input
                  type="checkbox" checked={!column.hidden} disabled={!column.hidden && shownCount <= 1} data-column-shown={column.id}
                  onChange={() => setView((current) => setColumnHidden(seeds, current, column.id, !column.hidden))}
                />
                <span>{title}</span>
              </label>
              <select
                class="input columns-panel__pin" aria-label={t('grid.columns.pin', { column: title })} value={column.pin ?? 'none'} data-column-pin={column.id}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  setView((current) => setColumnPin(seeds, current, column.id, value === 'none' ? null : (value as ColumnPin)));
                }}
              >
                {pinOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
              {model.features.group ? (
                <>
                  <Button
                    size="sm" variant="ghost" icon="list" pressed={grouped} title={t('grid.columns.group', { column: title })}
                    aria-label={t('grid.columns.group', { column: title })} data-column-group={column.id}
                    onClick={() => setView((current) => toggleGroupBy(current, column.id))}
                  />
                  <select
                    class="input columns-panel__total" aria-label={t('grid.columns.subtotal', { column: title })} value={view.subtotals[column.id] ?? ''}
                    data-column-subtotal={column.id} onChange={(event) => setSubtotal(column.id, event.currentTarget.value)}
                  >
                    <option value="">{t('grid.columns.subtotalAuto')}</option>
                    <option value="none">{t('grid.columns.subtotalNone')}</option>
                    {AGGREGATE_KINDS.map((kind) => <option key={kind} value={kind}>{t(`grid.agg.${kind}`)}</option>)}
                  </select>
                </>
              ) : null}
              <Button size="sm" variant="ghost" icon="chevronUp" title={t('grid.columns.moveUp')} aria-label={t('grid.columns.moveUp')} onClick={() => move(column.id, -1)} />
              <Button size="sm" variant="ghost" icon="chevronDown" title={t('grid.columns.moveDown')} aria-label={t('grid.columns.moveDown')} onClick={() => move(column.id, 1)} />
            </div>
          );
        })}
      </div>
      <div class="columns-panel__options">
        <label for="grid-frozen-rows">{t('grid.columns.frozenRows')}</label>
        <input
          id="grid-frozen-rows" type="number" class="input" min={0} max={MAX_FROZEN_ROWS} value={view.frozenRows} data-testid="grid-frozen-rows"
          onInput={(event) => setView((current) => setFrozenRows(current, Number(event.currentTarget.value) || 0))}
        />
        <span>{t('grid.columns.density')}</span>
        <Segmented
          options={DENSITIES.map((density) => ({ value: density, label: t(`grid.density.${density}`) }))} value={view.density} label={t('grid.columns.density')}
          onChange={(density: Density) => setView((current) => ({ ...current, density }))}
        />
      </div>
      <GridFormatRules rt={rt} />
      <div class="columns-panel__footer">
        <Button size="sm" variant="ghost" disabled={isDefaultView(view)} data-testid="grid-view-reset" onClick={() => setView(() => EMPTY_VIEW)}>{t('grid.columns.reset')}</Button>
        <Button size="sm" variant="primary" onClick={onClose}>{t('kit.ok')}</Button>
      </div>
    </div>
  );
}
