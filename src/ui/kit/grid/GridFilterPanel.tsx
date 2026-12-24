// The panel a column header opens: sort, then a filter by values (check-list
// with search) or by a range of dates.
import type { JSX } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { parseDateEntry } from '../../../core/util/dates';
import { foldText } from '../../../core/records/listing';
import { Button } from '../Button';
import { useT } from '../context';
import { DateInput, SearchInput } from '../inputs';
import { isFilterActive, type ColumnFilter, type DistinctValue } from './filter';

export interface FilterPanelProps {
  title: string;
  /** A date column filters by range; the others by their values. */
  dateRange: boolean;
  /** The distinct texts of the column among the rows the OTHER filters keep. */
  values: readonly DistinctValue[];
  filter: ColumnFilter | undefined;
  onFilter(filter: ColumnFilter | undefined): void;
  sortDir: 'asc' | 'desc' | null;
  onSort?(dir: 'asc' | 'desc' | null): void;
}

export function GridFilterPanel({ title, dateRange, values, filter, onFilter, sortDir, onSort }: FilterPanelProps): JSX.Element {
  const t = useT();
  const [query, setQuery] = useState('');
  const [from, setFrom] = useState(filter?.kind === 'date' ? filter.from ?? '' : '');
  const [to, setTo] = useState(filter?.kind === 'date' ? filter.to ?? '' : '');
  const checked = useMemo(
    () => new Set(filter?.kind === 'values' ? filter.values : values.map((value) => value.text)),
    [filter, values],
  );
  const shown = useMemo(() => {
    const wanted = foldText(query);
    return wanted.length === 0 ? values : values.filter((value) => foldText(value.text).includes(wanted));
  }, [values, query]);
  const allChecked = shown.every((value) => checked.has(value.text));

  const setChecked = (next: Set<string>): void => {
    const all = values.every((value) => next.has(value.text));
    onFilter(all ? undefined : { kind: 'values', values: Array.from(next) });
  };
  const toggle = (text: string): void => {
    const next = new Set(checked);
    if (next.has(text)) next.delete(text);
    else next.add(text);
    setChecked(next);
  };
  const toggleAll = (): void => {
    const next = new Set(checked);
    for (const value of shown) {
      if (allChecked) next.delete(value.text);
      else next.add(value.text);
    }
    setChecked(next);
  };
  const applyDates = (nextFrom: string, nextTo: string): void => {
    const range: ColumnFilter = {
      kind: 'date', from: parseDateEntry(nextFrom.trim()) ?? undefined, to: parseDateEntry(nextTo.trim()) ?? undefined,
    };
    onFilter(isFilterActive(range) ? range : undefined);
  };

  return (
    <div class="filter-panel" role="dialog" aria-label={t('grid.filter', { column: title })} data-grid-ignore="">
      {onSort ? (
        <div class="filter-panel__sort">
          <Button size="sm" icon="sortAsc" pressed={sortDir === 'asc'} title={t('grid.sortAsc')} aria-label={t('grid.sortAsc')} onClick={() => onSort(sortDir === 'asc' ? null : 'asc')}>A→Z</Button>
          <Button size="sm" icon="sortDesc" pressed={sortDir === 'desc'} title={t('grid.sortDesc')} aria-label={t('grid.sortDesc')} onClick={() => onSort(sortDir === 'desc' ? null : 'desc')}>Z→A</Button>
        </div>
      ) : null}
      {dateRange ? (
        <div class="filter-panel__dates">
          <label for="grid-filter-from">{t('grid.from')}</label>
          <DateInput
            id="grid-filter-from" value={from} label={t('grid.from')}
            onInput={(text) => {
              setFrom(text);
              applyDates(text, to);
            }}
          />
          <label for="grid-filter-to">{t('grid.to')}</label>
          <DateInput
            id="grid-filter-to" value={to} label={t('grid.to')}
            onInput={(text) => {
              setTo(text);
              applyDates(from, text);
            }}
          />
        </div>
      ) : (
        <>
          <SearchInput value={query} onInput={setQuery} label={t('kit.search')} autoFocus />
          <div class="filter-panel__values">
            <label class="filter-panel__value">
              <input type="checkbox" checked={allChecked} onChange={toggleAll} />
              <span><strong>{t('grid.selectAll')}</strong></span>
            </label>
            {shown.map((value) => (
              <label key={value.text} class="filter-panel__value">
                <input type="checkbox" checked={checked.has(value.text)} onChange={() => toggle(value.text)} data-filter-value={value.text} />
                <span>{value.text === '' ? t('grid.blank') : value.text}</span>
                <span class="filter-panel__count">{value.count}</span>
              </label>
            ))}
          </div>
        </>
      )}
      <div class="filter-panel__footer">
        <Button
          size="sm" variant="ghost" disabled={!isFilterActive(filter)}
          onClick={() => {
            setFrom('');
            setTo('');
            onFilter(undefined);
          }}
        >
          {t('grid.clearFilter')}
        </Button>
      </div>
    </div>
  );
}
